import { siteConfig } from '@/content/generated/site';

/**
 * Absolute site origin. `SITE_URL` (a Worker var in production, `.dev.vars`
 * locally) wins over `site.yaml` so the same build can be served from a preview
 * deployment without editing tracked files.
 */
export function getSiteUrl(): string {
    const fromEnv = process.env.SITE_URL;
    return (fromEnv && fromEnv.length > 0 ? fromEnv : siteConfig.url).replace(
        /\/+$/,
        '',
    );
}

/** Absolute URL for a path, used by RSS, sitemap, canonical and OG tags. */
export function absoluteUrl(pathname = '/'): string {
    return `${getSiteUrl()}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
}
