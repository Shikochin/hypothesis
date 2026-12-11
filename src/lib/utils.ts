import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge conditional class names, resolving Tailwind conflicts. */
export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
}

/** Clamp a number between a minimum and maximum. */
export function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

/** Build a URL query string, skipping empty values. */
export function withQuery(
    pathname: string,
    params: Record<string, string | number | boolean | undefined | null>,
): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (
            value === undefined ||
            value === null ||
            value === '' ||
            value === false
        )
            continue;
        search.set(key, String(value));
    }
    const query = search.toString();
    return query ? `${pathname}?${query}` : pathname;
}

/** Truncate text on a word boundary where possible. */
export function truncate(value: string, limit: number): string {
    if (value.length <= limit) return value;
    const cut = value.slice(0, limit);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** A stable, non-cryptographic id for client-side keys (deterministic per input). */
export function shortHash(value: string): string {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
}
