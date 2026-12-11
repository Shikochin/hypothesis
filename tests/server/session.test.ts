import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    destroySession,
    generateSessionToken,
    getSessionUser,
    getSessionUserRow,
    hashIp,
    hashSessionToken,
    issueSession,
    readSessionToken,
    sessionCookie,
    SESSION_MAX_AGE_SECONDS,
} from '@/server/auth/session';

import {
    createTestDatabase,
    type SqliteTestDatabase,
} from '../helpers/d1-sqlite';
import { seedUser } from '../helpers/fixtures';

let test: SqliteTestDatabase;

beforeEach(() => {
    test = createTestDatabase();
});

afterEach(() => {
    test.close();
});

function requestWithCookie(token: string): Request {
    return new Request('http://localhost:3000/api/auth/session', {
        headers: { Cookie: `other=1; hb_session=${token}` },
    });
}

describe('session tokens', () => {
    it('stores only the sha256 hash of the session token', async () => {
        const user = await seedUser(test.db, { username: 'octocat' });

        const issued = await issueSession(test.db, {
            userId: user.id,
            userAgent: 'vitest',
            ipHash: await hashIp('203.0.113.7', 'test-secret'),
            secret: 'test-secret',
            now: new Date('2026-01-01T00:00:00.000Z'),
        });

        const row = test.get(
            'SELECT * FROM sessions WHERE id = ?',
            issued.sessionId,
        );
        expect(row).toBeDefined();
        expect(row?.token_hash).toBe(await hashSessionToken(issued.token));
        expect(row?.token_hash).toMatch(/^[0-9a-f]{64}$/);
        expect(row?.token_hash).not.toBe(issued.token);
        expect(row?.user_agent).toBe('vitest');
        expect(row?.ip_hash).toMatch(/^[0-9a-f]{64}$/);
        expect(row?.expires_at).toBe(
            new Date(
                Date.parse('2026-01-01T00:00:00.000Z') +
                    SESSION_MAX_AGE_SECONDS * 1000,
            ).toISOString(),
        );

        // The raw token never appears in any stored column.
        const serialized = JSON.stringify(row);
        expect(serialized).not.toContain(issued.token);
    });

    it('generates unique 64-character hex tokens', () => {
        const first = generateSessionToken();
        const second = generateSessionToken();
        expect(first).toMatch(/^[0-9a-f]{64}$/);
        expect(second).not.toBe(first);
    });

    it('hashes client IPs so the database never holds a clear address', async () => {
        const hash = await hashIp('198.51.100.9', 'secret');
        expect(hash).toMatch(/^[0-9a-f]{64}$/);
        expect(hash).not.toContain('198.51.100.9');
        expect(await hashIp('   ', 'secret')).toBeNull();
        expect(await hashIp(null, 'secret')).toBeNull();
    });
});

describe('session lookup', () => {
    it('resolves the signed-in user from the hb_session cookie', async () => {
        const user = await seedUser(test.db, {
            username: 'ada',
            displayName: 'Ada Lovelace',
            role: 'admin',
        });
        const issued = await issueSession(test.db, {
            userId: user.id,
            userAgent: null,
            ipHash: null,
            secret: 'test-secret',
        });

        const request = requestWithCookie(issued.token);
        expect(readSessionToken(request)).toBe(issued.token);

        const viewer = await getSessionUser(test.db, request);
        expect(viewer).not.toBeNull();
        expect(viewer?.id).toBe(user.id);
        expect(viewer?.username).toBe('ada');
        expect(viewer?.displayName).toBe('Ada Lovelace');
        expect(viewer?.role).toBe('admin');
        expect(viewer?.status).toBe('active');
        // The DTO never carries the token hash.
        expect(JSON.stringify(viewer)).not.toContain(issued.token);

        const row = await getSessionUserRow(test.db, request);
        expect(row?.id).toBe(user.id);
        expect(row?.status).toBe('active');
    });

    it('rejects missing, unknown and expired sessions', async () => {
        const user = await seedUser(test.db);
        const issued = await issueSession(test.db, {
            userId: user.id,
            userAgent: null,
            ipHash: null,
            secret: 'test-secret',
        });

        expect(
            await getSessionUser(test.db, new Request('http://localhost/api')),
        ).toBeNull();
        expect(
            await getSessionUser(test.db, requestWithCookie('deadbeef')),
        ).toBeNull();

        test.exec(
            `UPDATE sessions SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = '${issued.sessionId}'`,
        );
        expect(
            await getSessionUser(test.db, requestWithCookie(issued.token)),
        ).toBeNull();
    });

    it('destroySession deletes the row and signs the viewer out', async () => {
        const user = await seedUser(test.db);
        const issued = await issueSession(test.db, {
            userId: user.id,
            userAgent: null,
            ipHash: null,
            secret: 'test-secret',
        });
        const request = requestWithCookie(issued.token);

        expect(await destroySession(test.db, request)).toBe(true);
        expect(test.all('SELECT id FROM sessions')).toHaveLength(0);
        expect(await getSessionUser(test.db, request)).toBeNull();
        expect(await destroySession(test.db, request)).toBe(false);
    });
});

describe('session cookie', () => {
    const request = new Request('https://blog.example.com/api/auth/session');

    it('is HttpOnly, SameSite=Lax, Secure in production and lasts 30 days', () => {
        const cookie = sessionCookie(
            request,
            { SITE_URL: 'https://blog.example.com' },
            'token-value',
        );
        expect(cookie).toContain('hb_session=token-value');
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('SameSite=Lax');
        expect(cookie).toContain('Secure');
        expect(cookie).toContain(`Max-Age=${SESSION_MAX_AGE_SECONDS}`);
        expect(cookie).toContain('Path=/');
    });

    it('omits Secure for a plain http development origin', () => {
        const local = new Request('http://localhost:3000/api/auth/session');
        const cookie = sessionCookie(
            local,
            { SITE_URL: 'http://localhost:3000' },
            'token-value',
        );
        expect(cookie).not.toContain('Secure');
    });
});
