import { describe, expect, it } from 'vitest';

import {
    buildAuthorizationUrl,
    createOAuthState,
    isGithubConfigured,
    normalizeGithubProfile,
    oauthStateCookie,
    OAUTH_STATE_TTL_SECONDS,
    readGithubConfig,
    verifyOAuthState,
} from '@/server/auth/github';

const SECRET = 'oauth-test-secret-0123456789abcdef';

describe('github oauth configuration', () => {
    it('is not configured without both credentials', () => {
        expect(isGithubConfigured({})).toBe(false);
        expect(isGithubConfigured({ GITHUB_CLIENT_ID: 'id' })).toBe(false);
        expect(
            isGithubConfigured({
                GITHUB_CLIENT_ID: 'id',
                GITHUB_CLIENT_SECRET: 'secret',
            }),
        ).toBe(true);
        expect(
            readGithubConfig(
                {},
                new Request('http://localhost:3000/api/auth/github'),
            ),
        ).toBeNull();
    });

    it('builds the callback from SITE_URL, falling back to the request origin', () => {
        const request = new Request(
            'https://preview.example.dev/api/auth/github',
        );

        const fromSite = readGithubConfig(
            {
                GITHUB_CLIENT_ID: 'id',
                GITHUB_CLIENT_SECRET: 'secret',
                SITE_URL: 'https://blog.example.com/',
            },
            request,
        );
        expect(fromSite?.redirectUri).toBe(
            'https://blog.example.com/api/auth/github/callback',
        );

        const fromRequest = readGithubConfig(
            { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret' },
            request,
        );
        expect(fromRequest?.redirectUri).toBe(
            'https://preview.example.dev/api/auth/github/callback',
        );
    });

    it('requests the read:user scope and carries state', () => {
        const url = new URL(
            buildAuthorizationUrl({
                clientId: 'client-id',
                redirectUri:
                    'https://blog.example.com/api/auth/github/callback',
                state: 'state-value',
            }),
        );

        expect(url.origin + url.pathname).toBe(
            'https://github.com/login/oauth/authorize',
        );
        expect(url.searchParams.get('client_id')).toBe('client-id');
        expect(url.searchParams.get('scope')).toBe('read:user');
        expect(url.searchParams.get('state')).toBe('state-value');
        expect(url.searchParams.get('redirect_uri')).toBe(
            'https://blog.example.com/api/auth/github/callback',
        );
    });
});

describe('oauth state cookie', () => {
    const now = 1_800_000_000;

    it('round-trips the returnTo through the signed cookie', async () => {
        const state = await createOAuthState(SECRET, '/posts/hello-world', now);
        expect(state.state).toMatch(/^[0-9a-f]{32}$/);

        expect(
            await verifyOAuthState(
                SECRET,
                state.cookieValue,
                state.state,
                now + 60,
            ),
        ).toEqual({
            ok: true,
            returnTo: '/posts/hello-world',
        });
    });

    it('expires after ten minutes', async () => {
        const state = await createOAuthState(SECRET, '/', now);
        expect(OAUTH_STATE_TTL_SECONDS).toBe(600);
        expect(
            await verifyOAuthState(
                SECRET,
                state.cookieValue,
                state.state,
                now + 601,
            ),
        ).toEqual({
            ok: false,
        });
    });

    it('rejects a mismatched state, a tampered signature, a foreign secret and missing halves', async () => {
        const state = await createOAuthState(SECRET, '/', now);
        const signatureStart = state.cookieValue.lastIndexOf('.') + 1;
        const tampered =
            state.cookieValue.slice(0, signatureStart) +
            (state.cookieValue[signatureStart] === 'a' ? 'b' : 'a') +
            state.cookieValue.slice(signatureStart + 1);

        expect(
            await verifyOAuthState(
                SECRET,
                state.cookieValue,
                'another-nonce',
                now,
            ),
        ).toEqual({ ok: false });
        expect(
            await verifyOAuthState(SECRET, tampered, state.state, now),
        ).toEqual({ ok: false });
        expect(
            await verifyOAuthState(
                'different-secret',
                state.cookieValue,
                state.state,
                now,
            ),
        ).toEqual({ ok: false });
        expect(await verifyOAuthState(SECRET, null, state.state, now)).toEqual({
            ok: false,
        });
        expect(
            await verifyOAuthState(SECRET, state.cookieValue, null, now),
        ).toEqual({ ok: false });
        expect(
            await verifyOAuthState(SECRET, 'garbage', 'garbage', now),
        ).toEqual({ ok: false });
    });

    it('is HttpOnly, short-lived and scoped to /api/auth', async () => {
        const state = await createOAuthState(SECRET, '/', now);
        const cookie = oauthStateCookie(
            new Request('https://blog.example.com/api/auth/github'),
            { SITE_URL: 'https://blog.example.com' },
            state.cookieValue,
        );

        expect(cookie).toContain('hb_oauth_state=');
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('Max-Age=600');
        expect(cookie).toContain('Path=/api/auth');
        expect(cookie).toContain('Secure');
        expect(cookie).not.toContain(state.state);
    });
});

describe('github profile normalisation', () => {
    it('normalises a numeric id and falls back to the login as display name', () => {
        expect(
            normalizeGithubProfile({
                id: 42,
                login: 'octocat',
                name: null,
                avatar_url: 'https://example.com/a.png',
            }),
        ).toEqual({
            providerUserId: '42',
            username: 'octocat',
            displayName: 'octocat',
            avatarUrl: 'https://example.com/a.png',
        });
    });

    it('prefers the profile name and keeps string ids', () => {
        expect(
            normalizeGithubProfile({
                id: 'abc',
                login: 'octo',
                name: '  Octo Cat  ',
            }),
        ).toEqual({
            providerUserId: 'abc',
            username: 'octo',
            displayName: 'Octo Cat',
            avatarUrl: null,
        });
    });

    it('rejects payloads without an id or login', () => {
        expect(normalizeGithubProfile(null)).toBeNull();
        expect(normalizeGithubProfile({})).toBeNull();
        expect(normalizeGithubProfile({ id: 1 })).toBeNull();
        expect(normalizeGithubProfile({ login: 'octocat' })).toBeNull();
        expect(normalizeGithubProfile({ id: {}, login: 'octocat' })).toBeNull();
    });
});
