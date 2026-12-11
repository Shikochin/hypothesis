/**
 * Small HTTP helpers shared by every route handler.
 *
 * Route handlers receive a plain `Request` (not `NextRequest`) so that the same
 * functions can be exercised from the vitest suite without Next internals.
 */

import type { Bindings } from '@/server/database/d1';

/** Cryptographically random UUIDv4 (Web Crypto, available in Workers and Node 22+). */
export function newId(): string {
    return crypto.randomUUID();
}

/** Current time as an ISO-8601 UTC string — the only timestamp format stored in D1. */
export function nowIso(): string {
    return new Date().toISOString();
}

/** Unix seconds, for fixed-window rate limiting. */
export function nowSeconds(): number {
    return Math.floor(Date.now() / 1000);
}

/** Request origin without a trailing slash (`https://blog.example.com`). */
export function requestOrigin(request: Request): string {
    try {
        return new URL(request.url).origin;
    } catch {
        return 'http://localhost';
    }
}

/** Parse a `Cookie` header into a map. Duplicate names keep the first value. */
export function parseCookieHeader(header: string | null): Map<string, string> {
    const cookies = new Map<string, string>();
    if (header === null || header.trim() === '') return cookies;
    for (const part of header.split(';')) {
        const separator = part.indexOf('=');
        if (separator === -1) continue;
        const name = part.slice(0, separator).trim();
        if (name === '' || cookies.has(name)) continue;
        const raw = part.slice(separator + 1).trim();
        let value = raw;
        try {
            value = decodeURIComponent(raw);
        } catch {
            // Keep the raw value when it is not valid percent-encoding.
        }
        cookies.set(name, value);
    }
    return cookies;
}

export function readCookie(request: Request, name: string): string | null {
    return parseCookieHeader(request.headers.get('Cookie')).get(name) ?? null;
}

export type CookieOptions = {
    maxAge?: number;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: 'Lax' | 'Strict' | 'None';
    path?: string;
};

/** Serialise one `Set-Cookie` header value. Values must already be encoded. */
export function serializeCookie(
    name: string,
    value: string,
    options: CookieOptions = {},
): string {
    const parts = [`${name}=${value}`, `Path=${options.path ?? '/'}`];
    if (options.maxAge !== undefined) {
        parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
    }
    if (options.httpOnly) parts.push('HttpOnly');
    if (options.secure) parts.push('Secure');
    parts.push(`SameSite=${options.sameSite ?? 'Lax'}`);
    return parts.join('; ');
}

/** A cookie that deletes itself immediately. */
export function expiredCookie(
    name: string,
    options: CookieOptions = {},
): string {
    return `${serializeCookie(name, '', { ...options, maxAge: 0 })}; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

/**
 * `Secure` is only meaningful (and only correct) over HTTPS.
 * `SITE_URL` is the authoritative public origin, so it wins over the request
 * URL that a proxy may have rewritten.
 */
export function isSecureSite(
    request: Request,
    env: Pick<Bindings, 'SITE_URL'>,
): boolean {
    if (env.SITE_URL !== undefined && env.SITE_URL !== '') {
        return env.SITE_URL.startsWith('https://');
    }
    return requestOrigin(request).startsWith('https://');
}

/** Append `Set-Cookie` headers to an existing response. */
export function withCookies(response: Response, cookies: string[]): Response {
    for (const cookie of cookies) {
        response.headers.append('Set-Cookie', cookie);
    }
    return response;
}

/**
 * 302 redirect that is never cached. Cookies can be attached afterwards with
 * `withCookies`.
 */
export function redirectTo(location: string, status = 302): Response {
    return new Response(null, {
        status,
        headers: {
            Location: location,
            'Cache-Control': 'no-store',
        },
    });
}

/**
 * Only allow same-site absolute paths as `returnTo` targets, so the OAuth
 * callback cannot be turned into an open redirect.
 */
export function safeReturnTo(value: string | null | undefined): string {
    if (value === null || value === undefined) return '/';
    if (!value.startsWith('/')) return '/';
    if (value.startsWith('//')) return '/';
    if (value.includes('\\')) return '/';
    if (value.includes('\n') || value.includes('\r')) return '/';
    return value;
}

/** Best-effort client IP from Cloudflare headers (never stored in clear). */
export function clientIp(request: Request): string | null {
    return (
        request.headers.get('CF-Connecting-IP') ??
        request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
        null
    );
}

export function userAgent(request: Request): string | null {
    const value = request.headers.get('User-Agent');
    return value === null ? null : value.slice(0, 300);
}
