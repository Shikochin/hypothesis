/**
 * `POST /api/annotations/:id/comments` — reply in a thread.
 *
 * Validation order:
 *   1. CSRF + session + ban state
 *   2. body schema (content ≤ 2000 chars, `parentId` optional)
 *   3. rate limit (30 comments / hour / user)
 *   4. domain rules (thread open, parent exists, depth ≤ 3, ≤ 200 comments)
 */

import { toCommentDto } from '@/server/database/mappers';

import { requireMutatingViewer } from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { createAnnotationComment } from '@/server/annotations/thread';
import { handleApi } from '@/server/api/handler';
import { limitForUser } from '@/server/api/rate-limit';
import { API_ERRORS, json } from '@/server/api/response';
import { createCommentSchema, readJsonBody } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

const FAILURES = {
    annotation_not_found: () => API_ERRORS.notFound('标注不存在或已被删除'),
    annotation_closed: () => API_ERRORS.validation('该标注已关闭讨论'),
    parent_not_found: () =>
        API_ERRORS.validation('请求参数不合法', {
            parentId: '回复的评论不存在',
        }),
    depth_exceeded: (message: string) =>
        API_ERRORS.validation('请求参数不合法', { parentId: message }),
    thread_full: (message: string) =>
        API_ERRORS.validation('请求参数不合法', { content: message }),
} as const;

export async function POST(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const { id } = await ctx.params;
        const body = await readJsonBody(request, createCommentSchema);
        if (!body.ok) return body.response;

        const rate = await limitForUser(
            guard.db,
            'commentCreate',
            guard.user.id,
        );
        if (!rate.ok) {
            const response = API_ERRORS.rateLimited(rate.retryAfter);
            response.headers.set('Retry-After', String(rate.retryAfter));
            return response;
        }

        const result = await createAnnotationComment(guard.db, {
            annotationId: id,
            parentId: body.data.parentId ?? null,
            content: body.data.content,
            viewer: guard.user,
        });

        if (!result.ok) {
            return FAILURES[result.reason](result.message);
        }

        await logActivity(guard.db, {
            actorId: guard.user.id,
            action: ACTIVITY_ACTIONS.commentCreated,
            targetType: 'comment',
            targetId: result.comment.id,
            meta: {
                annotationId: id,
                parentId: result.comment.parent_id,
                depth: result.comment.depth,
            },
        });

        return json(toCommentDto(result.comment, guard.user), { status: 201 });
    });
}
