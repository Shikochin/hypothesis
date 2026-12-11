/**
 * `POST /api/auth/logout` — 204.
 *
 * Requires a valid CSRF token (it is a mutation), but not a session: signing out
 * twice must succeed. Deletes the session row and clears every auth cookie.
 */

import { getEnv } from '@/server/database/client';

import { checkRequestCsrf, clearCsrfCookie } from '@/server/auth/csrf';
import { clearOAuthStateCookie } from '@/server/auth/github';
import { clearSessionCookie, destroySession } from '@/server/auth/session';
import { handleApi } from '@/server/api/handler';
import { API_ERRORS, noStore } from '@/server/api/response';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
    return handleApi(async () => {
        const env = await getEnv();
        if (!env.DB) {
            return API_ERRORS.server('数据库暂不可用');
        }

        const csrf = await checkRequestCsrf(request, env);
        if (!csrf.ok) {
            return csrf.reason === 'not_configured'
                ? API_ERRORS.unavailable(
                      '服务器配置不完整，缺少 SESSION_SECRET',
                  )
                : API_ERRORS.csrf();
        }

        await destroySession(env.DB, request);

        const response = new Response(null, {
            status: 204,
            headers: noStore(),
        });
        response.headers.append('Set-Cookie', clearSessionCookie(request, env));
        response.headers.append('Set-Cookie', clearCsrfCookie(request, env));
        response.headers.append(
            'Set-Cookie',
            clearOAuthStateCookie(request, env),
        );
        return response;
    });
}
