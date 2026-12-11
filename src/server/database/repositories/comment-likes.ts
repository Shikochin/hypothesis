/**
 * `annotation_comment_likes` repository.
 *
 * One row per (comment, user); counts are derived on read and both writes are
 * idempotent, exactly like the article-comment likes.
 */

import type { D1Database } from '@/server/database/d1';
import { toCount } from '@/server/database/sql';

export type CommentLikeSummary = { count: number; liked: boolean };

/** Like counts for every comment of one annotation, keyed by comment id. */
export async function listCommentLikes(
    db: D1Database,
    annotationId: string,
    viewerId: string | null,
): Promise<Map<string, CommentLikeSummary>> {
    const rows = await db
        .prepare(
            `SELECT l.comment_id AS comment_id,
              COUNT(*) AS likes,
              MAX(CASE WHEN l.user_id = ? THEN 1 ELSE 0 END) AS liked
         FROM annotation_comment_likes l
         JOIN annotation_comments c ON c.id = l.comment_id
        WHERE c.annotation_id = ?
        GROUP BY l.comment_id`,
        )
        .bind(viewerId, annotationId)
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

export async function countCommentLikes(
    db: D1Database,
    commentId: string,
    viewerId: string | null,
): Promise<CommentLikeSummary> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS likes,
              MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS liked
         FROM annotation_comment_likes WHERE comment_id = ?`,
        )
        .bind(viewerId, commentId)
        .first<{ likes: number; liked: number | null }>();
    return { count: toCount(row?.likes), liked: row?.liked === 1 };
}

export async function insertCommentLike(
    db: D1Database,
    input: { commentId: string; userId: string; createdAt: string },
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO annotation_comment_likes (comment_id, user_id, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT (comment_id, user_id) DO NOTHING`,
        )
        .bind(input.commentId, input.userId, input.createdAt)
        .run();
}

export async function deleteCommentLike(
    db: D1Database,
    input: { commentId: string; userId: string },
): Promise<void> {
    await db
        .prepare(
            'DELETE FROM annotation_comment_likes WHERE comment_id = ? AND user_id = ?',
        )
        .bind(input.commentId, input.userId)
        .run();
}
