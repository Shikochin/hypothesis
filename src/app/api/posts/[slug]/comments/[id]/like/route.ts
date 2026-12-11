/**
 * `POST /api/posts/:slug/comments/:id/like` — like a comment.
 * `DELETE …/like` — take the like back.
 *
 * Both are idempotent: the primary key is (comment, user), so a double submit
 * can never inflate the count. Only active comments can be liked, and the slug
 * must match, so a like can never be attached through the wrong article.
 */

import {
    findPostCommentById,
    countLikes,
    deleteLike,
    insertLike,
} from '@/server/database/repositories/post-comments';

import { requireMutatingViewer } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { nowIso } from '@/server/api/http';
import { limitForUser } from '@/server/api/rate-limit';
import { API_ERRORS, json } from '@/server/api/response';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ slug: string; id: string }> };

async function resolveComment(
    db: Parameters<typeof findPostCommentById>[0],
    slug: string,
    id: string,
) {
    const comment = await findPostCommentById(db, id);
    if (
        comment === null ||
        comment.article_slug !== slug ||
        comment.status !== 'active'
    ) {
        return null;
    }
    return comment;
}

export async function POST(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const { slug, id } = await ctx.params;
        const comment = await resolveComment(guard.db, slug, id);
        if (comment === null)
            return API_ERRORS.notFound('评论不存在或已被删除');

        const rate = await limitForUser(guard.db, 'likeCreate', guard.user.id);
        if (!rate.ok) {
            const response = API_ERRORS.rateLimited(rate.retryAfter);
            response.headers.set('Retry-After', String(rate.retryAfter));
            return response;
        }

        await insertLike(guard.db, {
            commentId: id,
            userId: guard.user.id,
            createdAt: nowIso(),
        });
        const stats = await countLikes(guard.db, id, guard.user.id);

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

        const { slug, id } = await ctx.params;
        const comment = await resolveComment(guard.db, slug, id);
        if (comment === null)
            return API_ERRORS.notFound('评论不存在或已被删除');

        await deleteLike(guard.db, { commentId: id, userId: guard.user.id });
        const stats = await countLikes(guard.db, id, guard.user.id);

        return json({ likeCount: stats.count, likedByMe: stats.liked });
    });
}
