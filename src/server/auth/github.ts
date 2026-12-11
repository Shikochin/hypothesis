/**
 * GitHub OAuth (web application flow).
 *
 * - authorization URL with `scope=read:user` and an HMAC-signed `state`
 * - state is bound to a short-lived `hb_oauth_state` cookie (10 minutes)
 * - code exchange + `GET https://api.github.com/user`
 * - the result is normalised into the profile shape the `users` repository wants
 *
 * When `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` are missing the routes answer
 * `503 server_error` with the exact message `GitHub OAuth is not configured`.
 */

import type { Bindings } from '@/server/database/d1';
import type { GithubUserProfile } from '@/server/database/repositories/users';

import {
    base64UrlDecode,
    base64UrlEncode,
    hmacSha256Hex,
    randomHex,
    timingSafeEqual,
} from '@/server/auth/crypto';
import {
    isSecureSite,
    expiredCookie,
    requestOrigin,
    serializeCookie,
} from '@/server/api/http';

export const OAUTH_STATE_COOKIE = 'hb_oauth_state';
export const OAUTH_STATE_TTL_SECONDS = 10 * 60;
export const GITHUB_SCOPE = 'read:user';

const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const TOKEN_URL = 'https://github.com/login/oauth/access_token';
const USER_URL = 'https://api.github.com/user';
const STATE_CONTEXT = 'hb-oauth-v1:';

export type GithubOAuthConfig = {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
};

export type GithubTokenResponse = {
    accessToken: string | null;
    scope: string | null;
    error: string | null;
};

/** Read the OAuth configuration, or `null` when the deployment has none. */
export function readGithubConfig(
    env: Pick<
        Bindings,
        'GITHUB_CLIENT_ID' | 'GITHUB_CLIENT_SECRET' | 'SITE_URL'
    >,
    request: Request,
): GithubOAuthConfig | null {
    const clientId = env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return null;

    const site = env.SITE_URL?.trim();
    const origin =
        site && site !== '' ? site.replace(/\/+$/, '') : requestOrigin(request);
    return {
        clientId,
        clientSecret,
        redirectUri: `${origin}/api/auth/github/callback`,
    };
}

/** True when both GitHub credentials are configured. */
export function isGithubConfigured(
    env: Pick<Bindings, 'GITHUB_CLIENT_ID' | 'GITHUB_CLIENT_SECRET'>,
): boolean {
    return Boolean(
        env.GITHUB_CLIENT_ID?.trim() && env.GITHUB_CLIENT_SECRET?.trim(),
    );
}

export function buildAuthorizationUrl(input: {
    clientId: string;
    redirectUri: string;
    state: string;
}): string {
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('client_id', input.clientId);
    url.searchParams.set('redirect_uri', input.redirectUri);
    url.searchParams.set('scope', GITHUB_SCOPE);
    url.searchParams.set('state', input.state);
    url.searchParams.set('allow_signup', 'true');
    return url.toString();
}

type OAuthStatePayload = {
    /** Nonce echoed by GitHub as the `state` query parameter. */
    n: string;
    /** Where to send the browser after a successful login (same-site path). */
    r: string;
    /** Expiry, unix seconds. */
    e: number;
};

function signStatePayload(secret: string, payload: string): Promise<string> {
    return hmacSha256Hex(secret, `${STATE_CONTEXT}${payload}`);
}

/**
 * Build a signed state cookie value plus the `state` parameter to hand GitHub.
 */
export async function createOAuthState(
    secret: string,
    returnTo: string,
    now: number = Math.floor(Date.now() / 1000),
): Promise<{ state: string; cookieValue: string }> {
    const nonce = randomHex(16);
    const payload: OAuthStatePayload = {
        n: nonce,
        r: returnTo,
        e: now + OAUTH_STATE_TTL_SECONDS,
    };
    const encoded = base64UrlEncode(JSON.stringify(payload));
    const signature = await signStatePayload(secret, encoded);
    return { state: nonce, cookieValue: `${encoded}.${signature}` };
}

export type OAuthStateCheck = { ok: true; returnTo: string } | { ok: false };

/**
 * Verify the callback `state` against the signed cookie, including the
 * 10-minute TTL. Any tampering, mismatch or expiry fails closed.
 */
