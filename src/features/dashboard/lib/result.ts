/**
 * Result wrapper for every dashboard read.
 *
 * The dashboard shows no fabricated numbers: when a D1 query fails the caller
 * gets `{ ok: false }` and renders an explicit error card instead of a zero.
 * The thrown error is logged (message only) and never rendered.
 */

export const DATABASE_UNAVAILABLE_MESSAGE =
    '读取社区数据失败。请确认 D1 绑定 `DB` 已配置，并已执行 `pnpm db:migrate`。';

export type Loaded<T> = { ok: true; data: T } | { ok: false; message: string };

/** Run a repository call, turning a rejection into a renderable failure. */
export async function attempt<T>(
    loader: () => Promise<T>,
    message: string = DATABASE_UNAVAILABLE_MESSAGE,
): Promise<Loaded<T>> {
    try {
        return { ok: true, data: await loader() };
    } catch (error) {
        const detail = error instanceof Error ? error.message : 'unknown error';
        // Server-side only: the page renders `message`, never the driver text.
        console.error(`[dashboard] data load failed: ${detail}`);
        return { ok: false, message };
    }
}
