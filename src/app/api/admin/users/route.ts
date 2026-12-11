/**
 * `GET /api/admin/users?query=&page=` — paginated user list with content counts.
 */

import { toAdminUserDto } from '@/server/database/mappers';
import { listUsers } from '@/server/database/repositories/users';

import { requireAdmin } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { json } from '@/server/api/response';
import { buildPagination } from '@/server/api/types';
import { adminUsersQuerySchema, readQuery } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireAdmin(request);
        if (!guard.ok) return guard.response;

        const query = readQuery(request, adminUsersQuerySchema);
        if (!query.ok) return query.response;

        const pageSize = query.data.pageSize ?? 20;
        const { rows, total } = await listUsers(guard.db, {
            query: query.data.query,
            page: query.data.page,
            pageSize,
        });

        return json({
            users: rows.map(toAdminUserDto),
            pagination: buildPagination(query.data.page, pageSize, total),
        });
    });
}
