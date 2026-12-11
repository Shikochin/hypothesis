/**
 * The admin gate for the dashboard.
 *
 * `src/server/auth/guards.ts` answers auth failures with a `Response`, which a
 * server component cannot return, and `requireMutatingViewer` expects the
 * double-submit CSRF token that fetch-based API clients send. The dashboard is
 * rendered and mutated through the App Router instead, so it composes the same
 * helpers — `getEnv`, `getViewer`, `canModerate` — and decides how each outcome
 * is rendered. Permissions are never re-implemented here.
 *
 * Server Actions are protected by Next.js's own Origin/Host check (see
 * `node_modules/next/dist/docs/app/guides/server-actions.md`), which is why the
 * actions call this gate instead of the CSRF guard.
 */

import { cache } from 'react';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import type { SessionUser } from '@/features/annotations/types';
import type { Bindings, D1Database } from '@/server/database/d1';

import { canModerate } from '@/server/auth/permissions';
import { getViewer } from '@/server/auth/guards';
import { getEnv } from '@/server/database/client';

import { ACTION_NOT_AUTHORIZED } from '@/features/dashboard/lib/action-state';

/** GitHub OAuth entry point; `returnTo` is validated server-side by the route. */
export const ADMIN_SIGN_IN_PATH = '/api/auth/github?returnTo=/admin';

const DB_MISSING_MESSAGE =
    'D1 数据库绑定 `DB` 不可用，暂时无法读取社区数据。请检查 wrangler.jsonc 与 `pnpm db:migrate`。';
const ENV_MISSING_MESSAGE =
    '无法解析 Cloudflare 运行环境，暂时无法读取社区数据。请通过 `pnpm dev` 或部署后的 Worker 访问本页。';

export type AdminContext = {
    viewer: SessionUser;
    db: D1Database;
    env: Bindings;
};

export type AdminAccess =
    | ({ status: 'ok' } & AdminContext)
    | { status: 'anonymous' }
    | { status: 'forbidden'; viewer: SessionUser }
    | { status: 'unavailable'; message: string };

/**
 * Resolve the current admin, or explain why there is none.
 *
 * Builds a `Request` from the incoming headers so the session cookie is read by
 * the same code that guards the JSON API. Wrapped in React `cache()`: the layout
 * and the page both need the viewer, and that must not mean two session lookups
 * against D1 per request.
 */
export const resolveAdminAccess = cache(async (): Promise<AdminAccess> => {
    let env: Bindings;
    try {
        env = await getEnv();
    } catch {
        return { status: 'unavailable', message: ENV_MISSING_MESSAGE };
    }
    if (!env.DB) return { status: 'unavailable', message: DB_MISSING_MESSAGE };

    const requestHeaders = await headers();
    const request = new Request('https://admin.hypothesis.internal/', {
        headers: requestHeaders,
    });

    const viewer = await getViewer(request);
    if (viewer === null) return { status: 'anonymous' };
    if (!canModerate(viewer)) return { status: 'forbidden', viewer };
    return { status: 'ok', viewer, db: env.DB, env };
});

/**
 * For pages: send anonymous visitors through sign-in and non-admins home.
 *
 * The layout already renders the 无权访问 card before any page runs; this is the
 * server-side backstop if a page is ever rendered outside that shell.
 */
export async function requireAdminContext(): Promise<AdminContext> {
    const access = await resolveAdminAccess();
    if (access.status === 'anonymous') redirect(ADMIN_SIGN_IN_PATH);
    if (access.status === 'forbidden') redirect('/');
    if (access.status === 'unavailable') {
        // Pages render the unavailable state themselves via `resolveAdminAccess`;
        // reaching this branch means a page skipped that check.
        throw new Error(access.message);
    }
    return { viewer: access.viewer, db: access.db, env: access.env };
}

export type ActionGate =
    { ok: true; context: AdminContext } | { ok: false; message: string };

/** For server actions: same gate, returned as a value instead of a redirect. */
export async function requireAdminAction(): Promise<ActionGate> {
    const access = await resolveAdminAccess();
    if (access.status === 'ok') {
        return {
            ok: true,
            context: { viewer: access.viewer, db: access.db, env: access.env },
        };
    }
    if (access.status === 'unavailable') {
        return { ok: false, message: '数据库暂不可用，请稍后重试。' };
    }
    return { ok: false, message: ACTION_NOT_AUTHORIZED };
}
