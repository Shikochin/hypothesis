import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    createTestDatabase,
    type SqliteTestDatabase,
} from '../helpers/d1-sqlite';

let test: SqliteTestDatabase;

vi.mock('@/server/database/client', () => ({
    getEnv: async () => ({
        DB: test.db,
        SITE_URL: 'http://localhost:3000',
        GITHUB_CLIENT_ID: 'test-client-id',
        GITHUB_CLIENT_SECRET: 'test-client-secret',
        SESSION_SECRET: 'test-session-secret',
    }),
}));

import { GET } from '@/app/api/auth/github/route';
import { isLocalDevelopmentRequest } from '@/server/auth/development';
import { getSessionUser } from '@/server/auth/session';

import { seedUser } from '../helpers/fixtures';

beforeEach(() => {
    test = createTestDatabase();
    vi.stubEnv('NODE_ENV', 'development');
});

afterEach(() => {
    test.close();
    vi.unstubAllEnvs();
});

describe('local development authentication', () => {
    it('only accepts loopback URLs in development', () => {
        expect(
            isLocalDevelopmentRequest(
                new Request('http://localhost:3000/admin'),
                'development',
            ),
        ).toBe(true);
        expect(
            isLocalDevelopmentRequest(
                new Request('http://127.0.0.1:3000/admin'),
                'development',
            ),
        ).toBe(true);
        expect(
            isLocalDevelopmentRequest(
                new Request('http://[::1]:3000/admin'),
                'development',
            ),
        ).toBe(true);

        expect(
            isLocalDevelopmentRequest(
                new Request('http://192.168.1.10:3000/admin'),
                'development',
            ),
        ).toBe(false);
        expect(
            isLocalDevelopmentRequest(
                new Request('http://localhost:3000/admin'),
                'production',
            ),
        ).toBe(false);
        expect(
            isLocalDevelopmentRequest(
                new Request('file://localhost/admin'),
                'development',
            ),
        ).toBe(false);
        expect(
            isLocalDevelopmentRequest(
                new Request('http://example.com/admin'),
                'development',
            ),
        ).toBe(false);
    });

    it('provisions the development admin on the first loopback sign-in', async () => {
        const response = await GET(
            new Request(
                'http://localhost:3000/api/auth/github?returnTo=/admin',
            ),
        );

        expect(response.status).toBe(302);
        expect(response.headers.get('Location')).toBe('/admin');
        const cookie = response.headers.get('Set-Cookie');
        expect(cookie).toContain('HttpOnly');
        expect(cookie).not.toContain('Secure');

        const viewer = await getSessionUser(
            test.db,
            new Request('http://localhost:3000/admin', {
                headers: { Cookie: cookie ?? '' },
            }),
        );
        expect(viewer?.username).toBe('hypothesis-admin');
        expect(viewer?.role).toBe('admin');

        const row = test.get(
            'SELECT provider, role, status FROM users WHERE username = ?',
            'hypothesis-admin',
        );
        expect(row?.provider).toBe('development');
        expect(row?.role).toBe('admin');
        expect(row?.status).toBe('active');
        expect(test.all('SELECT token_hash FROM sessions')).toHaveLength(1);
    });

    it('reuses an existing active admin instead of creating another account', async () => {
        const user = await seedUser(test.db, {
            username: 'hypothesis-admin',
            role: 'admin',
        });
        const response = await GET(
            new Request('http://localhost:3000/api/auth/github'),
        );

        expect(response.status).toBe(302);
        expect(test.get('SELECT user_id FROM sessions')?.user_id).toBe(user.id);
        expect(test.all('SELECT id FROM users')).toHaveLength(1);
    });

    it('does not let development login override a stored role or account status', async () => {
        await seedUser(test.db, { username: 'hypothesis-admin', role: 'user' });
        const response = await GET(
            new Request('http://localhost:3000/api/auth/github'),
        );

        expect(response.status).toBe(503);
        expect(test.all('SELECT id FROM sessions')).toHaveLength(0);
        expect(
            test.get(
                'SELECT role FROM users WHERE username = ?',
                'hypothesis-admin',
            )?.role,
        ).toBe('user');
    });

    it('refuses a conflicting development row that is not an active admin', async () => {
        await seedUser(test.db, {
            id: 'dev-admin',
            username: 'someone-else',
            role: 'user',
        });
        const response = await GET(
            new Request('http://localhost:3000/api/auth/github'),
        );

        expect(response.status).toBe(503);
        expect(test.all('SELECT id FROM sessions')).toHaveLength(0);
    });

    it('keeps production on GitHub OAuth even for a loopback URL', async () => {
        vi.stubEnv('NODE_ENV', 'production');
        const response = await GET(
            new Request('http://localhost:3000/api/auth/github'),
        );

        expect(response.status).toBe(302);
        expect(response.headers.get('Location')).toMatch(
            /^https:\/\/github\.com\/login\/oauth\/authorize\?/,
        );
        expect(test.all('SELECT id FROM sessions')).toHaveLength(0);
    });

    it('keeps a remote development URL on GitHub OAuth', async () => {
        const response = await GET(
            new Request('http://192.168.1.10:3000/api/auth/github'),
        );

        expect(response.status).toBe(302);
        expect(response.headers.get('Location')).toMatch(
            /^https:\/\/github\.com\/login\/oauth\/authorize\?/,
        );
        expect(test.all('SELECT id FROM sessions')).toHaveLength(0);
    });
});
