/**
 * Tiny helpers shared by the repositories.
 *
 * All SQL in this project is parameterised (`bind`); the only values ever
 * spliced into a query string are the static `WHERE` fragments below.
 */

/** Escape `%`, `_` and `\` so a user-supplied search term cannot become a wildcard. */
export function likePattern(query: string): string {
    const escaped = query.replace(/[\\%_]/g, (match) => `\\${match}`);
    return `%${escaped}%`;
}

/** Parse a COUNT(*) column that SQLite may return as `null` on an empty set. */
export function toCount(value: unknown): number {
    if (typeof value === 'number') return value;
    if (typeof value === 'bigint') return Number(value);
    if (typeof value === 'string') return Number.parseInt(value, 10) || 0;
    return 0;
}

/** Normalise a `D1Result.meta.changes` value to a number for callers. */
export function toChangedCount(meta: { changes?: number } | undefined): number {
    return meta?.changes ?? 0;
}
