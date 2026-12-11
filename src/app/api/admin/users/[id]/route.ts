/**
 * `PATCH /api/admin/users/:id` — change role and/or ban state.
 *
 * An admin can never demote or ban themselves (`403 forbidden`): otherwise a
 * single compromised or mistaken admin session could lock out the dashboard.
 */

import {
    asUserRole,
    asUserStatus,
    toAdminUserDto,
} from '@/server/database/mappers';
import {
    findAdminUserById,
    findUserById,
    updateUser,
} from '@/server/database/repositories/users';

import { canChangeUser } from '@/server/auth/permissions';
import { requireMutatingAdmin } from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { handleApi } from '@/server/api/handler';
import { nowIso } from '@/server/api/http';
import { API_ERRORS, json } from '@/server/api/response';
import { readJsonBody, updateUserSchema } from '@/server/api/validation';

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
        const body = await readJsonBody(request, updateUserSchema);
        if (!body.ok) return body.response;

        const target = await findUserById(guard.db, id);
        if (target === null) return API_ERRORS.notFound('用户不存在');

        const targetRole = asUserRole(target.role);
        const targetStatus = asUserStatus(target.status);
        const patch = body.data;

        if (
            !canChangeUser(
                guard.user,
                { id: target.id, role: targetRole, status: targetStatus },
                { role: patch.role, status: patch.status },
            )
        ) {
            return API_ERRORS.forbidden('管理员不能封禁或降级自己');
        }

        const now = nowIso();
        const updated = await updateUser(
            guard.db,
            id,
            {
                role: patch.role,
                status: patch.status,
                ...(patch.status === undefined
                    ? {}
                    : {
                          bannedReason:
                              patch.status === 'banned'
                                  ? (patch.reason ?? null)
                                  : null,
                      }),
            },
            now,
        );
        if (updated === null) return API_ERRORS.notFound('用户不存在');

        if (patch.role !== undefined && patch.role !== targetRole) {
            await logActivity(guard.db, {
                actorId: guard.user.id,
                action: ACTIVITY_ACTIONS.userRoleChanged,
                targetType: 'user',
                targetId: id,
                meta: { from: targetRole, to: patch.role },
            });
        }

        if (patch.status !== undefined && patch.status !== targetStatus) {
            await logActivity(guard.db, {
                actorId: guard.user.id,
                action:
                    patch.status === 'banned'
                        ? ACTIVITY_ACTIONS.userBanned
                        : ACTIVITY_ACTIONS.userUnbanned,
                targetType: 'user',
                targetId: id,
                meta: { from: targetStatus, to: patch.status },
            });
        }

        const refreshed = await findAdminUserById(guard.db, id);
        if (refreshed === null) return API_ERRORS.notFound('用户不存在');
        return json(toAdminUserDto(refreshed));
    });
}
