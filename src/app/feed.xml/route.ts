import { getPublishedPosts, getSite } from '@/content';
import { absoluteUrl, getSiteUrl } from '@/content/url';

export const dynamic = 'force-static';

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function toRfc822(date: string): string {
    return new Date(`${date.slice(0, 10)}T00:00:00Z`).toUTCString();
}

/**
 * RSS 2.0 feed, generated at build time from the content index.
 * Drafts never appear here because the index excludes them in production.
 */
export function GET() {
    const site = getSite();
    const posts = getPublishedPosts();
    const lastBuild =
        posts[0]?.updatedAt ??
        posts[0]?.date ??
        new Date().toISOString().slice(0, 10);

    const items = posts
        .map((post) => {
            const url = absoluteUrl(`/posts/${post.slug}`);
            const terms = post.tags
                .map((tag) => `      <category>${escapeXml(tag)}</category>`)
                .join('\n');
            return [
                '    <item>',
                `      <title>${escapeXml(post.title)}</title>`,
                `      <link>${url}</link>`,
                `      <guid isPermaLink="true">${url}</guid>`,
                `      <pubDate>${toRfc822(post.date)}</pubDate>`,
                `      <description>${escapeXml(post.description)}</description>`,
                terms,
                '    </item>',
            ]
                .filter(Boolean)
                .join('\n');
        })
        .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(site.title)}</title>
    <link>${getSiteUrl()}</link>
    <description>${escapeXml(site.description)}</description>
    <language>${site.locale}</language>
    <lastBuildDate>${toRfc822(lastBuild)}</lastBuildDate>
    <atom:link href="${absoluteUrl('/feed.xml')}" rel="self" type="application/rss+xml" />
    <copyright>${escapeXml(`${site.author.name} ${site.footer.license ?? ''}`.trim())}</copyright>
${items}
  </channel>
</rss>
`;

    return new Response(xml, {
        headers: {
            'Content-Type': 'application/rss+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
        },
    });
}
