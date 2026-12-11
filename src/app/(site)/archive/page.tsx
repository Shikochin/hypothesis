import type { Metadata } from 'next';
import Link from '@/components/layout/link';

import { PageHeader } from '@/components/layout/page-header';
import { getArchive, getPublishedPosts } from '@/content';
import { formatDateISO, formatMonthDay } from '@/lib/format';
import { buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
    title: '归档',
    description: '按时间排列的全部文章。',
    path: '/archive',
});

export default function ArchivePage() {
    const archive = getArchive();
    const total = getPublishedPosts().length;

    return (
        <div className="container-page max-w-3xl">
            <PageHeader
                eyebrow="Timeline"
                title="归档"
                description={`${total} 篇文章，从最近的往回读。`}
            />

            <div className="space-y-12">
                {archive.map((group) => (
                    <section
                        key={group.year}
                        aria-labelledby={`year-${group.year}`}
                    >
                        <div className="mb-4 flex items-baseline gap-3">
                            <h2
                                id={`year-${group.year}`}
                                className="font-mono text-[1.4rem] font-semibold tracking-tight text-fg"
                            >
                                {group.year}
                            </h2>
                            <span className="font-mono text-[0.7rem] text-fg-subtle">
                                {group.posts.length} 篇
                            </span>
                            <span className="h-px flex-1 bg-line" />
                        </div>

                        <ol className="relative space-y-1 border-l border-line pl-5">
                            {group.posts.map((post) => (
                                <li key={post.slug} className="group relative">
                                    <span className="absolute -left-[1.32rem] top-[0.95rem] size-1.5 rounded-full bg-line-strong transition-colors group-hover:bg-accent" />
                                    <Link
                                        href={`/posts/${post.slug}`}
                                        className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md px-2 py-2 transition-colors hover:bg-surface-muted"
                                    >
                                        <time
                                            dateTime={formatDateISO(post.date)}
                                            className="w-14 shrink-0 font-mono text-[0.72rem] text-fg-subtle"
                                        >
                                            {formatMonthDay(post.date)}
                                        </time>
                                        <span className="text-[0.92rem] font-medium text-fg transition-colors group-hover:text-accent">
                                            {post.title}
                                        </span>
                                        {post.tags.length > 0 ? (
                                            <span className="font-mono text-[0.68rem] text-fg-subtle">
                                                {post.tags
                                                    .map((tag) => `#${tag}`)
                                                    .join(' ')}
                                            </span>
                                        ) : null}
                                    </Link>
                                </li>
                            ))}
                        </ol>
                    </section>
                ))}
            </div>
        </div>
    );
}
