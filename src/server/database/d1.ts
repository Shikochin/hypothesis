/**
 * Minimal structural types for the D1 subset this project uses.
 *
 * Cloudflare publishes `@cloudflare/workers-types` as *global* declarations,
 * which collide with the DOM lib used by React. Declaring the small surface we
 * actually call keeps the types precise, avoids the globals, and lets the test
 * suite run the same SQL through a `node:sqlite` adapter.
 */

export type D1Meta = {
    duration?: number;
    changes?: number;
    last_row_id?: number;
    changed_db?: boolean;
    rows_read?: number;
    rows_written?: number;
};

export type D1Result<T = unknown> = {
    results: T[];
    success: boolean;
    meta: D1Meta;
};

export type D1ExecResult = {
    count: number;
    duration: number;
};

export interface D1PreparedStatement {
    bind(...values: unknown[]): D1PreparedStatement;
    first<T = unknown>(columnName?: string): Promise<T | null>;
    all<T = unknown>(): Promise<D1Result<T>>;
    run<T = unknown>(): Promise<D1Result<T>>;
}

export interface D1Database {
    prepare(query: string): D1PreparedStatement;
    batch<T = unknown>(
        statements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]>;
    exec(query: string): Promise<D1ExecResult>;
}

/** Environment bindings and secrets available to the Worker. */
export type Bindings = {
    DB: D1Database;
    /** R2 bucket for images pasted into comments (optional: uploads are 503 without it). */
    MEDIA?: import('@/server/media/types').MediaBucket;
    /** Public origin, e.g. `https://blog.example.com`. */
    SITE_URL?: string;
    /** GitHub OAuth app credentials. */
    GITHUB_CLIENT_ID?: string;
    GITHUB_CLIENT_SECRET?: string;
    /** HMAC key for CSRF tokens and OAuth state cookies. 32+ random bytes. */
    SESSION_SECRET?: string;
    /** Comma separated GitHub logins promoted to `admin` on login. */
    ADMIN_GITHUB_LOGINS?: string;
    /** Read-only token for the GitHub activity endpoint (read:user). */
    GITHUB_TOKEN?: string;
};

declare global {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface CloudflareEnv extends Bindings {}
}
