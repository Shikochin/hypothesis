/**
 * `GET /api/auth/session` — always 200.
 *
 * Returns the signed-in user (or `null`), the CSRF token the client must echo in
 * `X-CSRF-Token`, and sets the `hb_csrf` cookie when missing. The session token
 * itself never appears in a response body.
 */

import type { SessionUser } from '@/features/annotations/types';

import type { Bindings } from '@/server/database/d1';
import { getEnv } from '@/server/database/client';

import { ensureCsrfCookie } from '@/server/auth/csrf';
import { getSessionUser } from '@/server/auth/session';
import { handleApi } from '@/server/api/handler';
import { json } from '@/server/api/response';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    return handleApi(async () => {
        let env: Bindings | null = null;
        try {
            env = await getEnv();
        } catch {
            env = null;
        }

        let user: SessionUser | null = null;
        if (env?.DB) {
            try {
                user = await getSessionUser(env.DB, request);
            } catch (error) {
                // Reads stay anonymous instead of failing the whole page: the UI can
                // always render signed-out state.
                console.error(
                    `[auth] session lookup failed: ${error instanceof Error ? error.message : 'unknown'}`,
                );
            }
        }

        const csrf =
            env === null
                ? { token: '', setCookie: null }
                : await ensureCsrfCookie(request, env);

        const response = json({ user, csrfToken: csrf.token });
        if (csrf.setCookie !== null) {
            response.headers.append('Set-Cookie', csrf.setCookie);
        }
        return response;
    });
}
