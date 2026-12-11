/**
 * `GET /api/auth/github/callback` — finish the OAuth flow.
 *
 * Validates the signed `state` against the `hb_oauth_state` cookie (10 minute
 * TTL), exchanges the code, upserts the user (promoting logins listed in
 * `ADMIN_GITHUB_LOGINS`), creates a session row and 302s back to `returnTo`.
 */

import { getEnv } from '@/server/database/client';

import { readSessionSecret } from '@/server/auth/csrf';
import {
    clearOAuthStateCookie,
    exchangeCode,
    fetchGithubProfile,
    isGithubConfigured,
    OAUTH_STATE_COOKIE,
    readGithubConfig,
    verifyOAuthState,
} from '@/server/auth/github';
import { isAdminLogin } from '@/server/auth/permissions';
import {
    hashIp,
    issueSession,
    sessionMetadata,
    sessionCookie,
} from '@/server/auth/session';
import {
    newId,
    readCookie,
    redirectTo,
    safeReturnTo,
    withCookies,
} from '@/server/api/http';
import { handleApi } from '@/server/api/handler';
import { apiError } from '@/server/api/response';
import { deleteExpiredSessions } from '@/server/database/repositories/sessions';
import { upsertGithubUser } from '@/server/database/repositories/users';

export const dynamic = 'force-dynamic';

const NOT_CONFIGURED = 'GitHub OAuth is not configured';

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        const env = await getEnv();
        if (!isGithubConfigured(env)) {
            return apiError('server_error', NOT_CONFIGURED, 503);
        }

        const config = readGithubConfig(env, request);
        if (config === null) {
            return apiError('server_error', NOT_CONFIGURED, 503);
        }

        const secret = readSessionSecret(env);
        if (secret === null) {
            return apiError(
                'server_error',
                '服务器配置不完整：缺少 SESSION_SECRET',
                503,
            );
        }

        const url = new URL(request.url);
        const stateParam = url.searchParams.get('state');
        const code = url.searchParams.get('code');
        const clearStateCookie = clearOAuthStateCookie(request, env);

        const verified = await verifyOAuthState(
            secret,
            readCookie(request, OAUTH_STATE_COOKIE),
            stateParam,
        );
        if (!verified.ok) {
            return withCookies(
                apiError(
                    'validation_error',
                    '登录校验失败，请重新发起登录',
                    400,
                ),
                [clearStateCookie],
            );
        }

        if (code === null || code.trim() === '') {
            return withCookies(
                apiError(
                    'validation_error',
                    '缺少 GitHub 授权码，请重新发起登录',
                    400,
                ),
                [clearStateCookie],
            );
        }

        const token = await exchangeCode(config, code);
        if (token.accessToken === null) {
            return withCookies(
                apiError('server_error', 'GitHub 登录失败，请稍后重试', 500),
                [clearStateCookie],
            );
        }

        const profile = await fetchGithubProfile(token.accessToken);
        if (profile === null) {
            return withCookies(
                apiError(
                    'server_error',
                    '无法读取 GitHub 账号信息，请稍后重试',
                    500,
                ),
                [clearStateCookie],
            );
        }

        if (!env.DB) {
            return withCookies(
                apiError('server_error', '数据库暂不可用', 500),
                [clearStateCookie],
            );
        }

        const now = new Date();
        const nowIso = now.toISOString();

        const user = await upsertGithubUser(env.DB, newId(), profile, {
            promoteToAdmin: isAdminLogin(
                profile.username,
                env.ADMIN_GITHUB_LOGINS,
            ),
            now: nowIso,
        });

        // Opportunistic housekeeping; failure must not block sign-in.
        try {
            await deleteExpiredSessions(env.DB, nowIso);
        } catch {
            // ignore
        }

        const metadata = sessionMetadata(request);
        const issued = await issueSession(env.DB, {
            userId: user.id,
            userAgent: metadata.userAgent,
            ipHash: await hashIp(metadata.ip, env.SESSION_SECRET),
            now,
        });

        const response = redirectTo(safeReturnTo(verified.returnTo));
        return withCookies(response, [
            clearStateCookie,
            sessionCookie(request, env, issued.token),
        ]);
    });
}
