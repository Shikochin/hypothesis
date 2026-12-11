/**
 * `DELETE /api/comments/:id` — author or admin soft delete (204).
 * `PATCH /api/comments/:id` — admin only, `{ status: "active" | "hidden" }`.
 *
 * Soft delete keeps the row so replies stay readable; the DTO reports the
 * `deleted` status and the UI renders a placeholder.
 */

import { asCommentStatus, toCommentDto } from '@/server/database/mappers';
import {
    findCommentById,
    softDeleteComment,
    updateCommentStatus,
} from '@/server/database/repositories/comments';

import { canDelete } from '@/server/auth/permissions';
import {
    requireMutatingAdmin,
    requireMutatingViewer,
} from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { handleApi } from '@/server/api/handler';
import { nowIso } from '@/server/api/http';
import { API_ERRORS, json, noStore } from '@/server/api/response';
import { readJsonBody, updateStatusSchema } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

function noContent(): Response {
    return new Response(null, { status: 204, headers: noStore() });
}

export async function DELETE(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const { id } = await ctx.params;
        const comment = await findCommentById(guard.db, id);
        if (comment === null)
            return API_ERRORS.notFound('评论不存在或已被删除');

        if (!canDelete(guard.user, comment.author_id)) {
            return API_ERRORS.forbidden('只有作者或管理员可以删除评论');
        }

        if (asCommentStatus(comment.status) === 'deleted') {
            return noContent();
        }

        await softDeleteComment(guard.db, id, nowIso());
        await logActivity(guard.db, {
            actorId: guard.user.id,
            action: ACTIVITY_ACTIONS.commentDeleted,
            targetType: 'comment',
            targetId: id,
            meta: {
                annotationId: comment.annotation_id,
                byModerator: guard.user.id !== comment.author_id,
            },
        });

        return noContent();
    });
}

export async function PATCH(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingAdmin(request);
        if (!guard.ok) return guard.response;

        const { id } = await ctx.params;
        const body = await readJsonBody(request, updateStatusSchema);
        if (!body.ok) return body.response;

        const comment = await findCommentById(guard.db, id);
        if (comment === null)
            return API_ERRORS.notFound('评论不存在或已被删除');

        const current = asCommentStatus(comment.status);
        if (current === 'deleted') {
            // Deleted is final for the moderation API.
            return API_ERRORS.notFound('评论不存在或已被删除');
        }
        if (current === body.data.status) {
            return json(toCommentDto(comment, guard.user));
        }

        await updateCommentStatus(guard.db, id, body.data.status, nowIso());
        await logActivity(guard.db, {
            actorId: guard.user.id,
            action:
                body.data.status === 'hidden'
                    ? ACTIVITY_ACTIONS.commentHidden
                    : ACTIVITY_ACTIONS.commentRestored,
            targetType: 'comment',
            targetId: id,
            meta: { annotationId: comment.annotation_id, from: current },
        });

        const updated = await findCommentById(guard.db, id);
        if (updated === null)
            return API_ERRORS.notFound('评论不存在或已被删除');
        return json(toCommentDto(updated, guard.user));
    });
}
