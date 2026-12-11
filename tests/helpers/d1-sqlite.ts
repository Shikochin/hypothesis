/**
 * `D1Database`-compatible adapter over `node:sqlite`.
 *
 * The point is to run the *real* SQL — migrations and repository queries — in
 * tests, without Wrangler or Miniflare. It implements exactly the structural
 * surface declared in `src/server/database/d1.ts`:
 * `prepare / bind / first / all / run / batch / exec`.
 *
 * Node 26 ships `node:sqlite` (no dependency to install).
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import type {
    D1ExecResult,
    D1Meta,
    D1PreparedStatement,
    D1Result,
} from '@/server/database/d1';

type SqliteValue = string | number | bigint | null | Uint8Array;

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(
    new URL('../../migrations', import.meta.url),
);

/** Normalise JS values to the subset `node:sqlite` accepts as bindings. */
function toSqliteValue(value: unknown): SqliteValue {
    if (value === null || value === undefined) return null;
    if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'bigint'
    ) {
        return value;
    }
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (value instanceof Uint8Array) return value;
    if (value instanceof Date) return value.toISOString();
    return String(value);
}

function emptyMeta(): D1Meta {
    return { changes: 0 };
}

class SqlitePreparedStatement implements D1PreparedStatement {
    readonly database: DatabaseSync;
    readonly sql: string;
    readonly params: SqliteValue[];

    constructor(
        database: DatabaseSync,
        sql: string,
        params: SqliteValue[] = [],
    ) {
        this.database = database;
        this.sql = sql;
        this.params = params;
    }

    bind(...values: unknown[]): D1PreparedStatement {
        return new SqlitePreparedStatement(
            this.database,
            this.sql,
            values.map(toSqliteValue),
        );
    }

    async first<T = unknown>(columnName?: string): Promise<T | null> {
        const statement = this.database.prepare(this.sql);
        const row = statement.get(...this.params) as
            Record<string, unknown> | undefined;
        if (row === undefined) return null;
        if (columnName !== undefined) {
            return (row[columnName] ?? null) as T | null;
        }
        return row as T;
    }

    async all<T = unknown>(): Promise<D1Result<T>> {
        const statement = this.database.prepare(this.sql);
        const rows = statement.all(...this.params) as T[];
        return { results: rows, success: true, meta: emptyMeta() };
    }

    async run<T = unknown>(): Promise<D1Result<T>> {
        const statement = this.database.prepare(this.sql);
        const info = statement.run(...this.params);
        return {
            results: [] as T[],
            success: true,
            meta: {
                changes: Number(info.changes),
                last_row_id: Number(info.lastInsertRowid),
                changed_db: Number(info.changes) > 0,
            },
        };
    }
}

export type SqliteTestDatabase = {
    /** The adapter, typed exactly as the Worker binding. */
    db: import('@/server/database/d1').D1Database;
    /** Raw handle for assertions that need to look past the repositories. */
    raw: DatabaseSync;
    /** `SELECT` helper returning every row. */
    all: (sql: string, ...params: unknown[]) => Record<string, unknown>[];
    /** `SELECT` helper returning the first row (or `undefined`). */
    get: (
        sql: string,
        ...params: unknown[]
    ) => Record<string, unknown> | undefined;
    /** Run a statement for fixtures. */
    exec: (sql: string) => void;
    close: () => void;
};

export type CreateTestDatabaseOptions = {
    /** Directory holding `*.sql` migrations (defaults to `./migrations`). */
    migrationsDir?: string;
    /** Skip applying migrations (rarely needed). */
    skipMigrations?: boolean;
};

/** Apply every `*.sql` migration in lexical order. */
export function applyMigrations(
    database: DatabaseSync,
    migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): string[] {
    const files = readdirSync(migrationsDir)
        .filter((file) => file.endsWith('.sql'))
        .sort();
    for (const file of files) {
        database.exec(readFileSync(join(migrationsDir, file), 'utf8'));
    }
    return files;
}

/**
 * Create an in-memory database with the migrations applied and return the D1
 * adapter plus a few raw helpers. Call `close()` when the test finishes.
 */
export function createTestDatabase(
    options: CreateTestDatabaseOptions = {},
): SqliteTestDatabase {
    const database = new DatabaseSync(':memory:');
    database.exec('PRAGMA foreign_keys = ON');

    if (options.skipMigrations !== true) {
        applyMigrations(
            database,
            options.migrationsDir ?? DEFAULT_MIGRATIONS_DIR,
        );
    }

    const adapter = {
        prepare(query: string): D1PreparedStatement {
            return new SqlitePreparedStatement(database, query);
        },
        async batch<T = unknown>(
            statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> {
            const results: D1Result<T>[] = [];
            database.exec('BEGIN');
            try {
                for (const statement of statements) {
                    if (!(statement instanceof SqlitePreparedStatement)) {
                        throw new Error(
                            'batch() only accepts statements created by this adapter',
                        );
                    }
                    results.push(await statement.run<T>());
                }
                database.exec('COMMIT');
            } catch (error) {
                database.exec('ROLLBACK');
                throw error;
            }
            return results;
        },
        async exec(query: string): Promise<D1ExecResult> {
            database.exec(query);
            return { count: 0, duration: 0 };
        },
    } satisfies import('@/server/database/d1').D1Database;

    return {
        db: adapter,
        raw: database,
        all(sql: string, ...params: unknown[]): Record<string, unknown>[] {
            return database
                .prepare(sql)
                .all(...params.map(toSqliteValue)) as Record<string, unknown>[];
        },
        get(
            sql: string,
            ...params: unknown[]
        ): Record<string, unknown> | undefined {
            return database.prepare(sql).get(...params.map(toSqliteValue)) as
                Record<string, unknown> | undefined;
        },
        exec(sql: string): void {
            database.exec(sql);
        },
        close(): void {
            database.close();
        },
    };
}

// Re-export the D1 types for convenience in tests.
export type {
    D1Database,
    D1PreparedStatement,
    D1Result,
} from '@/server/database/d1';