export async function verifyOAuthState(
    secret: string,
    cookieValue: string | null,
    stateParam: string | null,
    now: number = Math.floor(Date.now() / 1000),
): Promise<OAuthStateCheck> {
    if (cookieValue === null || stateParam === null) return { ok: false };
    const separator = cookieValue.lastIndexOf('.');
    if (separator <= 0) return { ok: false };

    const encoded = cookieValue.slice(0, separator);
    const signature = cookieValue.slice(separator + 1);
    const expected = await signStatePayload(secret, encoded);
    if (!timingSafeEqual(signature, expected)) return { ok: false };

    const decoded = base64UrlDecode(encoded);
    if (decoded === null) return { ok: false };

    let payload: OAuthStatePayload;
    try {
        const parsed: unknown = JSON.parse(decoded);
        if (typeof parsed !== 'object' || parsed === null) return { ok: false };
        const record = parsed as Record<string, unknown>;
        if (
            typeof record.n !== 'string' ||
            typeof record.r !== 'string' ||
            typeof record.e !== 'number'
        ) {
            return { ok: false };
        }
        payload = { n: record.n, r: record.r, e: record.e };
    } catch {
        return { ok: false };
    }

    if (!timingSafeEqual(payload.n, stateParam)) return { ok: false };
    if (payload.e < now) return { ok: false };

    return { ok: true, returnTo: payload.r };
}

export function oauthStateCookie(
    request: Request,
    env: Pick<Bindings, 'SITE_URL'>,
    cookieValue: string,
): string {
    return serializeCookie(OAUTH_STATE_COOKIE, cookieValue, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureSite(request, env),
        maxAge: OAUTH_STATE_TTL_SECONDS,
        path: '/api/auth',
    });
}

export function clearOAuthStateCookie(
    request: Request,
    env: Pick<Bindings, 'SITE_URL'>,
): string {
    return expiredCookie(OAUTH_STATE_COOKIE, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureSite(request, env),
        path: '/api/auth',
    });
}

/** Exchange the authorization code for an access token. */
export async function exchangeCode(
    config: GithubOAuthConfig,
    code: string,
    fetchImpl: typeof fetch = fetch,
): Promise<GithubTokenResponse> {
    const body = new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        redirect_uri: config.redirectUri,
    });

    const response = await fetchImpl(TOKEN_URL, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
    });

    if (!response.ok) {
        return {
            accessToken: null,
            scope: null,
            error: `token_exchange_${response.status}`,
        };
    }

    const payload = (await response.json()) as Record<string, unknown>;
    const accessToken =
        typeof payload.access_token === 'string' ? payload.access_token : null;
    const scope = typeof payload.scope === 'string' ? payload.scope : null;
    const error = typeof payload.error === 'string' ? payload.error : null;
    return { accessToken, scope, error };
}

/** Normalise the GitHub `/user` payload into the repository profile shape. */
export function normalizeGithubProfile(
    payload: unknown,
): GithubUserProfile | null {
    if (typeof payload !== 'object' || payload === null) return null;
    const record = payload as Record<string, unknown>;

    const rawId = record.id;
    const providerUserId =
        typeof rawId === 'number'
            ? String(rawId)
            : typeof rawId === 'string'
              ? rawId
              : null;
    const username =
        typeof record.login === 'string' ? record.login.trim() : '';
    if (providerUserId === null || providerUserId === '' || username === '')
        return null;

    const name = typeof record.name === 'string' ? record.name.trim() : '';
    const avatar =
        typeof record.avatar_url === 'string' ? record.avatar_url : null;

    return {
        providerUserId,
        username,
        displayName: name === '' ? username : name,
        avatarUrl: avatar === null || avatar === '' ? null : avatar,
    };
}

/** Fetch the authenticated GitHub user. */
export async function fetchGithubProfile(
    accessToken: string,
    fetchImpl: typeof fetch = fetch,
): Promise<GithubUserProfile | null> {
    const response = await fetchImpl(USER_URL, {
        headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${accessToken}`,
            'User-Agent': 'hypothesis-blog',
            'X-GitHub-Api-Version': '2022-11-28',
        },
    });
    if (!response.ok) return null;
    return normalizeGithubProfile(await response.json());
}
