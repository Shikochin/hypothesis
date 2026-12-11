import { describe, expect, it } from 'vitest';

import {
    checkRequestCsrf,
    clearCsrfCookie,
    CSRF_COOKIE,
    CSRF_HEADER,
    csrfCookie,
    ensureCsrfCookie,
    issueCsrfToken,
    readSessionSecret,
    verifyCsrf,
} from '@/server/auth/csrf';
import { hmacSha256Hex, timingSafeEqual } from '@/server/auth/crypto';

const SECRET = 'test-session-secret-0123456789abcdef';

function requestWith(
    token: string | null,
    headerValue: string | null,
): Request {
    const headers = new Headers();
    if (token !== null) headers.set('Cookie', `${CSRF_COOKIE}=${token}`);
    if (headerValue !== null) headers.set(CSRF_HEADER, headerValue);
    return new Request('http://localhost:3000/api/annotations', {
        method: 'POST',
        headers,
    });
}

describe('csrf tokens', () => {
    it('issues a signed 32-byte token', async () => {
        const issued = await issueCsrfToken(SECRET);
        expect(issued.token).toMatch(/^[0-9a-f]{64}$/);
        expect(issued.cookieValue).toBe(
            `${issued.token}.${await hmacSha256Hex(SECRET, `hb-csrf-v1:${issued.token}`)}`,
        );
    });

    it('accepts the full cookie value or the bare token in the header', async () => {
        const { token, cookieValue } = await issueCsrfToken(SECRET);

        expect(await verifyCsrf(SECRET, cookieValue, cookieValue)).toBe(true);
        expect(await verifyCsrf(SECRET, cookieValue, token)).toBe(true);
    });

    it('rejects a wrong header, a tampered cookie, a foreign secret and missing halves', async () => {
        const { token, cookieValue } = await issueCsrfToken(SECRET);
        const signature = cookieValue.slice(cookieValue.lastIndexOf('.') + 1);
        const tampered = `${token}.${signature.replace(/^./, signature[0] === 'a' ? 'b' : 'a')}`;

        expect(await verifyCsrf(SECRET, cookieValue, 'not-the-token')).toBe(
            false,
        );
        expect(await verifyCsrf(SECRET, tampered, token)).toBe(false);
        expect(
            await verifyCsrf('another-secret', cookieValue, cookieValue),
        ).toBe(false);
        expect(await verifyCsrf(SECRET, null, cookieValue)).toBe(false);
        expect(await verifyCsrf(SECRET, cookieValue, null)).toBe(false);
        expect(
            await verifyCsrf(SECRET, 'unsigned-token', 'unsigned-token'),
        ).toBe(false);
    });

    it('compares tokens in constant time', () => {
        expect(timingSafeEqual('abc', 'abc')).toBe(true);
        expect(timingSafeEqual('abc', 'abd')).toBe(false);
        expect(timingSafeEqual('abc', 'abcd')).toBe(false);
    });
});

describe('csrf request checks', () => {
    it('passes when the header matches the cookie', async () => {
        const { cookieValue } = await issueCsrfToken(SECRET);
        const request = requestWith(cookieValue, cookieValue);

        expect(
            await checkRequestCsrf(request, { SESSION_SECRET: SECRET }),
        ).toEqual({ ok: true });
    });

    it('fails with 403 semantics when the header or cookie is missing or mismatched', async () => {
        const { cookieValue } = await issueCsrfToken(SECRET);

        expect(
            await checkRequestCsrf(requestWith(cookieValue, null), {
                SESSION_SECRET: SECRET,
            }),
        ).toEqual({
            ok: false,
            reason: 'invalid',
        });
        expect(
            await checkRequestCsrf(requestWith(null, cookieValue), {
                SESSION_SECRET: SECRET,
            }),
        ).toEqual({
            ok: false,
            reason: 'invalid',
        });
        expect(
            await checkRequestCsrf(requestWith(cookieValue, 'forged-value'), {
                SESSION_SECRET: SECRET,
            }),
        ).toEqual({ ok: false, reason: 'invalid' });
    });

    it('reports not_configured when SESSION_SECRET is missing', async () => {
        expect(readSessionSecret({})).toBeNull();
        expect(readSessionSecret({ SESSION_SECRET: '   ' })).toBeNull();
        expect(await checkRequestCsrf(requestWith('a', 'a'), {})).toEqual({
            ok: false,
            reason: 'not_configured',
        });
    });
});

describe('csrf cookie lifecycle', () => {
    const request = new Request('https://blog.example.com/api/auth/session');

    it('issues a cookie that survives the next request', async () => {
        const first = await ensureCsrfCookie(request, {
            SESSION_SECRET: SECRET,
            SITE_URL: 'https://blog.example.com',
        });
        expect(first.token).toMatch(/^[0-9a-f]{64}$/);
        expect(first.setCookie).not.toBeNull();
        expect(first.setCookie).toContain(`${CSRF_COOKIE}=`);
        expect(first.setCookie).toContain('Path=/');
        expect(first.setCookie).toContain('SameSite=Lax');
        expect(first.setCookie).toContain('Secure');
        // Readable by JavaScript on purpose (double-submit pattern).
        expect(first.setCookie).not.toContain('HttpOnly');

        const cookieValue =
            first.setCookie?.slice(`${CSRF_COOKIE}=`.length).split(';')[0] ??
            '';
        const second = await ensureCsrfCookie(
            new Request('https://blog.example.com/api/auth/session', {
                headers: { Cookie: `${CSRF_COOKIE}=${cookieValue}` },
            }),
            { SESSION_SECRET: SECRET, SITE_URL: 'https://blog.example.com' },
        );

        expect(second.setCookie).toBeNull();
        expect(second.token).toBe(first.token);
    });

    it('clears the cookie with Max-Age=0', () => {
        const cleared = clearCsrfCookie(request, {
            SITE_URL: 'https://blog.example.com',
        });
        expect(cleared).toContain('Max-Age=0');
        expect(cleared).toContain('Expires=Thu, 01 Jan 1970');
        expect(cleared).toContain('Secure');
    });

    it('does not issue a cookie without a secret', async () => {
        const result = await ensureCsrfCookie(request, {});
        expect(result).toEqual({ token: '', setCookie: null });
    });

    it('builds a cookie without Secure over http', () => {
        const local = csrfCookie(
            new Request('http://localhost:3000/'),
            { SITE_URL: 'http://localhost:3000' },
            'x.y',
        );
        expect(local).not.toContain('Secure');
        expect(local).not.toContain('HttpOnly');
    });
});
