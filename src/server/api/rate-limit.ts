/**
 * Fixed-window rate limiting backed by D1.
 *
 * One window per (user, action) key. Exceeding the limit returns
 * `{ ok: false, retryAfter }` where `retryAfter` is the number of seconds until
 * the current window rolls over (used for the `Retry-After` header).
 */

import type { D1Database } from '@/server/database/d1';
import { consumeRateLimit } from '@/server/database/repositories/rate-limits';

export type RateLimitRule = {
    /** Requests allowed inside one window. */
    limit: number;
    /** Window length in seconds (fixed, not sliding). */
    windowSeconds: number;
};

export type RateLimitResult =
    { ok: true; remaining: number } | { ok: false; retryAfter: number };

/** Per-user, per-action limits from the spec. */
export const RATE_LIMIT_RULES = {
    annotationCreate: { limit: 10, windowSeconds: 3600 },
    commentCreate: { limit: 30, windowSeconds: 3600 },
    postCommentCreate: { limit: 30, windowSeconds: 3600 },
    mediaUpload: { limit: 20, windowSeconds: 3600 },
    likeCreate: { limit: 120, windowSeconds: 3600 },
    reportCreate: { limit: 10, windowSeconds: 3600 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitAction = keyof typeof RATE_LIMIT_RULES;

/** Stable key: `action:user:<id>` so different actions never share a counter. */
export function rateLimitKey(action: RateLimitAction, userId: string): string {
    return `${action}:user:${userId}`;
}

/**
 * Consume one unit from `key`'s current window.
 *
 * `now` is injectable so tests can move between windows without sleeping.
 */
export async function limit(
    db: D1Database,
    key: string,
    rule: RateLimitRule,
    now: number = Math.floor(Date.now() / 1000),
): Promise<RateLimitResult> {
    const windowStart =
        Math.floor(now / rule.windowSeconds) * rule.windowSeconds;
    const state = await consumeRateLimit(db, key, windowStart);

    if (state.count > rule.limit) {
        const retryAfter = Math.max(
            1,
            state.windowStart + rule.windowSeconds - now,
        );
        return { ok: false, retryAfter };
    }
    return { ok: true, remaining: Math.max(0, rule.limit - state.count) };
}

/** Convenience wrapper that also builds the standard key. */
export async function limitForUser(
    db: D1Database,
    action: RateLimitAction,
    userId: string,
    now: number = Math.floor(Date.now() / 1000),
): Promise<RateLimitResult> {
    return limit(
        db,
        rateLimitKey(action, userId),
        RATE_LIMIT_RULES[action],
        now,
    );
}
