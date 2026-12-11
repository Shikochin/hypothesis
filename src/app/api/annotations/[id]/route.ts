/**
 * `GET /api/annotations/:id` — the annotation thread (comments oldest first).
 * `DELETE /api/annotations/:id` — author or admin soft delete (204).
 * `PATCH /api/annotations/:id` — admin only, `{ status: "active" | "hidden" }`.
 *
 * Restricted annotations are `404` for anybody who is neither their author nor
 * a moderator, so their existence is not leaked.
 */

import {
    asAnnotationStatus,
    toAnnotationDto,
    toCommentDto,
} from '@/server/database/mappers';
import {
    findAnnotationById,
    softDeleteAnnotation,
    updateAnnotationStatus,
} from '@/server/database/repositories/annotations';
import { listCommentsByAnnotation } from '@/server/database/repositories/comments';
import { listCommentLikes } from '@/server/database/repositories/comment-likes';

import {
    canDelete,
    canModerate,
    canSeeAnnotation,
} from '@/server/auth/permissions';
import { getSessionUser } from '@/server/auth/session';
import {
    requireDatabase,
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

export async function GET(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const context = await requireDatabase();
        if (!context.ok) return context.response;

        const { id } = await ctx.params;
        const user = await getSessionUser(context.db, request);
        const annotation = await findAnnotationById(context.db, id, {
            isModerator: canModerate(user),
        });
        if (annotation === null) return API_ERRORS.notFound();

        if (
            !canSeeAnnotation(user, {
                authorId: annotation.author_id,
                status: asAnnotationStatus(annotation.status),
            })
        ) {
            return API_ERRORS.notFound();
        }

        const comments = await listCommentsByAnnotation(context.db, id, {
            isModerator: canModerate(user),
        });
        const likes = await listCommentLikes(context.db, id, user?.id ?? null);

        return json({
            annotation: toAnnotationDto(annotation, user),
            comments: comments.map((comment) =>
                toCommentDto(
                    comment,
                    user,
                    likes.get(comment.id) ?? { count: 0, liked: false },
                ),
            ),
        });
    });
}

export async function DELETE(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const { id } = await ctx.params;
        const annotation = await findAnnotationById(guard.db, id);
        if (annotation === null) return API_ERRORS.notFound();

        if (!canDelete(guard.user, annotation.author_id)) {
            return API_ERRORS.forbidden('只有作者或管理员可以删除标注');
        }

        const status = asAnnotationStatus(annotation.status);
        if (status === 'deleted') {
            // Idempotent: deleting twice succeeds without a second activity row.
            return noContent();
        }

        await softDeleteAnnotation(guard.db, id, nowIso());
        await logActivity(guard.db, {
            actorId: guard.user.id,
            action: ACTIVITY_ACTIONS.annotationDeleted,
            targetType: 'annotation',
            targetId: id,
            meta: {
                articleSlug: annotation.article_slug,
                byModerator: guard.user.id !== annotation.author_id,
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

        const annotation = await findAnnotationById(guard.db, id);
        if (annotation === null) return API_ERRORS.notFound();

        const current = asAnnotationStatus(annotation.status);
        if (current === 'deleted') {
            // Deleted is final for the moderation API (no undelete endpoint).
            return API_ERRORS.notFound();
        }
        if (current === body.data.status) {
            return json(toAnnotationDto(annotation, guard.user));
        }

        const now = nowIso();
        await updateAnnotationStatus(guard.db, id, body.data.status, now);
        await logActivity(guard.db, {
            actorId: guard.user.id,
            action:
                body.data.status === 'hidden'
                    ? ACTIVITY_ACTIONS.annotationHidden
                    : ACTIVITY_ACTIONS.annotationRestored,
            targetType: 'annotation',
            targetId: id,
            meta: { articleSlug: annotation.article_slug, from: current },
        });

        const updated = await findAnnotationById(guard.db, id, {
            isModerator: true,
        });
        if (updated === null) return API_ERRORS.notFound();
        return json(toAnnotationDto(updated, guard.user));
    });
}
