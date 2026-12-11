/**
 * Session issuance and lookup.
 *
 * The browser holds a 32-byte random token in the `hb_session` cookie; D1 only
 * ever stores `sha256(token)`. A leaked database therefore does not leak usable
 * sessions, and a leaked token cannot be reversed to another token.
 *
 * Sliding expiry is intentionally not implemented: a session lives 30 days from
 * creation and the user signs in again afterwards.
 */

import type { SessionUser } from '@/features/annotations/types';

import type { Bindings, D1Database } from '@/server/database/d1';
import type { UserRow } from '@/server/database/mappers';
import { toSessionUser } from '@/server/database/mappers';
import {
    createSession,
    deleteSessionByTokenHash,
    findUserBySessionToken,
} from '@/server/database/repositories/sessions';

import { hmacSha256Hex, randomHex, sha256Hex } from '@/server/auth/crypto';
import {
    clientIp,
    isSecureSite,
    newId,
    readCookie,
    serializeCookie,
    expiredCookie,
    userAgent as readUserAgent,
} from '@/server/api/http';

export const SESSION_COOKIE = 'hb_session';
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const SESSION_TOKEN_BYTES = 32;

/** 32 random bytes, hex encoded (64 characters). */
export function generateSessionToken(): string {
    return randomHex(SESSION_TOKEN_BYTES);
}

/** SHA-256 of the raw token; this is the only form written to D1. */
export function hashSessionToken(token: string): Promise<string> {
    return sha256Hex(`hb-session-v1:${token}`);
}

/**
 * Hash the client IP before storing it.
 *
 * The IP is only ever used for abuse investigation, so it is pseudonymised with
 * `SESSION_SECRET` as the HMAC key. A missing secret still produces a stable
 * hash (deployment misconfiguration must not block sign-in).
 */
export function hashIp(
    ip: string | null,
    secret: string | undefined,
): Promise<string | null> {
    if (ip === null || ip.trim() === '') return Promise.resolve(null);
    return hmacSha256Hex(secret ?? 'hb-ip-v1', `ip:${ip}`);
}

export type IssuedSession = {
    sessionId: string;
    token: string;
    expiresAt: string;
};

/** Create a session row and return the raw token for the cookie. */
export async function issueSession(
    db: D1Database,
    input: {
        userId: string;
        userAgent: string | null;
        ipHash: string | null;
        secret?: string;
        now?: Date;
    },
): Promise<IssuedSession> {
    const now = input.now ?? new Date();
    const token = generateSessionToken();
    const tokenHash = await hashSessionToken(token);
    const expiresAt = new Date(
        now.getTime() + SESSION_MAX_AGE_SECONDS * 1000,
    ).toISOString();
    const sessionId = newId();

    await createSession(db, {
        id: sessionId,
        userId: input.userId,
        tokenHash,
        userAgent: input.userAgent,
        ipHash: input.ipHash,
        createdAt: now.toISOString(),
        expiresAt,
    });

    return { sessionId, token, expiresAt };
}

export function sessionCookie(
    request: Request,
    env: Pick<Bindings, 'SITE_URL'>,
    token: string,
): string {
    return serializeCookie(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureSite(request, env),
        maxAge: SESSION_MAX_AGE_SECONDS,
        path: '/',
    });
}

export function clearSessionCookie(
    request: Request,
    env: Pick<Bindings, 'SITE_URL'>,
): string {
    return expiredCookie(SESSION_COOKIE, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureSite(request, env),
        path: '/',
    });
}

/** Raw session token from the request cookies, or `null`. */
export function readSessionToken(request: Request): string | null {
    return readCookie(request, SESSION_COOKIE);
}

/**
 * Resolve the signed-in user for this request.
 *
 * Returns `null` for anonymous requests and for expired/revoked sessions; the
 * caller never has to handle a thrown auth error.
 */
export async function getSessionUser(
    db: D1Database,
    request: Request,
    now: string = new Date().toISOString(),
): Promise<SessionUser | null> {
    const token = readSessionToken(request);
    if (token === null || token === '') return null;

    const tokenHash = await hashSessionToken(token);
    const row: UserRow | null = await findUserBySessionToken(
        db,
        tokenHash,
        now,
    );
    if (row === null) return null;
    return toSessionUser(row);
}

/** Same as `getSessionUser` but returns the raw row (needed by admin checks). */
export async function getSessionUserRow(
    db: D1Database,
    request: Request,
    now: string = new Date().toISOString(),
): Promise<UserRow | null> {
    const token = readSessionToken(request);
    if (token === null || token === '') return null;
    return findUserBySessionToken(db, await hashSessionToken(token), now);
}

/** Delete the current session row. Returns true when a row was removed. */
export async function destroySession(
    db: D1Database,
    request: Request,
): Promise<boolean> {
    const token = readSessionToken(request);
    if (token === null || token === '') return false;
    const removed = await deleteSessionByTokenHash(
        db,
        await hashSessionToken(token),
    );
    return removed > 0;
}

/** Session metadata captured at login time. */
export function sessionMetadata(request: Request): {
    userAgent: string | null;
    ip: string | null;
} {
    return {
        userAgent: readUserAgent(request),
        ip: clientIp(request),
    };
}
