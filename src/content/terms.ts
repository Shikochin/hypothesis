/**
 * Term helpers shared by the build pipeline and the runtime.
 *
 * Tags are the only taxonomy: there are no categories, so a term is always a
 * tag. Kept free of Node imports so the same function powers route generation
 * and client-side links.
 */

/** Normalised slug used for tag routes. Keeps CJK characters. */
export function toTermSlug(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .replace(/[\s/\\?#%]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/** Percent-encodes a slug for use in an href. */
export function termHref(value: string): string {
    return `/tags/${encodeURIComponent(toTermSlug(value))}`;
}

/**
 * Normalise a dynamic route param that may or may not be percent-encoded.
 * Next passes generated params decoded but runtime requests encoded, so the tag
 * route decodes defensively before matching.
 */
export function decodeTermParam(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

/** Reserved route segments that a content page may not claim. */
export const RESERVED_PAGE_SLUGS = new Set([
    'api',
    'admin',
    'posts',
    'tags',
    'friends',
    'archive',
    'search',
    'feed.xml',
    'sitemap.xml',
    'robots.txt',
    'login',
    'auth',
    'images',
    'icons',
    'files',
    'favicon.ico',
]);
