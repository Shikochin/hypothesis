/**
 * Double-submit CSRF protection.
 *
 * The `hb_csrf` cookie is intentionally readable by JavaScript (`HttpOnly` is
 * off): the client copies it into the `X-CSRF-Token` header and the server checks
 * both halves agree. The cookie value is HMAC-signed with `SESSION_SECRET`, so a
 * forged cookie is rejected even though the client can read it — that closes the
 * classic cookie-injection weakness of the double-submit pattern.
 *
 * Format: `<32 random bytes as hex>.<hmac-sha256 hex>`.
 */

import type { Bindings } from '@/server/database/d1';

import {
    hmacSha256Hex,
    randomHex,
    timingSafeEqual,
} from '@/server/auth/crypto';
import {
    isSecureSite,
    readCookie,
    serializeCookie,
    expiredCookie,
} from '@/server/api/http';

export const CSRF_COOKIE = 'hb_csrf';
export const CSRF_HEADER = 'X-CSRF-Token';
/** Matches the session lifetime so the token survives a long-lived tab. */
export const CSRF_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const TOKEN_CONTEXT = 'hb-csrf-v1:';

function sign(secret: string, token: string): Promise<string> {
    return hmacSha256Hex(secret, `${TOKEN_CONTEXT}${token}`);
}

/** Create a fresh CSRF token and the signed cookie value that carries it. */
export async function issueCsrfToken(
    secret: string,
): Promise<{ token: string; cookieValue: string }> {
    const token = randomHex(32);
    const signature = await sign(secret, token);
    return { token, cookieValue: `${token}.${signature}` };
}

/**
 * Validate the header against the signed cookie.
 *
 * The header may carry either the full cookie value (what the client gets from
 * `document.cookie`) or just the token part; both are bound to the signature.
 */
export async function verifyCsrf(
    secret: string,
    cookieValue: string | null,
    headerValue: string | null,
): Promise<boolean> {
    if (cookieValue === null || headerValue === null) return false;
    const separator = cookieValue.lastIndexOf('.');
    if (separator <= 0) return false;

    const token = cookieValue.slice(0, separator);
    const signature = cookieValue.slice(separator + 1);
    if (token === '' || signature === '') return false;

    const expected = await sign(secret, token);
    if (!timingSafeEqual(signature, expected)) return false;

    return (
        timingSafeEqual(headerValue, cookieValue) ||
        timingSafeEqual(headerValue, token)
    );
}

export function csrfCookie(
    request: Request,
    env: Pick<Bindings, 'SITE_URL'>,
    cookieValue: string,
): string {
    return serializeCookie(CSRF_COOKIE, cookieValue, {
        httpOnly: false,
        sameSite: 'Lax',
        secure: isSecureSite(request, env),
        maxAge: CSRF_MAX_AGE_SECONDS,
        path: '/',
    });
}

export function clearCsrfCookie(
    request: Request,
    env: Pick<Bindings, 'SITE_URL'>,
): string {
    return expiredCookie(CSRF_COOKIE, {
        httpOnly: false,
        sameSite: 'Lax',
        secure: isSecureSite(request, env),
        path: '/',
    });
}

/**
 * Read the session secret from the environment.
 * A missing secret is a deployment error, never a pass-through.
 */
export function readSessionSecret(
    env: Pick<Bindings, 'SESSION_SECRET'>,
): string | null {
    const secret = env.SESSION_SECRET;
    if (secret === undefined || secret.trim() === '') return null;
    return secret;
}

export type CsrfCheck =
    { ok: true } | { ok: false; reason: 'not_configured' | 'invalid' };

/**
 * Verify the `X-CSRF-Token` header of a mutating request against the cookie.
 * Callers map `not_configured` to 503 and `invalid` to 403 `validation_error`.
 */
export async function checkRequestCsrf(
    request: Request,
    env: Pick<Bindings, 'SESSION_SECRET'>,
): Promise<CsrfCheck> {
    const secret = readSessionSecret(env);
    if (secret === null) return { ok: false, reason: 'not_configured' };
    const cookieValue = readCookie(request, CSRF_COOKIE);
    const headerValue = request.headers.get(CSRF_HEADER);
    if (await verifyCsrf(secret, cookieValue, headerValue)) return { ok: true };
    return { ok: false, reason: 'invalid' };
}

/** Ensure the request has a valid CSRF cookie, issuing one when absent. */
export async function ensureCsrfCookie(
    request: Request,
    env: Pick<Bindings, 'SESSION_SECRET' | 'SITE_URL'>,
): Promise<{ token: string; setCookie: string | null }> {
    const secret = readSessionSecret(env);
    if (secret === null) {
        // Without a secret we cannot sign; the session endpoint still answers 200
        // with an empty token so the UI can show a "not configured" state.
        return { token: '', setCookie: null };
    }

    const existing = readCookie(request, CSRF_COOKIE);
    if (existing !== null) {
        const separator = existing.lastIndexOf('.');
        if (separator > 0) {
            const token = existing.slice(0, separator);
            const valid = await verifyCsrf(secret, existing, token);
            if (valid) return { token, setCookie: null };
        }
    }

    const issued = await issueCsrfToken(secret);
    return {
        token: issued.token,
        setCookie: csrfCookie(request, env, issued.cookieValue),
    };
}
