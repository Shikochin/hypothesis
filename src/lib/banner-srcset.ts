/**
 * `srcset` for the home banner, served through Cloudflare Image Resizing.
 *
 * The plain `/images/banner.png` request is already resized at the edge by
 * content negotiation, but a `<link rel="preload">` and the `<img>` both
 * describe one URL, so the browser cannot pick a candidate that matches the
 * viewport before layout. Explicit candidates let it preload exactly the file
 * it will render: a phone fetches ~15 kB instead of the full 2 023 px source.
 */

/** Candidate widths. 412 CSS px at 3x ≈ 1236 px; the desktop column is 768 px. */
export const BANNER_WIDTHS = [640, 828, 1080, 1400] as const;

/** Mirrors `.container-page` in `global.css` (48rem minus 1.5rem padding). */
export const BANNER_SIZES = '(min-width: 48rem) 45rem, 100vw';

/**
 * Cloudflare Image Resizing URL for a site-local image at one width.
 * `format=auto` picks AVIF/WebP from the `Accept` header.
 */
export function resizedImageUrl(src: string, width: number): string {
    // Keep the content-hash query (`?v=…`) so a replaced image busts caches.
    const index = src.indexOf('?');
    const pathname = index === -1 ? src : src.slice(0, index);
    const search = index === -1 ? '' : src.slice(index);
    return `/cdn-cgi/image/width=${width},format=auto${pathname}${search}`;
}

/**
 * `srcset` for a banner, or `undefined` when the image cannot be resized:
 * only site-local paths under `/images/` go through the edge; a remote URL
 * or a path that is already transformed is left as a single `src`.
 */
export function bannerSrcSet(src: string | undefined): string | undefined {
    if (!src || !src.startsWith('/images/')) return undefined;
    return BANNER_WIDTHS.map(
        (width) => `${resizedImageUrl(src, width)} ${width}w`,
    ).join(', ');
}
