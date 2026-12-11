/**
 * Which user-management buttons a moderator may actually use.
 *
 * The rule itself lives in `src/server/auth/permissions.ts` (`canChangeUser`)
 * and is reused verbatim — the dashboard only turns it into per-button display
 * state. The server action refuses the same cases again, because a disabled
 * button is not a security boundary.
 */

import type { UserRole, UserStatus } from '@/features/annotations/types';

import {
    canChangeUser,
    canModerate,
    type Viewer,
} from '@/server/auth/permissions';

export type UserActionKind = 'promote' | 'demote' | 'ban' | 'unban';

export type UserTarget = {
    id: string;
    role: UserRole;
    status: UserStatus;
};

export type UserActionAvailability = {
    enabled: boolean;
    /** Why the button is disabled, rendered next to it and as `title`. */
    reason: string | null;
};

const NEEDS_ADMIN = '需要管理员权限';
const SELF_TARGET = '不能对自己执行此操作';

function availability(
    viewer: Viewer,
    target: UserTarget,
    patch: { role?: UserRole; status?: UserStatus },
): UserActionAvailability {
    if (!canModerate(viewer)) return { enabled: false, reason: NEEDS_ADMIN };
    if (canChangeUser(viewer, target, patch))
        return { enabled: true, reason: null };
    return { enabled: false, reason: SELF_TARGET };
}

/** Display state for one action on one row. */
export function userActionAvailability(
    viewer: Viewer,
    target: UserTarget,
    kind: UserActionKind,
): UserActionAvailability {
    switch (kind) {
        case 'promote':
            return availability(viewer, target, { role: 'admin' });
        case 'demote':
            return availability(viewer, target, { role: 'user' });
        case 'ban':
            return availability(viewer, target, { status: 'banned' });
        case 'unban':
            return availability(viewer, target, { status: 'active' });
    }
}

/** Every action for a row, keyed by kind (used by tests and by the row menu). */
export function userRowActions(
    viewer: Viewer,
    target: UserTarget,
): Record<UserActionKind, UserActionAvailability> {
    return {
        promote: userActionAvailability(viewer, target, 'promote'),
        demote: userActionAvailability(viewer, target, 'demote'),
        ban: userActionAvailability(viewer, target, 'ban'),
        unban: userActionAvailability(viewer, target, 'unban'),
    };
}

/** The one role/status action a row should offer, given the target's state. */
export function primaryUserActions(
    viewer: Viewer,
    target: UserTarget,
): Array<{
    kind: UserActionKind;
    label: string;
    availability: UserActionAvailability;
}> {
    const actions: Array<{
        kind: UserActionKind;
        label: string;
        availability: UserActionAvailability;
    }> = [];
    actions.push(
        target.role === 'admin'
            ? {
                  kind: 'demote',
                  label: '取消管理员',
                  availability: userActionAvailability(
                      viewer,
                      target,
                      'demote',
                  ),
              }
            : {
                  kind: 'promote',
                  label: '设为管理员',
                  availability: userActionAvailability(
                      viewer,
                      target,
                      'promote',
                  ),
              },
    );
    actions.push(
        target.status === 'banned'
            ? {
                  kind: 'unban',
                  label: '解除封禁',
                  availability: userActionAvailability(viewer, target, 'unban'),
              }
            : {
                  kind: 'ban',
                  label: '封禁',
                  availability: userActionAvailability(viewer, target, 'ban'),
              },
    );
    return actions;
}

/** True when the viewer is looking at their own account row. */
export function isSelfTarget(viewer: Viewer, target: { id: string }): boolean {
    return viewer !== null && viewer.id === target.id;
}
