/**
 * `PATCH /api/admin/reports/:id` — resolve or dismiss an open report.
 *
 * Already handled reports answer `409 conflict`; a missing one is `404`.
 */

import { asReportStatus, toReportDto } from '@/server/database/mappers';
import {
    findReportById,
    resolveReport,
} from '@/server/database/repositories/reports';

import { requireMutatingAdmin } from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { handleApi } from '@/server/api/handler';
import { nowIso } from '@/server/api/http';
import { API_ERRORS, json } from '@/server/api/response';
import { readJsonBody, updateReportSchema } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(
    request: Request,
    ctx: RouteContext,
): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingAdmin(request);
        if (!guard.ok) return guard.response;

        const { id } = await ctx.params;
        const body = await readJsonBody(request, updateReportSchema);
        if (!body.ok) return body.response;

        const report = await findReportById(guard.db, id);
        if (report === null) return API_ERRORS.notFound('举报不存在');

        if (asReportStatus(report.status) !== 'open') {
            return API_ERRORS.conflict('该举报已处理，不能重复操作');
        }

        const now = nowIso();
        const changed = await resolveReport(
            guard.db,
            id,
            body.data.status,
            now,
            guard.user.id,
        );
        if (changed === 0) {
            return API_ERRORS.conflict('该举报已处理，不能重复操作');
        }

        await logActivity(guard.db, {
            actorId: guard.user.id,
            action:
                body.data.status === 'resolved'
                    ? ACTIVITY_ACTIONS.reportResolved
                    : ACTIVITY_ACTIONS.reportDismissed,
            targetType: 'report',
            targetId: id,
            meta: {
                targetType: report.target_type,
                targetId: report.target_id,
                reason: report.reason,
            },
        });

        const updated = await findReportById(guard.db, id);
        if (updated === null) return API_ERRORS.notFound('举报不存在');
        return json(toReportDto(updated));
    });
}
