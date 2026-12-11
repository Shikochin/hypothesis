'use server';

/**
 * User role and ban management.
 *
 * The same rules as `src/server/auth/permissions.ts` are enforced again here:
 * an admin can never demote or ban themselves, because that is how a single
 * session would lock every moderator out of the dashboard. The UI disables those
 * buttons, but a disabled button is not a security boundary.
 */

import { revalidatePath } from 'next/cache';

import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { nowIso } from '@/server/api/http';
import { asUserRole, asUserStatus } from '@/server/database/mappers';
import { findUserById, updateUser } from '@/server/database/repositories/users';
import { deleteSessionsForUser } from '@/server/database/repositories/sessions';
import { canChangeUser } from '@/server/auth/permissions';

import { requireAdminAction } from '@/features/dashboard/lib/admin-context';
import {
    ACTION_NOT_FOUND,
    actionError,
    actionSuccess,
    type ActionState,
} from '@/features/dashboard/lib/action-state';
import {
    validateBanReason,
    validateId,
    validateUserRole,
    validateUserStatus,
} from '@/features/dashboard/lib/validation';

function revalidateDashboard(): void {
    revalidatePath('/admin', 'layout');
}

async function run(work: () => Promise<ActionState>): Promise<ActionState> {
    try {
        return await work();
    } catch (error) {
        const detail = error instanceof Error ? error.message : 'unknown error';
        console.error(`[dashboard] user action failed: ${detail}`);
        return actionError('操作失败，请稍后重试。');
    }
}

export async function updateUserRole(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);
        const role = validateUserRole(formData.get('role'));
        if (!role.ok) return actionError(role.message);

        const { db, viewer } = gate.context;
        const targetRow = await findUserById(db, id.value);
        if (targetRow === null) return actionError(ACTION_NOT_FOUND);

        const target = {
            id: targetRow.id,
            role: asUserRole(targetRow.role),
            status: asUserStatus(targetRow.status),
        };
        if (!canChangeUser(viewer, target, { role: role.value })) {
            return actionError(
                target.id === viewer.id
                    ? '不能修改自己的管理员权限。'
                    : '没有权限修改该用户的角色。',
            );
        }

        const updated = await updateUser(
            db,
            id.value,
            { role: role.value },
            nowIso(),
        );
        if (updated === null)
            return actionError('更新失败，用户可能已不存在。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.userRoleChanged,
            targetType: 'user',
            targetId: id.value,
            meta: { from: targetRow.role, to: role.value },
        });
        revalidateDashboard();
        return actionSuccess(
            role.value === 'admin'
                ? `已将 @${updated.username} 设为管理员。`
                : `已取消 @${updated.username} 的管理员权限。`,
        );
    });
}

export async function updateUserStatus(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);
        const status = validateUserStatus(formData.get('status'));
        if (!status.ok) return actionError(status.message);

        const { db, viewer } = gate.context;
        const targetRow = await findUserById(db, id.value);
        if (targetRow === null) return actionError(ACTION_NOT_FOUND);

        const target = {
            id: targetRow.id,
            role: asUserRole(targetRow.role),
            status: asUserStatus(targetRow.status),
        };
        if (!canChangeUser(viewer, target, { status: status.value })) {
            return actionError(
                target.id === viewer.id
                    ? '不能封禁自己的账号。'
                    : '没有权限修改该用户的状态。',
            );
        }

        if (status.value === 'banned') {
            const reason = validateBanReason(formData.get('reason'));
            if (!reason.ok) return actionError(reason.message);

            const updated = await updateUser(
                db,
                id.value,
                { status: 'banned', bannedReason: reason.value },
                nowIso(),
            );
            if (updated === null)
                return actionError('封禁失败，用户可能已不存在。');

            // Banned accounts keep read access but cannot act; revoking the sessions
            // makes sure an already-open session cannot keep mutating either.
            await deleteSessionsForUser(db, id.value);

            await logActivity(db, {
                actorId: viewer.id,
                action: ACTIVITY_ACTIONS.userBanned,
                targetType: 'user',
                targetId: id.value,
                meta: { reason: reason.value },
            });
            revalidateDashboard();
            return actionSuccess(`已封禁 @${updated.username}。`);
        }

        if (targetRow.status === 'active') {
            return actionError('该账号当前未被封禁。');
        }

        const updated = await updateUser(
            db,
            id.value,
            { status: 'active', bannedReason: null },
            nowIso(),
        );
        if (updated === null)
            return actionError('解封失败，用户可能已不存在。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.userUnbanned,
            targetType: 'user',
            targetId: id.value,
            meta: { from: targetRow.status, to: 'active' },
        });
        revalidateDashboard();
        return actionSuccess(`已解除 @${updated.username} 的封禁。`);
    });
}
