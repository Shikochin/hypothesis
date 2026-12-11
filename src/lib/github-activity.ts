/**
 * Contribution calendar, read in the browser.
 *
 * `/api/github/activity` is cached for an hour at the edge; the browser keeps
 * the payload in `localStorage` for the same hour so a reload (or a second tab)
 * does not ask again. After the window the next visit syncs in the background
 * while the stale copy stays on screen.
 */

import type { GitHubActivity } from '@/content/types';

export const ACTIVITY_TTL_MS = 60 * 60 * 1000;

const CACHE_KEY = 'gh-activity:v1';

type CacheEntry = { at: number; activity: GitHubActivity };

function storage(): Storage | null {
    try {
        return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
        // Storage can be disabled (private mode, blocked cookies); it is only a cache.
        return null;
    }
}

function isActivity(value: unknown): value is GitHubActivity {
    if (typeof value !== 'object' || value === null) return false;
    const record = value as Record<string, unknown>;
    return (
        typeof record.login === 'string' &&
        typeof record.total === 'number' &&
        Array.isArray(record.days) &&
        record.days.every(
            (day) =>
                typeof day === 'object' &&
                day !== null &&
                typeof (day as Record<string, unknown>).date === 'string' &&
                typeof (day as Record<string, unknown>).count === 'number',
        ) &&
        Array.isArray(record.repos)
    );
}

/** The cached payload, flagged stale once the hour is up. */
export function readCachedActivity(
    now = Date.now(),
): { activity: GitHubActivity; stale: boolean } | null {
    const store = storage();
    if (store === null) return null;
    try {
        const raw = store.getItem(CACHE_KEY);
        if (raw === null) return null;
        const entry: unknown = JSON.parse(raw);
        if (typeof entry !== 'object' || entry === null) return null;
        const { at, activity } = entry as Record<string, unknown>;
        if (typeof at !== 'number' || !isActivity(activity)) return null;
        return { activity, stale: now - at > ACTIVITY_TTL_MS };
    } catch {
        return null;
    }
}

export function writeCachedActivity(
    activity: GitHubActivity,
    now = Date.now(),
): void {
    const store = storage();
    if (store === null) return;
    try {
        const entry: CacheEntry = { at: now, activity };
        store.setItem(CACHE_KEY, JSON.stringify(entry));
    } catch {
        // A full or unavailable store only costs the next view a request.
    }
}

/** Ask the Worker; throws when the endpoint is unavailable or unconfigured. */
export async function fetchActivity(
    signal?: AbortSignal,
): Promise<GitHubActivity> {
    const response = await fetch('/api/github/activity', {
        headers: { Accept: 'application/json' },
        signal,
    });
    if (!response.ok)
        throw new Error(`GitHub activity responded ${response.status}`);
    const payload: unknown = await response.json();
    const data =
        typeof payload === 'object' && payload !== null && 'data' in payload
            ? (payload as { data: unknown }).data
            : payload;
    if (!isActivity(data))
        throw new Error('GitHub activity returned an unexpected shape');
    return data;
}
