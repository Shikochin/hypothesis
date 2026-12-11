/**
 * `annotations` repository.
 *
 * Reads always join the author so a single query produces everything the DTO
 * needs (author + comment/report counters). Writes are soft deletes: rows are
 * never removed, only their `status` changes.
 */

import type { AnnotationStatus } from '@/features/annotations/types';

import type { D1Database } from '@/server/database/d1';
import type { AnnotationWithAuthorRow } from '@/server/database/mappers';
import { likePattern, toChangedCount, toCount } from '@/server/database/sql';

export type NewAnnotation = {
    id: string;
    articleSlug: string;
    articleRevision: string;
    contentHash: string;
    /** JSON encoded `AnnotationSelector`. */
    selector: string;
    selectedText: string;
    startOffset: number | null;
    endOffset: number | null;
    authorId: string;
    createdAt: string;
    updatedAt: string;
};

export type AdminAnnotationFilters = {
    slug?: string;
    userId?: string;
    status?: AnnotationStatus;
    /** Case-insensitive free-text search over selected text and author name. */
    query?: string;
    page: number;
    pageSize: number;
};

/**
 * Two static SELECT variants: the only difference is whether hidden comments
 * contribute to `comment_count`. The variant is chosen from the server-computed
 * moderator flag, never from client input, so no user value is interpolated.
 */
function annotationSelect(isModerator: boolean): string {
    return isModerator ? ANNOTATION_SELECT_MODERATOR : ANNOTATION_SELECT_PUBLIC;
}

const ANNOTATION_SELECT_BODY = `
  SELECT
    a.id,
    a.article_slug,
    a.article_revision,
    a.content_hash,
    a.selector,
    a.selected_text,
    a.start_offset,
    a.end_offset,
    a.status,
    a.created_at,
    a.updated_at,
    (SELECT COUNT(*) FROM annotation_comments c
       WHERE c.annotation_id = a.id AND c.status <> 'deleted'
         AND __HIDDEN_FILTER__) AS comment_count,
    (SELECT COUNT(*) FROM annotation_reports r
       WHERE r.target_type = 'annotation' AND r.target_id = a.id) AS report_count,
    u.id AS author_id,
    u.username AS author_username,
    u.display_name AS author_display_name,
    u.avatar_url AS author_avatar_url,
    u.role AS author_role
  FROM annotations a
  JOIN users u ON u.id = a.author_id
`;

const ANNOTATION_SELECT_PUBLIC = ANNOTATION_SELECT_BODY.replace(
    '__HIDDEN_FILTER__',
    "c.status <> 'hidden'",
);
const ANNOTATION_SELECT_MODERATOR = ANNOTATION_SELECT_BODY.replace(
    '__HIDDEN_FILTER__',
    '1 = 1',
);

export async function insertAnnotation(
    db: D1Database,
    annotation: NewAnnotation,
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO annotations (
         id, article_slug, article_revision, content_hash, selector, selected_text,
         start_offset, end_offset, author_id, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
            annotation.id,
            annotation.articleSlug,
            annotation.articleRevision,
            annotation.contentHash,
            annotation.selector,
            annotation.selectedText,
            annotation.startOffset,
            annotation.endOffset,
            annotation.authorId,
            annotation.createdAt,
            annotation.updatedAt,
        )
        .run();
}

export async function findAnnotationById(
    db: D1Database,
    id: string,
    options: { isModerator: boolean } = { isModerator: false },
): Promise<AnnotationWithAuthorRow | null> {
    return db
        .prepare(
            `${annotationSelect(options.isModerator)} WHERE a.id = ? LIMIT 1`,
        )
        .bind(id)
        .first<AnnotationWithAuthorRow>();
}

/**
 * Public list for one article, oldest first.
 *
 * Non-moderators only see `active` annotations plus their own restricted ones;
 * the viewer id and the moderator flag are bound, never interpolated.
 */
export async function listAnnotationsByArticle(
    db: D1Database,
    articleSlug: string,
    options: { viewerId: string | null; isModerator: boolean },
): Promise<AnnotationWithAuthorRow[]> {
    const { results } = await db
        .prepare(
            `${annotationSelect(options.isModerator)}
       WHERE a.article_slug = ?
         AND (a.status = 'active' OR ? = 1 OR a.author_id = ?)
       ORDER BY a.created_at ASC, a.id ASC`,
        )
        .bind(articleSlug, options.isModerator ? 1 : 0, options.viewerId ?? '')
        .all<AnnotationWithAuthorRow>();
    return results;
}

