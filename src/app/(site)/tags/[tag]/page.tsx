import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PostList } from '@/components/article/post-list';
import { PageHeader } from '@/components/layout/page-header';
import { getPostsByTag, getTags } from '@/content';
import { decodeTermParam, toTermSlug } from '@/content/terms';
import { buildMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
    return getTags().map((tag) => ({ tag: tag.slug }));
}

function findTag(slug: string) {
    return getTags().find(
        (tag) => tag.slug === toTermSlug(decodeTermParam(slug)),
    );
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ tag: string }>;
}): Promise<Metadata> {
    const { tag } = await params;
    const found = findTag(tag);
    if (!found) return {};
    const posts = getPostsByTag(found.slug);
    return buildMetadata({
        title: `#${found.name}`,
        description: `标签「${found.name}」下的 ${posts.length} 篇文章。`,
        path: `/tags/${encodeURIComponent(found.slug)}`,
    });
}

export default async function TagPage({
    params,
}: {
    params: Promise<{ tag: string }>;
}) {
    const { tag } = await params;
    const found = findTag(tag);
    if (!found) notFound();
    const posts = getPostsByTag(found.slug);

    return (
        <div className="container-page">
            <PageHeader
                eyebrow="Tag"
                title={`#${found.name}`}
                description={`${posts.length} 篇文章带有这个标签。`}
            />
            <PostList posts={posts} />
        </div>
    );
}
