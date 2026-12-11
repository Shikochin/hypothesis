/**
 * `GET /api/admin/stats` — counts for the dashboard cards.
 */

import {
    countAnnotationsByStatus,
    countAnnotationsSince,
} from '@/server/database/repositories/annotations';
import {
    countCommentsByStatus,
    countCommentsSince,
} from '@/server/database/repositories/comments';
import { countReportsByStatus } from '@/server/database/repositories/reports';
import { countUsers } from '@/server/database/repositories/users';

import { requireAdmin } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { json } from '@/server/api/response';
import type { AdminStats } from '@/server/api/types';

export const dynamic = 'force-dynamic';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireAdmin(request);
        if (!guard.ok) return guard.response;

        const since = new Date(Date.now() - SEVEN_DAYS_MS).toISOString();
        const database = guard.db;

        const [
            users,
            annotations,
            comments,
            reports,
            annotationsRecent,
            commentsRecent,
        ] = await Promise.all([
            countUsers(database),
            countAnnotationsByStatus(database),
            countCommentsByStatus(database),
            countReportsByStatus(database),
            countAnnotationsSince(database, since),
            countCommentsSince(database, since),
        ]);

        const stats: AdminStats = {
            users,
            annotations: { ...annotations, last7Days: annotationsRecent },
            comments: { ...comments, last7Days: commentsRecent },
            reports,
        };

        return json(stats);
    });
}
