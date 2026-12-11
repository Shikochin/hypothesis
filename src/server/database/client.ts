import { getCloudflareContext } from '@opennextjs/cloudflare';

import type { Bindings, D1Database } from '@/server/database/d1';

/**
 * Access the Worker environment (D1 binding, vars, secrets).
 *
 * Works in three places because OpenNext resolves the context for all of them:
 *   - `next dev` (bindings proxied through Wrangler's `getPlatformProxy`)
 *   - `opennextjs-cloudflare preview` (local workerd)
 *   - the deployed Worker
 *
 * Routes that touch the database must declare `export const dynamic = "force-dynamic"`
 * so nothing is evaluated at build time, where no bindings exist.
 */
export async function getEnv(): Promise<Bindings> {
    const { env } = await getCloudflareContext({ async: true });
    return env as unknown as Bindings;
}

export async function getDb(): Promise<D1Database> {
    const env = await getEnv();
    if (!env.DB) {
        throw new Error(
            'D1 binding `DB` is not available. Add the binding to wrangler.jsonc and run `pnpm db:migrate`.',
        );
    }
    return env.DB;
}

export async function getBindings(): Promise<Bindings> {
    return getEnv();
}

export type { Bindings, D1Database };
