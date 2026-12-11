/**
 * `annotation_comments` repository.
 *
 * The opening comment of an annotation is depth 1; replies add one level.
 * Depth and the per-thread cap are enforced by the API before insert, and read
 * back here for the thread DTO.
 */

import type { CommentStatus } from '@/features/annotations/types';

import type { D1Database } from '@/server/database/d1';
import type { CommentWithAuthorRow } from '@/server/database/mappers';
import { toChangedCount, toCount } from '@/server/database/sql';

export type NewComment = {
    id: string;
    annotationId: string;
    parentId: string | null;
    authorId: string;
    content: string;
    depth: number;
    createdAt: string;
    updatedAt: string;
};

const COMMENT_SELECT = `
  SELECT
    c.id,
    c.annotation_id,
    c.parent_id,
    c.content,
    c.depth,
    c.status,
    c.created_at,
    c.updated_at,
    u.id AS author_id,
    u.username AS author_username,
    u.display_name AS author_display_name,
    u.avatar_url AS author_avatar_url,
    u.role AS author_role
  FROM annotation_comments c
  JOIN users u ON u.id = c.author_id
`;

export async function insertComment(
    db: D1Database,
    comment: NewComment,
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO annotation_comments (
         id, annotation_id, parent_id, author_id, content, depth, status,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
            comment.id,
            comment.annotationId,
            comment.parentId,
            comment.authorId,
            comment.content,
            comment.depth,
            comment.createdAt,
            comment.updatedAt,
        )
        .run();
}

export async function findCommentById(
    db: D1Database,
    id: string,
): Promise<CommentWithAuthorRow | null> {
    return db
        .prepare(`${COMMENT_SELECT} WHERE c.id = ? LIMIT 1`)
        .bind(id)
        .first<CommentWithAuthorRow>();
}

/**
 * Thread comments, oldest first.
 *
 * Hidden comments are dropped for non-moderators (their authors are not
 * moderators either, so they do not see them back). Soft-deleted comments stay
 * in the thread so replies keep their context; the DTO carries `status` for the
 * UI to render a placeholder.
 */
export async function listCommentsByAnnotation(
    db: D1Database,
    annotationId: string,
    options: { isModerator: boolean },
): Promise<CommentWithAuthorRow[]> {
    const { results } = await db
        .prepare(
            `${COMMENT_SELECT}
       WHERE c.annotation_id = ? AND (? = 1 OR c.status <> 'hidden')
       ORDER BY c.created_at ASC, c.id ASC`,
        )
        .bind(annotationId, options.isModerator ? 1 : 0)
        .all<CommentWithAuthorRow>();
    return results;
}

/** Number of non-deleted comments in a thread, including the opening one. */
export async function countCommentsForAnnotation(
    db: D1Database,
    annotationId: string,
): Promise<number> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM annotation_comments
       WHERE annotation_id = ? AND status <> 'deleted'`,
        )
        .bind(annotationId)
        .first<{ total: number | string | null }>();
    return toCount(row?.total ?? 0);
}

/** Depth of a parent comment, or `null` when it does not exist in this thread. */
export async function findCommentDepth(
    db: D1Database,
    annotationId: string,
    commentId: string,
): Promise<number | null> {
    const row = await db
        .prepare(
            `SELECT depth FROM annotation_comments
       WHERE id = ? AND annotation_id = ? LIMIT 1`,
        )
        .bind(commentId, annotationId)
        .first<{ depth: number | string | null }>();
    if (row === null) return null;
    return toCount(row.depth ?? 0);
}

export async function updateCommentStatus(
    db: D1Database,
    id: string,
    status: Extract<CommentStatus, 'active' | 'hidden'>,
    now: string,
): Promise<number> {
    const result = await db
        .prepare(
            `UPDATE annotation_comments SET status = ?, updated_at = ? WHERE id = ?`,
        )
        .bind(status, now, id)
        .run();
    return toChangedCount(result.meta);
}

export async function softDeleteComment(
    db: D1Database,
    id: string,
    now: string,
): Promise<number> {
    const result = await db
        .prepare(
            `UPDATE annotation_comments SET status = 'deleted', updated_at = ?
       WHERE id = ? AND status <> 'deleted'`,
        )
        .bind(now, id)
        .run();
    return toChangedCount(result.meta);
}

export async function countCommentsByStatus(db: D1Database): Promise<{
    total: number;
    active: number;
    hidden: number;
    deleted: number;
}> {
    const row = await db
        .prepare(
            `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status = 'hidden' THEN 1 ELSE 0 END) AS hidden,
         SUM(CASE WHEN status = 'deleted' THEN 1 ELSE 0 END) AS deleted
       FROM annotation_comments`,
        )
        .first<Record<string, number | string | null>>();

    return {
        total: toCount(row?.total ?? 0),
        active: toCount(row?.active ?? 0),
        hidden: toCount(row?.hidden ?? 0),
        deleted: toCount(row?.deleted ?? 0),
    };
}

export async function countCommentsByAuthor(
    db: D1Database,
    authorId: string,
): Promise<number> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM annotation_comments WHERE author_id = ?`,
        )
        .bind(authorId)
        .first<{ total: number | string | null }>();
    return toCount(row?.total ?? 0);
}

export async function countCommentsSince(
    db: D1Database,
    since: string,
): Promise<number> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM annotation_comments WHERE created_at >= ?`,
        )
        .bind(since)
        .first<{ total: number | string | null }>();
    return toCount(row?.total ?? 0);
}
