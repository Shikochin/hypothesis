/**
 * `GET /api/admin/reports?status=open` — moderation report queue.
 *
 * Open reports always sort first, then newest first, so an unfiltered queue is
 * immediately actionable.
 */

import { toReportDto } from '@/server/database/mappers';
import { listReports } from '@/server/database/repositories/reports';

import { requireAdmin } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { json } from '@/server/api/response';
import { buildPagination } from '@/server/api/types';
import { adminReportsQuerySchema, readQuery } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireAdmin(request);
        if (!guard.ok) return guard.response;

        const query = readQuery(request, adminReportsQuerySchema);
        if (!query.ok) return query.response;

        const pageSize = query.data.pageSize ?? 20;
        const { rows, total } = await listReports(guard.db, {
            status: query.data.status,
            page: query.data.page,
            pageSize,
        });

        return json({
            reports: rows.map(toReportDto),
            pagination: buildPagination(query.data.page, pageSize, total),
        });
    });
}
