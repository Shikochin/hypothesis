// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GitHubActivity } from '@/content/types';
import {
    ACTIVITY_TTL_MS,
    fetchActivity,
    readCachedActivity,
    writeCachedActivity,
} from '@/lib/github-activity';

const ACTIVITY: GitHubActivity = {
    login: 'Shikochin',
    total: 42,
    days: [
        { date: '2026-12-08', count: 3 },
        { date: '2026-12-09', count: 0 },
    ],
    repos: [{ date: '2026-12-01', name: 'hypothesis' }],
};

function jsonResponse(payload: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
    } as unknown as Response;
}

beforeEach(() => {
    localStorage.clear();
});

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

describe('activity cache', () => {
    it('returns a fresh payload until the hour is up', () => {
        writeCachedActivity(ACTIVITY, 1_000);
        expect(readCachedActivity(1_000)).toEqual({
            activity: ACTIVITY,
            stale: false,
        });
        expect(readCachedActivity(1_000 + ACTIVITY_TTL_MS)).toEqual({
            activity: ACTIVITY,
            stale: false,
        });
        // One millisecond past the window: still readable, but flagged for a sync.
        expect(readCachedActivity(1_000 + ACTIVITY_TTL_MS + 1)?.stale).toBe(
            true,
        );
    });

    it('ignores malformed entries instead of throwing', () => {
        localStorage.setItem('gh-activity:v1', '{not json');
        expect(readCachedActivity()).toBeNull();

        localStorage.setItem(
            'gh-activity:v1',
            JSON.stringify({ at: 1, activity: { login: 1 } }),
        );
        expect(readCachedActivity(1)).toBeNull();
    });

    it('fetches through the Worker route and validates the envelope', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({ data: ACTIVITY })),
        );
        await expect(fetchActivity()).resolves.toEqual(ACTIVITY);

        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({ data: { login: 'x' } })),
        );
        await expect(fetchActivity()).rejects.toThrow(/unexpected shape/);

        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({}, 503)),
        );
        await expect(fetchActivity()).rejects.toThrow(/503/);
    });
});
