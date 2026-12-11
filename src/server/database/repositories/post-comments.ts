/**
 * `post_comments` repository.
 *
 * Article comments are flat-ish: one level of replies (depth 2), enforced by the
 * domain module before insert and read back here for the DTO. Hidden comments
 * are only listed for moderators; deleted ones stay in the list so the reply
 * threads underneath keep their place.
 */

import type { D1Database } from '@/server/database/d1';
import type { PostCommentWithAuthorRow } from '@/server/database/mappers';
import { toCount } from '@/server/database/sql';

export type NewPostComment = {
    id: string;
    articleSlug: string;
    parentId: string | null;
    authorId: string;
    content: string;
    depth: number;
    createdAt: string;
    updatedAt: string;
};

const SELECT = `
  SELECT
    c.id,
    c.article_slug,
    c.parent_id,
    c.depth,
    c.content,
    c.status,
    c.created_at,
    c.updated_at,
    u.id AS author_id,
    u.username AS author_username,
    u.display_name AS author_display_name,
    u.avatar_url AS author_avatar_url,
    u.role AS author_role
  FROM post_comments c
  JOIN users u ON u.id = c.author_id
`;

export async function listCommentsByArticle(
    db: D1Database,
    articleSlug: string,
    options: { isModerator: boolean },
): Promise<PostCommentWithAuthorRow[]> {
    const visibility = options.isModerator ? '' : "AND c.status <> 'hidden'";
    const result = await db
        .prepare(
            `${SELECT} WHERE c.article_slug = ? ${visibility} ORDER BY c.created_at, c.id`,
        )
        .bind(articleSlug)
        .all<PostCommentWithAuthorRow>();
    return result.results;
}

export async function findPostCommentById(
    db: D1Database,
    id: string,
): Promise<PostCommentWithAuthorRow | null> {
    return db
        .prepare(`${SELECT} WHERE c.id = ? LIMIT 1`)
        .bind(id)
        .first<PostCommentWithAuthorRow>();
}

/**
 * Depth of `parentId` inside `articleSlug`, or null when it is not an open
 * parent there (wrong article, deleted, hidden).
 */
export async function findCommentDepth(
    db: D1Database,
    articleSlug: string,
    parentId: string,
): Promise<number | null> {
    const row = await db
        .prepare(
            `SELECT depth FROM post_comments
        WHERE id = ? AND article_slug = ? AND status = 'active' LIMIT 1`,
        )
        .bind(parentId, articleSlug)
        .first<{ depth: number }>();
    return row === null ? null : row.depth;
}

export async function countCommentsByArticle(
    db: D1Database,
    articleSlug: string,
): Promise<number> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM post_comments
        WHERE article_slug = ? AND status <> 'hidden'`,
        )
        .bind(articleSlug)
        .first<{ total: number }>();
    return toCount(row?.total);
}

export async function insertPostComment(
    db: D1Database,
    comment: NewPostComment,
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO post_comments (
         id, article_slug, parent_id, depth, author_id, content, status,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
            comment.id,
            comment.articleSlug,
            comment.parentId,
            comment.depth,
            comment.authorId,
            comment.content,
            comment.createdAt,
            comment.updatedAt,
        )
        .run();
}

/**
 * Soft delete a comment. `withReplies` also retires the replies underneath, so
 * a deleted parent never leaves orphaned answers hanging under a placeholder.
 */
export async function markCommentDeleted(
    db: D1Database,
    id: string,
    nowIso: string,
    options: { withReplies: boolean },
): Promise<void> {
    await db
        .prepare(
            `UPDATE post_comments SET status = 'deleted', updated_at = ?
        WHERE id = ?
          ${options.withReplies ? 'OR parent_id = ?' : ''}`,
        )
        .bind(...(options.withReplies ? [nowIso, id, id] : [nowIso, id]))
        .run();
}

// ------------------------------------------------------------------ moderation

/** Moderation list: newest first, optionally one status, with a total count. */
export async function listPostCommentsForAdmin(
    db: D1Database,
    options: { status?: string; limit: number; offset: number },
): Promise<{ rows: PostCommentWithAuthorRow[]; total: number }> {
    const where = options.status === undefined ? '' : 'WHERE c.status = ?';
    const bindStatus = options.status === undefined ? [] : [options.status];

    const rows = await db
        .prepare(
            `${SELECT} ${where} ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`,
        )
        .bind(...bindStatus, options.limit, options.offset)
        .all<PostCommentWithAuthorRow>();

    const count = await db
        .prepare(`SELECT COUNT(*) AS total FROM post_comments c ${where}`)
        .bind(...bindStatus)
        .first<{ total: number }>();

    return { rows: rows.results, total: toCount(count?.total) };
}

/** Admin-only status change (`active` / `hidden`); `deleted` stays final. */
export async function updatePostCommentStatus(
    db: D1Database,
    id: string,
    status: 'active' | 'hidden',
    nowIso: string,
): Promise<void> {
    await db
        .prepare(
            'UPDATE post_comments SET status = ?, updated_at = ? WHERE id = ?',
        )
        .bind(status, nowIso, id)
        .run();
}

// ------------------------------------------------------------------ likes

export type CommentLikeSummary = { count: number; liked: boolean };

/** Like counts for every comment of one article, keyed by comment id. */
export async function listLikesByArticle(
    db: D1Database,
    articleSlug: string,
    viewerId: string | null,
): Promise<Map<string, CommentLikeSummary>> {
    const rows = await db
        .prepare(
            `SELECT l.comment_id AS comment_id,
              COUNT(*) AS likes,
              MAX(CASE WHEN l.user_id = ? THEN 1 ELSE 0 END) AS liked
         FROM post_comment_likes l
         JOIN post_comments c ON c.id = l.comment_id
        WHERE c.article_slug = ?
        GROUP BY l.comment_id`,
        )
        .bind(viewerId, articleSlug)
        .all<{ comment_id: string; likes: number; liked: number }>();

    const map = new Map<string, CommentLikeSummary>();
    for (const row of rows.results) {
        map.set(row.comment_id, {
            count: toCount(row.likes),
            liked: row.liked === 1,
        });
    }
    return map;
}

export async function countLikes(
    db: D1Database,
    commentId: string,
    viewerId: string | null,
): Promise<CommentLikeSummary> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS likes,
              MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS liked
         FROM post_comment_likes WHERE comment_id = ?`,
        )
        .bind(viewerId, commentId)
        .first<{ likes: number; liked: number | null }>();
    return { count: toCount(row?.likes), liked: row?.liked === 1 };
}

/** Idempotent: liking twice keeps one row. */
export async function insertLike(
    db: D1Database,
    input: { commentId: string; userId: string; createdAt: string },
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO post_comment_likes (comment_id, user_id, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT (comment_id, user_id) DO NOTHING`,
        )
        .bind(input.commentId, input.userId, input.createdAt)
        .run();
}

/** Idempotent: unliking something that was never liked changes nothing. */
export async function deleteLike(
    db: D1Database,
    input: { commentId: string; userId: string },
): Promise<void> {
    await db
        .prepare(
            'DELETE FROM post_comment_likes WHERE comment_id = ? AND user_id = ?',
        )
        .bind(input.commentId, input.userId)
        .run();
}
