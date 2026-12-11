/**
 * Article comment domain logic.
 *
 * Kept out of the route handlers so depth, visibility and the per-article cap
 * can be exercised directly against a real database in tests.
 *
 * Rules:
 *   - top-level comments are depth 1, replies add one level each, up to
 *     `replyDepthMax`; depth always comes from the stored parent, never from
 *     the client
 *   - a parent must live in the same article and must not be deleted
 *   - hidden and deleted comments cannot be replied to
 *   - only the author and moderators may delete, and deleting a parent retires
 *     its replies in the same statement
 */

import type { SessionUser } from '@/features/annotations/types';
import { POST_COMMENT_LIMITS } from '@/features/comments/types';

import type { D1Database } from '@/server/database/d1';
import type {
    PostCommentWithAuthorRow,
    ViewerContext,
} from '@/server/database/mappers';
import {
    countCommentsByArticle,
    findCommentDepth,
    findPostCommentById,
    insertPostComment,
    markCommentDeleted,
} from '@/server/database/repositories/post-comments';

import { canDelete, canModerate } from '@/server/auth/permissions';
import { newId } from '@/server/api/http';

export type CreatePostCommentFailure =
    'parent_not_found' | 'parent_closed' | 'depth_exceeded' | 'article_full';

export type CreatePostCommentResult =
    | { ok: true; comment: PostCommentWithAuthorRow }
    | {
          ok: false;
          reason: CreatePostCommentFailure;
          message: string;
          field?: string;
      };

export type CreatePostCommentInput = {
    articleSlug: string;
    parentId: string | null;
    content: string;
    viewer: SessionUser;
    now?: Date;
};

export async function createPostComment(
    db: D1Database,
    input: CreatePostCommentInput,
): Promise<CreatePostCommentResult> {
    const now = (input.now ?? new Date()).toISOString();

    let depth = 1;
    if (input.parentId !== null) {
        const parentDepth = await findCommentDepth(
            db,
            input.articleSlug,
            input.parentId,
        );
        if (parentDepth === null) {
            const parent = await findPostCommentById(db, input.parentId);
            if (parent === null || parent.article_slug !== input.articleSlug) {
                return {
                    ok: false,
                    reason: 'parent_not_found',
                    message: '回复的评论不存在',
                    field: 'parentId',
                };
            }
            // Same article, but deleted or hidden: the thread is closed.
            return {
                ok: false,
                reason: 'parent_closed',
                message: '这条评论已关闭，无法回复',
                field: 'parentId',
            };
        }
        depth = parentDepth + 1;
        if (depth > POST_COMMENT_LIMITS.replyDepthMax) {
            return {
                ok: false,
                reason: 'depth_exceeded',
                message: `回复层级最多 ${POST_COMMENT_LIMITS.replyDepthMax} 层`,
                field: 'parentId',
            };
        }
    }

    const existing = await countCommentsByArticle(db, input.articleSlug);
    if (existing >= POST_COMMENT_LIMITS.perArticleMax) {
        return {
            ok: false,
            reason: 'article_full',
            message: `这篇文章的评论数量已达上限（${POST_COMMENT_LIMITS.perArticleMax} 条）`,
            field: 'content',
        };
    }

    const id = newId();
    await insertPostComment(db, {
        id,
        articleSlug: input.articleSlug,
        parentId: input.parentId,
        authorId: input.viewer.id,
        content: input.content,
        depth,
        createdAt: now,
        updatedAt: now,
    });

    const comment = await findPostCommentById(db, id);
    if (comment === null) {
        throw new Error('post comment insert returned no row');
    }
    return { ok: true, comment };
}

export type DeletePostCommentResult =
    | { ok: true; comment: PostCommentWithAuthorRow }
    | { ok: false; reason: 'not_found' | 'forbidden' };

export async function deletePostComment(
    db: D1Database,
    input: { id: string; articleSlug: string; viewer: SessionUser; now?: Date },
): Promise<DeletePostCommentResult> {
    const viewer: ViewerContext = input.viewer;
    const comment = await findPostCommentById(db, input.id);
    if (
        comment === null ||
        comment.status === 'deleted' ||
        comment.article_slug !== input.articleSlug
    ) {
        return { ok: false, reason: 'not_found' };
    }

    if (!canDelete(viewer, comment.author_id)) {
        return { ok: false, reason: 'forbidden' };
    }

    const now = (input.now ?? new Date()).toISOString();
    await markCommentDeleted(db, comment.id, now, {
        // A moderator retires the whole thread; an author's own delete keeps the
        // replies (they are other people's words and still read fine below the
        // placeholder).
        withReplies: comment.parent_id === null && canModerate(viewer),
    });

    const updated = await findPostCommentById(db, comment.id);
    if (updated === null) return { ok: false, reason: 'not_found' };
    return { ok: true, comment: updated };
}
