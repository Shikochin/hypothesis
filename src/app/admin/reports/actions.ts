'use server';

/**
 * Report queue actions: resolve or dismiss one open report.
 *
 * Resolving a report does not change the reported content — moderators hide or
 * delete the content from its own detail page, so the queue stays an inbox and
 * the moderation trail (who hid what, when) stays in `activity_log`.
 */

import { revalidatePath } from 'next/cache';

import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { nowIso } from '@/server/api/http';
import {
    findReportById,
    resolveReport,
} from '@/server/database/repositories/reports';

import { requireAdminAction } from '@/features/dashboard/lib/admin-context';
import {
    ACTION_NOT_FOUND,
    actionError,
    actionSuccess,
    type ActionState,
} from '@/features/dashboard/lib/action-state';
import { validateId } from '@/features/dashboard/lib/validation';

type Resolution = 'resolved' | 'dismissed';

function revalidateDashboard(): void {
    revalidatePath('/admin', 'layout');
}

async function resolve(
    formData: FormData,
    status: Resolution,
): Promise<ActionState> {
    const gate = await requireAdminAction();
    if (!gate.ok) return actionError(gate.message);

    const id = validateId(formData.get('id'));
    if (!id.ok) return actionError(id.message);

    const { db, viewer } = gate.context;
    const report = await findReportById(db, id.value);
    if (report === null) return actionError(ACTION_NOT_FOUND);
    if (report.status !== 'open') return actionError('该举报已经处理过了。');

    const changed = await resolveReport(
        db,
        id.value,
        status,
        nowIso(),
        viewer.id,
    );
    if (changed === 0) return actionError('该举报已经处理过了。');

    await logActivity(db, {
        actorId: viewer.id,
        action:
            status === 'resolved'
                ? ACTIVITY_ACTIONS.reportResolved
                : ACTIVITY_ACTIONS.reportDismissed,
        targetType: 'report',
        targetId: id.value,
        meta: {
            reason: report.reason,
            targetType: report.target_type,
        },
    });
    revalidateDashboard();
    return actionSuccess(
        status === 'resolved' ? '举报已标记为已处理。' : '举报已驳回。',
    );
}

async function run(work: () => Promise<ActionState>): Promise<ActionState> {
    try {
        return await work();
    } catch (error) {
        const detail = error instanceof Error ? error.message : 'unknown error';
        console.error(`[dashboard] report action failed: ${detail}`);
        return actionError('操作失败，请稍后重试。');
    }
}

export async function resolveReportAction(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(() => resolve(formData, 'resolved'));
}

export async function dismissReportAction(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(() => resolve(formData, 'dismissed'));
}