/** Paginated moderation list (newest first, every status). */
export async function listAnnotationsForAdmin(
    db: D1Database,
    filters: AdminAnnotationFilters,
): Promise<{ rows: AnnotationWithAuthorRow[]; total: number }> {
    const clauses: string[] = [];
    const values: unknown[] = [];

    if (filters.slug !== undefined && filters.slug !== '') {
        clauses.push('a.article_slug = ?');
        values.push(filters.slug);
    }
    if (filters.userId !== undefined && filters.userId !== '') {
        clauses.push('a.author_id = ?');
        values.push(filters.userId);
    }
    if (filters.status !== undefined) {
        clauses.push('a.status = ?');
        values.push(filters.status);
    }
    if (filters.query !== undefined && filters.query !== '') {
        const pattern = likePattern(filters.query);
        clauses.push(
            "(a.selected_text LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')",
        );
        values.push(pattern, pattern, pattern);
    }
    const where = clauses.length === 0 ? '' : `WHERE ${clauses.join(' AND ')}`;

    // The COUNT joins `users` too so the search clause (which references `u`) is
    // valid and the total matches the page query exactly.
    const totalRow = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM annotations a JOIN users u ON u.id = a.author_id ${where}`,
        )
        .bind(...values)
        .first<{ total: number | string | null }>();

    const { results } = await db
        .prepare(
            `${annotationSelect(true)}
       ${where}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ? OFFSET ?`,
        )
        .bind(
            ...values,
            filters.pageSize,
            (filters.page - 1) * filters.pageSize,
        )
        .all<AnnotationWithAuthorRow>();

    return { rows: results, total: toCount(totalRow?.total ?? 0) };
}

/**
 * Change the moderation status of an annotation.
 * Returns the number of affected rows (0 when the id does not exist).
 */
export async function updateAnnotationStatus(
    db: D1Database,
    id: string,
    status: Exclude<AnnotationStatus, 'orphaned'>,
    now: string,
): Promise<number> {
    const result = await db
        .prepare(
            `UPDATE annotations SET status = ?, updated_at = ? WHERE id = ?`,
        )
        .bind(status, now, id)
        .run();
    return toChangedCount(result.meta);
}

/**
 * Mark an annotation as orphaned because its anchor could not be re-located in
 * the current article revision. Called by the re-anchoring pipeline, never by
 * the moderation endpoints.
 */
export async function markAnnotationOrphaned(
    db: D1Database,
    id: string,
    now: string,
): Promise<number> {
    const result = await db
        .prepare(
            `UPDATE annotations SET status = 'orphaned', updated_at = ?
       WHERE id = ? AND status = 'active'`,
        )
        .bind(now, id)
        .run();
    return toChangedCount(result.meta);
}

/** Soft delete an annotation and every comment in its thread (one batch). */
export async function softDeleteAnnotation(
    db: D1Database,
    id: string,
    now: string,
): Promise<number> {
    const [annotationResult] = await db.batch([
        db
            .prepare(
                `UPDATE annotations SET status = 'deleted', updated_at = ? WHERE id = ?`,
            )
            .bind(now, id),
        db
            .prepare(
                `UPDATE annotation_comments SET status = 'deleted', updated_at = ?
         WHERE annotation_id = ?`,
            )
            .bind(now, id),
    ]);
    return toChangedCount(annotationResult?.meta);
}

export async function countAnnotationsByStatus(db: D1Database): Promise<{
    total: number;
    active: number;
    hidden: number;
    deleted: number;
    orphaned: number;
}> {
    const row = await db
        .prepare(
            `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status = 'hidden' THEN 1 ELSE 0 END) AS hidden,
         SUM(CASE WHEN status = 'deleted' THEN 1 ELSE 0 END) AS deleted,
         SUM(CASE WHEN status = 'orphaned' THEN 1 ELSE 0 END) AS orphaned
       FROM annotations`,
        )
        .first<Record<string, number | string | null>>();

    return {
        total: toCount(row?.total ?? 0),
        active: toCount(row?.active ?? 0),
        hidden: toCount(row?.hidden ?? 0),
        deleted: toCount(row?.deleted ?? 0),
        orphaned: toCount(row?.orphaned ?? 0),
    };
}

/** Newest `limit` annotations, used by the admin dashboard. */
export async function listRecentAnnotations(
    db: D1Database,
    limit: number,
): Promise<AnnotationWithAuthorRow[]> {
    const { results } = await db
        .prepare(
            `${annotationSelect(true)}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ?`,
        )
        .bind(limit)
        .all<AnnotationWithAuthorRow>();
    return results;
}

export async function countAnnotationsSince(
    db: D1Database,
    since: string,
): Promise<number> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM annotations WHERE created_at >= ?`,
        )
        .bind(since)
        .first<{ total: number | string | null }>();
    return toCount(row?.total ?? 0);
}

export async function countAnnotationsByAuthor(
    db: D1Database,
    authorId: string,
): Promise<number> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM annotations WHERE author_id = ?`,
        )
        .bind(authorId)
        .first<{ total: number | string | null }>();
    return toCount(row?.total ?? 0);
}
