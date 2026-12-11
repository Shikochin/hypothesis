import { describe, expect, it } from 'vitest';

import {
    loginFromProfileUrl,
    parseActivityResponse,
} from '@/server/github/activity';

const PAYLOAD = {
    data: {
        user: {
            contributionsCollection: {
                contributionCalendar: {
                    totalContributions: 7,
                    weeks: [
                        {
                            contributionDays: [
                                { date: '2026-12-08', contributionCount: 2 },
                                { date: '2026-12-09', contributionCount: 5 },
                            ],
                        },
                    ],
                },
            },
            repositories: {
                nodes: [
                    { name: 'hypothesis', createdAt: '2026-12-08T10:00:00Z' },
                    { name: 'old', createdAt: '2020-01-01T10:00:00Z' },
                ],
            },
        },
    },
};

describe('GitHub activity', () => {
    it('reads the login from a profile URL', () => {
        expect(loginFromProfileUrl('https://github.com/Shikochin')).toBe(
            'Shikochin',
        );
        expect(loginFromProfileUrl('https://github.com/Shikochin/')).toBe(
            'Shikochin',
        );
        expect(loginFromProfileUrl('https://gitlab.com/Shikochin')).toBeNull();
        expect(loginFromProfileUrl(undefined)).toBeNull();
    });

    it('maps the GraphQL calendar and keeps only in-window repositories', () => {
        const activity = parseActivityResponse(PAYLOAD, 'Shikochin');
        expect(activity.login).toBe('Shikochin');
        expect(activity.total).toBe(7);
        expect(activity.days).toEqual([
            { date: '2026-12-08', count: 2 },
            { date: '2026-12-09', count: 5 },
        ]);
        // `old` was created before the calendar window.
        expect(activity.repos).toEqual([
            { date: '2026-12-08', name: 'hypothesis' },
        ]);
    });

    it('throws when the calendar is missing', () => {
        expect(() =>
            parseActivityResponse({ data: { user: null } }, 'nobody'),
        ).toThrow(/no contribution calendar/);
    });
});
