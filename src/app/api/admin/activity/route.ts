/**
 * `GET /api/admin/activity?page=` — recent moderation and community activity.
 */

import { toActivityDto } from '@/server/database/mappers';
import { listActivity } from '@/server/database/repositories/activity';

import { requireAdmin } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { json } from '@/server/api/response';
import { buildPagination } from '@/server/api/types';
import { adminActivityQuerySchema, readQuery } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireAdmin(request);
        if (!guard.ok) return guard.response;

        const query = readQuery(request, adminActivityQuerySchema);
        if (!query.ok) return query.response;

        const pageSize = query.data.pageSize ?? 20;
        const { rows, total } = await listActivity(guard.db, {
            page: query.data.page,
            pageSize,
        });

        return json({
            activity: rows.map(toActivityDto),
            pagination: buildPagination(query.data.page, pageSize, total),
        });
    });
}
