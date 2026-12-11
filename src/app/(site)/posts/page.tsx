import type { Metadata } from 'next';
import Link from '@/components/layout/link';

import { PostList } from '@/components/article/post-list';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { getPublishedPosts, getTags, site } from '@/content';
import { termHref } from '@/content/terms';
import { buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
    title: '文章',
    description: `全部文章，按发布时间倒序。${site.description}`,
    path: '/posts',
});

export default function PostsPage() {
    const posts = getPublishedPosts();
    const tags = getTags().slice(0, 10);

    return (
        <div className="container-page">
            <PageHeader
                eyebrow="writing"
                title="文章"
                description={`${posts.length} 篇文章。`}
            />

            {tags.length > 0 ? (
                <div className="mb-10 flex flex-wrap items-center gap-2">
                    {tags.map((tag) => (
                        <Link key={tag.slug} href={termHref(tag.name)}>
                            <Badge
                                variant="soft"
                                className="px-2.5 py-1 text-[0.72rem]"
                            >
                                #{tag.name}
                            </Badge>
                        </Link>
                    ))}
                </div>
            ) : null}

            {posts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-line-strong p-8 text-center text-sm text-fg-muted">
                    还没有已发布的文章。
                </p>
            ) : (
                <PostList posts={posts} />
            )}
        </div>
    );
}
