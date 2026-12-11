/**
 * `GET /api/posts/:slug/comments` — public comment list for one article.
 * `POST /api/posts/:slug/comments` — create a comment, or a reply when
 * `parentId` is present.
 *
 * Reads are anonymous; writes need the site session (GitHub OAuth), CSRF and a
 * rate limit. Replies are one level deep, enforced server-side in the domain
 * module, never from a client-supplied depth.
 */

import { toPostCommentDto } from '@/server/database/mappers';
import {
    listCommentsByArticle,
    listLikesByArticle,
} from '@/server/database/repositories/post-comments';

import { createPostComment } from '@/server/comments/post-thread';

import { canModerate } from '@/server/auth/permissions';
import { getSessionUser } from '@/server/auth/session';
import { requireDatabase, requireMutatingViewer } from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { handleApi } from '@/server/api/handler';
import { limitForUser } from '@/server/api/rate-limit';
import { API_ERRORS, json } from '@/server/api/response';
import { createCommentSchema, readJsonBody } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ slug: string }> };

const FAILURES = {
    parent_not_found: () =>
        API_ERRORS.validation('请求参数不合法', {
            parentId: '回复的评论不存在',
        }),
    parent_closed: () =>
        API_ERRORS.validation('请求参数不合法', {
            parentId: '这条评论已关闭，无法回复',
        }),
    depth_exceeded: (message: string) =>
        API_ERRORS.validation('请求参数不合法', { parentId: message }),
    article_full: (message: string) =>
        API_ERRORS.validation('请求参数不合法', { content: message }),
} as const;

export async function GET(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const context = await requireDatabase();
        if (!context.ok) return context.response;

        const { slug } = await ctx.params;
        const user = await getSessionUser(context.db, request);
        const comments = await listCommentsByArticle(context.db, slug, {
            isModerator: canModerate(user),
        });
        const likes = await listLikesByArticle(
            context.db,
            slug,
            user?.id ?? null,
        );

        return json({
            comments: comments.map((comment) =>
                toPostCommentDto(
                    comment,
                    user,
                    likes.get(comment.id) ?? { count: 0, liked: false },
                ),
            ),
        });
    });
}

export async function POST(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const { slug } = await ctx.params;
        const body = await readJsonBody(request, createCommentSchema);
        if (!body.ok) return body.response;

        const rate = await limitForUser(
            guard.db,
            'postCommentCreate',
            guard.user.id,
        );
        if (!rate.ok) {
            const response = API_ERRORS.rateLimited(rate.retryAfter);
            response.headers.set('Retry-After', String(rate.retryAfter));
            return response;
        }

        const result = await createPostComment(guard.db, {
            articleSlug: slug,
            parentId: body.data.parentId ?? null,
            content: body.data.content,
            viewer: guard.user,
        });

        if (!result.ok) return FAILURES[result.reason](result.message);

        await logActivity(guard.db, {
            actorId: guard.user.id,
            action: ACTIVITY_ACTIONS.commentCreated,
            targetType: 'comment',
            targetId: result.comment.id,
            meta: { articleSlug: slug, parentId: result.comment.parent_id },
        });

        return json(toPostCommentDto(result.comment, guard.user), {
            status: 201,
        });
    });
}
