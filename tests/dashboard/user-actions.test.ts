import { describe, expect, it } from 'vitest';

import {
    isSelfTarget,
    primaryUserActions,
    userActionAvailability,
    userRowActions,
} from '@/features/dashboard/lib/user-actions';

const admin = {
    id: 'admin-1',
    role: 'admin' as const,
    status: 'active' as const,
};
const otherAdmin = {
    id: 'admin-2',
    role: 'admin' as const,
    status: 'active' as const,
};
const member = {
    id: 'user-1',
    role: 'user' as const,
    status: 'active' as const,
};
const banned = {
    id: 'user-2',
    role: 'user' as const,
    status: 'banned' as const,
};

describe('userActionAvailability', () => {
    it('refuses a self-targeted ban and explains why (UI display rule)', () => {
        const availability = userActionAvailability(admin, admin, 'ban');
        expect(availability.enabled).toBe(false);
        expect(availability.reason).toBe('不能对自己执行此操作');
    });

    it('refuses a self-targeted demotion', () => {
        expect(userActionAvailability(admin, admin, 'demote')).toEqual({
            enabled: false,
            reason: '不能对自己执行此操作',
        });
    });

    it('still allows a self-targeted promotion or unban, matching the server rule', () => {
        expect(userActionAvailability(admin, admin, 'unban').enabled).toBe(
            true,
        );
        expect(userActionAvailability(admin, admin, 'promote').enabled).toBe(
            true,
        );
    });

    it('allows actions on other accounts', () => {
        expect(userActionAvailability(admin, member, 'promote').enabled).toBe(
            true,
        );
        expect(userActionAvailability(admin, member, 'ban').enabled).toBe(true);
        expect(
            userActionAvailability(admin, otherAdmin, 'demote').enabled,
        ).toBe(true);
        expect(userActionAvailability(admin, banned, 'unban').enabled).toBe(
            true,
        );
    });

    it('disables everything for a non-admin viewer', () => {
        expect(userActionAvailability(member, banned, 'unban')).toEqual({
            enabled: false,
            reason: '需要管理员权限',
        });
        expect(userActionAvailability(member, member, 'ban').reason).toBe(
            '需要管理员权限',
        );
    });

    it('disables everything for an anonymous viewer', () => {
        expect(userActionAvailability(null, member, 'promote').enabled).toBe(
            false,
        );
        expect(userActionAvailability(null, member, 'promote').reason).toBe(
            '需要管理员权限',
        );
    });

    it('treats a banned admin as unable to moderate', () => {
        const bannedAdmin = {
            id: 'admin-3',
            role: 'admin' as const,
            status: 'banned' as const,
        };
        expect(userActionAvailability(bannedAdmin, member, 'ban').enabled).toBe(
            false,
        );
    });
});

describe('userRowActions', () => {
    it('returns one entry per action kind', () => {
        expect(Object.keys(userRowActions(admin, member))).toEqual([
            'promote',
            'demote',
            'ban',
            'unban',
        ]);
    });
});

describe('primaryUserActions', () => {
    it('offers the opposite role and status action for a regular active user', () => {
        const actions = primaryUserActions(admin, member);
        expect(actions.map((action) => action.kind)).toEqual([
            'promote',
            'ban',
        ]);
        expect(actions.map((action) => action.label)).toEqual([
            '设为管理员',
            '封禁',
        ]);
        expect(actions.every((action) => action.availability.enabled)).toBe(
            true,
        );
    });

    it('offers demote and unban for a banned admin', () => {
        const actions = primaryUserActions(admin, {
            ...otherAdmin,
            status: 'banned',
        });
        expect(actions.map((action) => action.kind)).toEqual([
            'demote',
            'unban',
        ]);
    });

    it('renders the self row with disabled actions', () => {
        const actions = primaryUserActions(admin, admin);
        expect(actions.every((action) => action.availability.enabled)).toBe(
            false,
        );
    });
});

describe('isSelfTarget', () => {
    it("detects the viewer's own row", () => {
        expect(isSelfTarget(admin, admin)).toBe(true);
        expect(isSelfTarget(admin, member)).toBe(false);
        expect(isSelfTarget(null, member)).toBe(false);
    });
});
