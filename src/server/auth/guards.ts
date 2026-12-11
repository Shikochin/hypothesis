/**
 * Auth guards.
 *
 * Expected auth failures are values, not exceptions: each guard returns
 * `{ ok: false, response }` and the route handler returns that response
 * verbatim. That keeps status codes and error codes consistent across routes.
 *
 * Mutation guards run the checks in a fixed order:
 *   1. CSRF cookie/header (403 validation_error)
 *   2. session present (401 unauthorized)
 *   3. account not banned (403 banned)
 *   4. role (403 forbidden)
 */

import type { SessionUser } from '@/features/annotations/types';

import type { Bindings, D1Database } from '@/server/database/d1';
import { getEnv } from '@/server/database/client';

import { canModerate } from '@/server/auth/permissions';
import { checkRequestCsrf } from '@/server/auth/csrf';
import { getSessionUser } from '@/server/auth/session';
import { API_ERRORS } from '@/server/api/response';

export type ViewerGuard =
    | { ok: true; user: SessionUser; db: D1Database; env: Bindings }
    | { ok: false; response: Response };

export type MutationGuard =
    | { ok: true; user: SessionUser; db: D1Database; env: Bindings }
    | { ok: false; response: Response };

export type DatabaseGuard =
    | { ok: true; db: D1Database; env: Bindings }
    | { ok: false; response: Response };

/** Resolve bindings for read-only routes. */
export async function requireDatabase(): Promise<DatabaseGuard> {
    try {
        const env = await getEnv();
        if (!env.DB)
            return { ok: false, response: API_ERRORS.server('数据库暂不可用') };
        return { ok: true, db: env.DB, env };
    } catch {
        return { ok: false, response: API_ERRORS.server('数据库暂不可用') };
    }
}

/** The signed-in user for this request, or `null` (never throws). */
export async function getViewer(request: Request): Promise<SessionUser | null> {
    try {
        const env = await getEnv();
        if (!env.DB) return null;
        return await getSessionUser(env.DB, request);
    } catch {
        return null;
    }
}

/** Require a session; 401 otherwise. */
export async function requireViewer(request: Request): Promise<ViewerGuard> {
    const context = await requireDatabase();
    if (!context.ok) return context;

    const user = await getSessionUser(context.db, request);
    if (user === null)
        return { ok: false, response: API_ERRORS.unauthorized() };
    return { ok: true, user, db: context.db, env: context.env };
}

/** Require an active admin; 401 when signed out, 403 otherwise. */
export async function requireAdmin(request: Request): Promise<ViewerGuard> {
    const viewer = await requireViewer(request);
    if (!viewer.ok) return viewer;
    if (!canModerate(viewer.user)) {
        return { ok: false, response: API_ERRORS.forbidden('需要管理员权限') };
    }
    return viewer;
}

/**
 * Guard every mutating request: CSRF, session, ban state.
 * Returns the database handle for the route so it does not resolve bindings twice.
 */
export async function requireMutatingViewer(
    request: Request,
): Promise<MutationGuard> {
    const context = await requireDatabase();
    if (!context.ok) return context;

    const csrf = await checkRequestCsrf(request, context.env);
    if (!csrf.ok) {
        return {
            ok: false,
            response:
                csrf.reason === 'not_configured'
                    ? API_ERRORS.unavailable(
                          '服务器配置不完整，缺少 SESSION_SECRET',
                      )
                    : API_ERRORS.csrf(),
        };
    }

    const user = await getSessionUser(context.db, request);
    if (user === null)
        return { ok: false, response: API_ERRORS.unauthorized() };
    if (user.status === 'banned') {
        return { ok: false, response: API_ERRORS.banned() };
    }

    return { ok: true, user, db: context.db, env: context.env };
}

/** Guard every mutating admin request. */
export async function requireMutatingAdmin(
    request: Request,
): Promise<MutationGuard> {
    const guard = await requireMutatingViewer(request);
    if (!guard.ok) return guard;
    if (!canModerate(guard.user)) {
        return { ok: false, response: API_ERRORS.forbidden('需要管理员权限') };
    }
    return guard;
}
