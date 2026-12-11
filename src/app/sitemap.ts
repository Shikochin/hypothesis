import type { MetadataRoute } from 'next';

import { getAllPages, getPublishedPosts, getTags } from '@/content';
import { absoluteUrl } from '@/content/url';

/** Built at compile time; drafts are absent because the content index excludes them. */
export default function sitemap(): MetadataRoute.Sitemap {
    const posts = getPublishedPosts();
    const tags = getTags();
    const pages = getAllPages().filter(
        (page) => !page.draft && !page.seo.noIndex,
    );

    const staticRoutes: MetadataRoute.Sitemap = [
        { url: absoluteUrl('/'), changeFrequency: 'weekly', priority: 1 },
        {
            url: absoluteUrl('/posts'),
            changeFrequency: 'weekly',
            priority: 0.9,
        },
        {
            url: absoluteUrl('/archive'),
            changeFrequency: 'weekly',
            priority: 0.7,
        },
        {
            url: absoluteUrl('/tags'),
            changeFrequency: 'monthly',
            priority: 0.6,
        },
        {
            url: absoluteUrl('/friends'),
            changeFrequency: 'monthly',
            priority: 0.5,
        },
    ];

    return [
        ...staticRoutes,
        ...posts.map((post) => ({
            url: absoluteUrl(`/posts/${post.slug}`),
            lastModified: new Date(`${post.updatedAt ?? post.date}T00:00:00Z`),
            changeFrequency: 'monthly' as const,
            priority: 0.8,
        })),
        ...pages.map((page) => ({
            url: absoluteUrl(`/${page.slug}`),
            lastModified: new Date(
                `${page.updatedAt ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`,
            ),
            changeFrequency: 'yearly' as const,
            priority: 0.5,
        })),
        ...tags.map((tag) => ({
            url: absoluteUrl(`/tags/${encodeURIComponent(tag.slug)}`),
            changeFrequency: 'monthly' as const,
            priority: 0.4,
        })),
    ];
}
