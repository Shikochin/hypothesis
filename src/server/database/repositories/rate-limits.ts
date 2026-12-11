/**
 * `rate_limits` repository — one fixed window per key.
 *
 * A single UPSERT both opens a new window and increments the current one, so
 * concurrent requests cannot lose an increment:
 *
 *   - same window  -> count + 1
 *   - new window   -> count = 1, window_start = now
 *
 * The row is returned with `RETURNING`, which D1 (SQLite ≥ 3.35) and
 * `node:sqlite` both support. `.first()` is used on purpose: D1 discards result
 * rows for statements executed with `.run()`.
 */

import type { D1Database } from '@/server/database/d1';
import { toChangedCount, toCount } from '@/server/database/sql';

export type RateLimitWindow = {
    windowStart: number;
    count: number;
};

/**
 * Consume one unit of the window that starts at `windowStart`.
 * Returns the window state *after* the increment.
 */
export async function consumeRateLimit(
    db: D1Database,
    key: string,
    windowStart: number,
): Promise<RateLimitWindow> {
    const row = await db
        .prepare(
            `INSERT INTO rate_limits (key, window_start, count)
       VALUES (?, ?, 1)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE
           WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1
           ELSE 1
         END,
         window_start = excluded.window_start
       RETURNING count, window_start`,
        )
        .bind(key, windowStart)
        .first<{
            count: number | string | null;
            window_start: number | string | null;
        }>();

    return {
        windowStart: toCount(row?.window_start ?? windowStart),
        count: toCount(row?.count ?? 0),
    };
}

/** Peek at the current window without incrementing (useful for tests/UI). */
export async function readRateLimit(
    db: D1Database,
    key: string,
): Promise<RateLimitWindow | null> {
    const row = await db
        .prepare(
            `SELECT window_start, count FROM rate_limits WHERE key = ? LIMIT 1`,
        )
        .bind(key)
        .first<{
            window_start: number | string | null;
            count: number | string | null;
        }>();
    if (row === null) return null;
    return {
        windowStart: toCount(row.window_start ?? 0),
        count: toCount(row.count ?? 0),
    };
}

export async function clearRateLimit(
    db: D1Database,
    key: string,
): Promise<number> {
    const result = await db
        .prepare(`DELETE FROM rate_limits WHERE key = ?`)
        .bind(key)
        .run();
    return toChangedCount(result.meta);
}

/** Housekeeping: drop windows that ended before `beforeUnixSeconds`. */
export async function pruneRateLimits(
    db: D1Database,
    beforeUnixSeconds: number,
): Promise<number> {
    const result = await db
        .prepare(`DELETE FROM rate_limits WHERE window_start < ?`)
        .bind(beforeUnixSeconds)
        .run();
    return toChangedCount(result.meta);
}
