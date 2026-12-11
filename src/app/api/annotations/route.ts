/**
 * `GET /api/annotations?slug=<slug>` — public annotation list for one article.
 * `POST /api/annotations` — create an annotation plus its opening comment.
 *
 * The list includes restricted annotations (hidden/deleted/orphaned) only when
 * the viewer moderates or authored them. `status` is always present in the DTO
 * so the UI can label them.
 */

import { asAnnotationStatus, toAnnotationDto } from '@/server/database/mappers';
import {
    findAnnotationById,
    insertAnnotation,
    listAnnotationsByArticle,
} from '@/server/database/repositories/annotations';
import { insertComment } from '@/server/database/repositories/comments';

import { canModerate } from '@/server/auth/permissions';
import { getSessionUser } from '@/server/auth/session';
import { requireDatabase, requireMutatingViewer } from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { handleApi } from '@/server/api/handler';
import { newId, nowIso } from '@/server/api/http';
import { limitForUser } from '@/server/api/rate-limit';
import { API_ERRORS, json } from '@/server/api/response';
import {
    createAnnotationSchema,
    listAnnotationsQuerySchema,
    readJsonBody,
    readQuery,
} from '@/server/api/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        const context = await requireDatabase();
        if (!context.ok) return context.response;

        const query = readQuery(request, listAnnotationsQuerySchema);
        if (!query.ok) return query.response;

        const user = await getSessionUser(context.db, request);
        const rows = await listAnnotationsByArticle(
            context.db,
            query.data.slug,
            {
                viewerId: user?.id ?? null,
                isModerator: canModerate(user),
            },
        );
        return json({
            annotations: rows.map((row) => toAnnotationDto(row, user)),
            viewer: user,
        });
    });
}

export async function POST(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const body = await readJsonBody(request, createAnnotationSchema);
        if (!body.ok) return body.response;

        const rate = await limitForUser(
            guard.db,
            'annotationCreate',
            guard.user.id,
        );
        if (!rate.ok) {
            const response = API_ERRORS.rateLimited(rate.retryAfter);
            response.headers.set('Retry-After', String(rate.retryAfter));
            return response;
        }

        const input = body.data;
        const annotationId = newId();
        const now = nowIso();
        const selectorJson = JSON.stringify({
            exact: input.selector.exact,
            prefix: input.selector.prefix,
            suffix: input.selector.suffix,
            ...(input.selector.start === undefined
                ? {}
                : { start: input.selector.start }),
            ...(input.selector.end === undefined
                ? {}
                : { end: input.selector.end }),
        });

        await insertAnnotation(guard.db, {
            id: annotationId,
            articleSlug: input.articleSlug,
            // `CreateAnnotationInput` only carries the content hash; it doubles as the
            // article revision the annotation was created against.
            articleRevision: input.contentHash,
            contentHash: input.contentHash,
            selector: selectorJson,
            selectedText: input.selectedText,
            startOffset: input.selector.start ?? null,
            endOffset: input.selector.end ?? null,
            authorId: guard.user.id,
            createdAt: now,
            updatedAt: now,
        });

        await insertComment(guard.db, {
            id: newId(),
            annotationId,
            parentId: null,
            authorId: guard.user.id,
            content: input.content,
            depth: 1,
            createdAt: now,
            updatedAt: now,
        });

        await logActivity(guard.db, {
            actorId: guard.user.id,
            action: ACTIVITY_ACTIONS.annotationCreated,
            targetType: 'annotation',
            targetId: annotationId,
            meta: { articleSlug: input.articleSlug },
        });

        const row = await findAnnotationById(guard.db, annotationId, {
            isModerator: canModerate(guard.user),
        });
        if (row === null) return API_ERRORS.server('标注创建失败，请稍后重试');

        // Defensive: the row was inserted as `active` by the repository.
        if (asAnnotationStatus(row.status) !== 'active') {
            return API_ERRORS.server('标注创建失败，请稍后重试');
        }

        return json(toAnnotationDto(row, guard.user), { status: 201 });
    });
}
