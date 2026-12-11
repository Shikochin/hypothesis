/**
 * `sessions` repository.
 *
 * Only the SHA-256 hash of the session token is ever persisted; the raw token
 * lives in the `hb_session` cookie and in the browser only.
 */

import type { D1Database } from '@/server/database/d1';
import type { UserRow } from '@/server/database/mappers';
import { toChangedCount } from '@/server/database/sql';

export type NewSession = {
    id: string;
    userId: string;
    tokenHash: string;
    userAgent: string | null;
    ipHash: string | null;
    createdAt: string;
    expiresAt: string;
};

export async function createSession(
    db: D1Database,
    session: NewSession,
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_hash, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
            session.id,
            session.userId,
            session.tokenHash,
            session.userAgent,
            session.ipHash,
            session.createdAt,
            session.expiresAt,
        )
        .run();
}

/**
 * Resolve the signed-in user for a token hash.
 *
 * ISO-8601 strings compare lexicographically in SQLite, so `expires_at > ?`
 * with an ISO timestamp is a correct expiry check.
 */
export async function findUserBySessionToken(
    db: D1Database,
    tokenHash: string,
    now: string,
): Promise<UserRow | null> {
    return db
        .prepare(
            `SELECT
         u.id, u.provider, u.provider_user_id, u.username, u.display_name, u.avatar_url,
         u.role, u.status, u.banned_reason, u.created_at, u.updated_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`,
        )
        .bind(tokenHash, now)
        .first<UserRow>();
}

export async function deleteSessionByTokenHash(
    db: D1Database,
    tokenHash: string,
): Promise<number> {
    const result = await db
        .prepare(`DELETE FROM sessions WHERE token_hash = ?`)
        .bind(tokenHash)
        .run();
    return toChangedCount(result.meta);
}

export async function deleteSessionsForUser(
    db: D1Database,
    userId: string,
): Promise<number> {
    const result = await db
        .prepare(`DELETE FROM sessions WHERE user_id = ?`)
        .bind(userId)
        .run();
    return toChangedCount(result.meta);
}

/** Housekeeping: drop expired session rows (called opportunistically on login). */
export async function deleteExpiredSessions(
    db: D1Database,
    now: string,
): Promise<number> {
    const result = await db
        .prepare(`DELETE FROM sessions WHERE expires_at <= ?`)
        .bind(now)
        .run();
    return toChangedCount(result.meta);
}

export async function countSessionsForUser(
    db: D1Database,
    userId: string,
): Promise<number> {
    const row = await db
        .prepare(`SELECT COUNT(*) AS total FROM sessions WHERE user_id = ?`)
        .bind(userId)
        .first<{ total: number | null }>();
    return row?.total ?? 0;
}
