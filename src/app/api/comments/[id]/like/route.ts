/**
 * `POST /api/comments/:id/like` — like a comment inside an annotation thread.
 * `DELETE …/like` — take the like back.
 *
 * Idempotent (primary key is comment + user); only active comments can be
 * liked. Counts are derived on read, so a double submit cannot inflate them.
 */

import { asCommentStatus } from '@/server/database/mappers';
import { findCommentById } from '@/server/database/repositories/comments';
import {
    countCommentLikes,
    deleteCommentLike,
    insertCommentLike,
} from '@/server/database/repositories/comment-likes';

import { requireMutatingViewer } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { nowIso } from '@/server/api/http';
import { limitForUser } from '@/server/api/rate-limit';
import { API_ERRORS, json } from '@/server/api/response';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

async function loadComment(
    db: Parameters<typeof findCommentById>[0],
    id: string,
) {
    const comment = await findCommentById(db, id);
    if (comment === null || asCommentStatus(comment.status) !== 'active')
        return null;
    return comment;
}

export async function POST(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const { id } = await ctx.params;
        if ((await loadComment(guard.db, id)) === null) {
            return API_ERRORS.notFound('评论不存在或已被删除');
        }

        const rate = await limitForUser(guard.db, 'likeCreate', guard.user.id);
        if (!rate.ok) {
            const response = API_ERRORS.rateLimited(rate.retryAfter);
            response.headers.set('Retry-After', String(rate.retryAfter));
            return response;
        }

        await insertCommentLike(guard.db, {
            commentId: id,
            userId: guard.user.id,
            createdAt: nowIso(),
        });
        const stats = await countCommentLikes(guard.db, id, guard.user.id);
        return json({ likeCount: stats.count, likedByMe: stats.liked });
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
        if ((await loadComment(guard.db, id)) === null) {
            return API_ERRORS.notFound('评论不存在或已被删除');
        }

        await deleteCommentLike(guard.db, {
            commentId: id,
            userId: guard.user.id,
        });
        const stats = await countCommentLikes(guard.db, id, guard.user.id);
        return json({ likeCount: stats.count, likedByMe: stats.liked });
    });
}
