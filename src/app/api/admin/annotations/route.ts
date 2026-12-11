/**
 * `GET /api/admin/annotations?slug=&userId=&status=&page=` — moderation list.
 *
 * Every status is visible here (including hidden/deleted/orphaned), newest
 * first, with a pagination envelope.
 */

import { toAnnotationDto } from '@/server/database/mappers';
import { listAnnotationsForAdmin } from '@/server/database/repositories/annotations';

import { requireAdmin } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { json } from '@/server/api/response';
import { buildPagination } from '@/server/api/types';
import {
    adminAnnotationsQuerySchema,
    readQuery,
} from '@/server/api/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireAdmin(request);
        if (!guard.ok) return guard.response;

        const query = readQuery(request, adminAnnotationsQuerySchema);
        if (!query.ok) return query.response;

        const pageSize = query.data.pageSize ?? 20;
        const { rows, total } = await listAnnotationsForAdmin(guard.db, {
            slug: query.data.slug,
            userId: query.data.userId,
            status: query.data.status,
            query: query.data.query,
            page: query.data.page,
            pageSize,
        });

        return json({
            annotations: rows.map((row) => toAnnotationDto(row, guard.user)),
            pagination: buildPagination(query.data.page, pageSize, total),
        });
    });
}
