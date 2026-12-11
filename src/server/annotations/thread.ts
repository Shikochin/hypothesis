/**
 * `POST /api/annotations/:id/comments` domain logic.
 *
 * Kept out of the route handler so the depth limit, the per-thread cap and the
 * visibility rules can be exercised directly against a real database in tests.
 */

import type { SessionUser } from '@/features/annotations/types';
import { ANNOTATION_LIMITS } from '@/features/annotations/types';

import type { D1Database } from '@/server/database/d1';
import type {
    CommentWithAuthorRow,
    ViewerContext,
} from '@/server/database/mappers';
import { asAnnotationStatus } from '@/server/database/mappers';
import { findAnnotationById } from '@/server/database/repositories/annotations';
import {
    countCommentsForAnnotation,
    findCommentById,
    findCommentDepth,
    insertComment,
} from '@/server/database/repositories/comments';

import { canModerate } from '@/server/auth/permissions';
import { newId } from '@/server/api/http';

export type CreateCommentFailure =
    | 'annotation_not_found'
    | 'annotation_closed'
    | 'parent_not_found'
    | 'depth_exceeded'
    | 'thread_full';

export type CreateCommentResult =
    | { ok: true; comment: CommentWithAuthorRow }
    | {
          ok: false;
          reason: CreateCommentFailure;
          message: string;
          field?: string;
      };

export type CreateCommentInput = {
    annotationId: string;
    parentId: string | null;
    content: string;
    viewer: SessionUser;
    now?: Date;
};

/**
 * Create one comment inside an annotation thread.
 *
 * Depth is `parent.depth + 1`; the opening comment is depth 1, so the deepest
 * allowed reply is depth 3 (`replyDepthMax`). The check happens before insert,
 * on the server, from the stored parent row — never from a client-supplied
 * depth.
 */
export async function createAnnotationComment(
    db: D1Database,
    input: CreateCommentInput,
): Promise<CreateCommentResult> {
    // `SessionUser` is structurally a `ViewerContext` (id + role + status).
    const viewer: ViewerContext = input.viewer;

    const annotation = await findAnnotationById(db, input.annotationId);
    if (annotation === null) {
        return {
            ok: false,
            reason: 'annotation_not_found',
            message: '标注不存在或已被删除',
        };
    }

    const status = asAnnotationStatus(annotation.status);
    const isModerator = canModerate(viewer);
    const canSee =
        status === 'active' ||
        isModerator ||
        annotation.author_id === input.viewer.id;
    if (!canSee) {
        // Do not reveal restricted annotations to unrelated viewers.
        return {
            ok: false,
            reason: 'annotation_not_found',
            message: '标注不存在或已被删除',
        };
    }

    // Hidden and deleted threads are closed to new replies, including for the
    // author: a hidden annotation is a moderation decision, not a draft.
    if (status !== 'active' && status !== 'orphaned') {
        return {
            ok: false,
            reason: 'annotation_closed',
            message: '该标注已关闭讨论',
        };
    }

    let depth = 1;
    if (input.parentId !== null) {
        const parentDepth = await findCommentDepth(
            db,
            input.annotationId,
            input.parentId,
        );
        if (parentDepth === null) {
            return {
                ok: false,
                reason: 'parent_not_found',
                message: '回复的评论不存在',
                field: 'parentId',
            };
        }
        depth = parentDepth + 1;
        if (depth > ANNOTATION_LIMITS.replyDepthMax) {
            return {
                ok: false,
                reason: 'depth_exceeded',
                message: `回复层级最多 ${ANNOTATION_LIMITS.replyDepthMax} 层`,
                field: 'parentId',
            };
        }
    }

    const existing = await countCommentsForAnnotation(db, input.annotationId);
    if (existing >= ANNOTATION_LIMITS.commentsPerThread) {
        return {
            ok: false,
            reason: 'thread_full',
            message: `该标注的评论数量已达上限（${ANNOTATION_LIMITS.commentsPerThread} 条）`,
            field: 'content',
        };
    }

    const commentId = newId();
    const now = (input.now ?? new Date()).toISOString();
    await insertComment(db, {
        id: commentId,
        annotationId: input.annotationId,
        parentId: input.parentId,
        authorId: input.viewer.id,
        content: input.content,
        depth,
        createdAt: now,
        updatedAt: now,
    });

    const comment = await findCommentById(db, commentId);
    if (comment === null) {
        return {
            ok: false,
            reason: 'annotation_not_found',
            message: '评论创建失败，请稍后重试',
        };
    }
    return { ok: true, comment };
}
