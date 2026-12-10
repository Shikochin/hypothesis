/**
 * Term (tag/category) helpers shared by the build pipeline and the runtime.
 *
 * Kept free of Node imports so the same function powers route generation and
 * client-side links.
 */

/** Normalised slug used for tag and category routes. Keeps CJK characters. */
export function toTermSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s/\\?#%]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Percent-encodes a slug for use in an href. */
export function termHref(kind: "tags" | "categories", value: string): string {
  return `/${kind}/${encodeURIComponent(toTermSlug(value))}`;
}

/**
 * Normalise a dynamic route param that may or may not be percent-encoded.
 * Next passes generated params decoded but runtime requests encoded, so tag and
 * category routes decode defensively before matching.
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
  "api",
  "admin",
  "posts",
  "tags",
  "categories",
  "archive",
  "search",
  "feed.xml",
  "sitemap.xml",
  "robots.txt",
  "login",
  "auth",
  "images",
  "icons",
  "files",
  "favicon.ico",
]);
