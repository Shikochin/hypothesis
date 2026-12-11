/**
 * `DELETE /api/posts/:slug/comments/:id` — soft delete a comment (204).
 *
 * Allowed for the author and for moderators; the slug is part of the path so a
 * comment can never be deleted through the wrong article.
 */

import { deletePostComment } from '@/server/comments/post-thread';

import { requireMutatingViewer } from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { handleApi } from '@/server/api/handler';
import { API_ERRORS, noStore } from '@/server/api/response';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ slug: string; id: string }> };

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

        const { slug, id } = await ctx.params;
        const result = await deletePostComment(guard.db, {
            id,
            articleSlug: slug,
            viewer: guard.user,
        });

        if (!result.ok) {
            if (result.reason === 'not_found')
                return API_ERRORS.notFound('评论不存在或已被删除');
            return API_ERRORS.forbidden('只能删除自己的评论');
        }

        await logActivity(guard.db, {
            actorId: guard.user.id,
            action: ACTIVITY_ACTIONS.commentDeleted,
            targetType: 'comment',
            targetId: id,
            meta: { articleSlug: slug },
        });

        return noContent();
    });
}
