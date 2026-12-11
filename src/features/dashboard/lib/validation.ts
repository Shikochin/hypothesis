/**
 * Input validation for the dashboard's server actions.
 *
 * A server action is an untrusted entry point: the id, the status and the ban
 * reason all arrive from the browser and are checked here before any repository
 * call. Messages are user-facing Chinese; the shapes are reused by the client
 * components so the UI and the action cannot drift.
 */

import type { UserRole, UserStatus } from '@/features/annotations/types';

import { isSafeId } from '@/features/dashboard/lib/query';

export type Validated<T> =
    { ok: true; value: T } | { ok: false; message: string };

const USER_ROLES: readonly UserRole[] = ['user', 'admin'];
const USER_STATUSES: readonly UserStatus[] = ['active', 'banned'];

/** UUID from a form field; rejects a missing, repeated or malformed value. */
export function validateId(raw: FormDataEntryValue | null): Validated<string> {
    if (typeof raw !== 'string')
        return { ok: false, message: '缺少有效的目标 ID' };
    const value = raw.trim();
    if (!isSafeId(value)) return { ok: false, message: '目标 ID 不合法' };
    return { ok: true, value };
}

export function validateUserRole(
    raw: FormDataEntryValue | null,
): Validated<UserRole> {
    if (typeof raw !== 'string') return { ok: false, message: '缺少角色参数' };
    const value = raw.trim() as UserRole;
    if (!USER_ROLES.includes(value))
        return { ok: false, message: '角色参数不合法' };
    return { ok: true, value };
}

export function validateUserStatus(
    raw: FormDataEntryValue | null,
): Validated<UserStatus> {
    if (typeof raw !== 'string') return { ok: false, message: '缺少状态参数' };
    const value = raw.trim() as UserStatus;
    if (!USER_STATUSES.includes(value))
        return { ok: false, message: '状态参数不合法' };
    return { ok: true, value };
}

/** Reason length bounds for a ban, matching what the dialog enforces. */
export const BAN_REASON_MIN = 2;
export const BAN_REASON_MAX = 200;

/**
 * A ban always carries a reason: it is shown to the banned user's moderators in
 * `activity_log` and in the user list, and it is what makes the action auditable.
 */
export function validateBanReason(
    raw: FormDataEntryValue | null,
): Validated<string> {
    if (typeof raw !== 'string')
        return { ok: false, message: '请填写封禁理由' };
    const value = raw.replace(/\s+/g, ' ').trim();
    if (value.length < BAN_REASON_MIN)
        return { ok: false, message: '请填写封禁理由（至少 2 个字）' };
    if (value.length > BAN_REASON_MAX) {
        return {
            ok: false,
            message: `封禁理由不能超过 ${BAN_REASON_MAX} 个字`,
        };
    }
    return { ok: true, value };
}

/** Read a form field as a trimmed string; `""` when absent. */
export function formString(formData: FormData, name: string): string {
    const value = formData.get(name);
    return typeof value === 'string' ? value.trim() : '';
}
