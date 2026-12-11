import { describe, expect, it } from 'vitest';

import {
    canChangeUser,
    canDelete,
    canModerate,
    canSeeAnnotation,
    canSeeComment,
    isActive,
    isAdmin,
    isAdminLogin,
    isBanned,
    isMine,
    isOrphaned,
    isRestrictedStatus,
    isSignedIn,
} from '@/server/auth/permissions';

const anonymous = null;
const author = {
    id: 'u-author',
    role: 'user' as const,
    status: 'active' as const,
};
const stranger = {
    id: 'u-stranger',
    role: 'user' as const,
    status: 'active' as const,
};
const admin = {
    id: 'u-admin',
    role: 'admin' as const,
    status: 'active' as const,
};
const bannedUser = {
    id: 'u-banned',
    role: 'user' as const,
    status: 'banned' as const,
};
const bannedAdmin = {
    id: 'u-banned-admin',
    role: 'admin' as const,
    status: 'banned' as const,
};

describe('permissions matrix', () => {
    const viewers = [
        ['anonymous', anonymous],
        ['author', author],
        ['stranger', stranger],
        ['admin', admin],
        ['banned author', bannedUser],
        ['banned admin', bannedAdmin],
    ] as const;

    it.each(viewers)('computes identity flags for %s', (_label, viewer) => {
        expect(isSignedIn(viewer)).toBe(viewer !== null);
        expect(isMine(viewer, author.id)).toBe(viewer?.id === author.id);
        expect(isBanned(viewer)).toBe(viewer?.status === 'banned');
        expect(isActive(viewer)).toBe(viewer?.status === 'active');
        expect(isAdmin(viewer)).toBe(viewer?.role === 'admin');
        expect(canModerate(viewer)).toBe(
            viewer?.role === 'admin' && viewer.status === 'active',
        );
    });

    it.each(viewers)('computes delete rights for %s', (_label, viewer) => {
        const expected =
            viewer !== null &&
            viewer.status === 'active' &&
            (viewer.id === author.id || viewer.role === 'admin');
        expect(canDelete(viewer, author.id)).toBe(expected);
    });

    it.each(viewers)(
        'computes visibility of a restricted annotation for %s',
        (_label, viewer) => {
            const hidden = { authorId: author.id, status: 'hidden' as const };
            const expected =
                viewer !== null &&
                (viewer.id === author.id ||
                    (viewer.role === 'admin' && viewer.status === 'active'));
            expect(canSeeAnnotation(viewer, hidden)).toBe(expected);
        },
    );

    it('keeps active content readable for everyone, including banned accounts', () => {
        for (const [, viewer] of viewers) {
            expect(
                canSeeAnnotation(viewer, {
                    authorId: author.id,
                    status: 'active',
                }),
            ).toBe(true);
            expect(
                canSeeComment(viewer, {
                    authorId: author.id,
                    status: 'active',
                }),
            ).toBe(true);
        }
    });

    it('labels orphans', () => {
        expect(isOrphaned('orphaned')).toBe(true);
        expect(isOrphaned('active')).toBe(false);
        expect(isRestrictedStatus('active')).toBe(false);
        expect(isRestrictedStatus('hidden')).toBe(true);
    });
});

describe('admin self-protection', () => {
    it('refuses to let an admin ban or demote themselves', () => {
        const self = {
            id: admin.id,
            role: 'admin' as const,
            status: 'active' as const,
        };

        expect(canChangeUser(admin, self, { status: 'banned' })).toBe(false);
        expect(canChangeUser(admin, self, { role: 'user' })).toBe(false);
        expect(
            canChangeUser(admin, self, { role: 'admin', status: 'active' }),
        ).toBe(true);
        expect(canChangeUser(admin, self, {})).toBe(true);
    });

    it('allows an admin to moderate somebody else', () => {
        expect(
            canChangeUser(
                admin,
                { id: stranger.id, role: 'user', status: 'active' },
                { status: 'banned' },
            ),
        ).toBe(true);
        expect(
            canChangeUser(
                admin,
                { id: stranger.id, role: 'user', status: 'active' },
                { role: 'admin' },
            ),
        ).toBe(true);
    });

    it('refuses moderation from non-admins and banned admins', () => {
        const target = {
            id: stranger.id,
            role: 'user' as const,
            status: 'active' as const,
        };
        expect(canChangeUser(anonymous, target, { status: 'banned' })).toBe(
            false,
        );
        expect(canChangeUser(author, target, { status: 'banned' })).toBe(false);
        expect(canChangeUser(bannedAdmin, target, { status: 'banned' })).toBe(
            false,
        );
    });
});

describe('ADMIN_GITHUB_LOGINS parsing', () => {
    it('matches case-insensitively and ignores whitespace', () => {
        expect(isAdminLogin('octocat', 'octocat')).toBe(true);
        expect(isAdminLogin('OctoCat', ' octocat , someone-else ')).toBe(true);
        expect(isAdminLogin('someone-else', 'OCTOCAT,someone-else')).toBe(true);
    });

    it('does not match unlisted logins, empty lists or partial names', () => {
        expect(isAdminLogin('octocat', undefined)).toBe(false);
        expect(isAdminLogin('octocat', '')).toBe(false);
        expect(isAdminLogin('octocat', ' , , ')).toBe(false);
        expect(isAdminLogin('octo', 'octocat')).toBe(false);
        expect(isAdminLogin('octocat2', 'octocat')).toBe(false);
    });
});
