import Link from '@/components/layout/link';

import type { PostMeta } from '@/content/types';
import { formatDateISO } from '@/lib/format';

/**
 * Posts as typographic rows: date, title, description. No card chrome, the
 * rows are separated by hairlines.
 */
export function PostList({ posts }: { posts: PostMeta[] }) {
    return (
        <div className="divide-y divide-line border-y border-line">
            {posts.map((post) => (
                <article key={post.slug} className="group">
                    <Link
                        href={`/posts/${post.slug}`}
                        className="flex flex-col gap-1 py-5 sm:flex-row sm:items-baseline sm:gap-8"
                    >
                        <time
                            dateTime={formatDateISO(post.date)}
                            className="shrink-0 font-mono text-[0.72rem] text-fg-subtle sm:w-24"
                        >
                            {formatDateISO(post.date)}
                        </time>

                        <div className="min-w-0">
                            <h3 className="text-[1.02rem] leading-snug font-medium text-fg transition-colors group-hover:text-accent">
                                {post.title}
                            </h3>
                            <p className="mt-1.5 line-clamp-2 text-[0.875rem] leading-relaxed text-fg-muted">
                                {post.description}
                            </p>
                            <p className="mt-2 font-mono text-[0.68rem] text-fg-subtle">
                                {post.readingTime} 分钟
                                {post.tags.length > 0
                                    ? ` · ${post.tags.map((tag) => `#${tag}`).join(' ')}`
                                    : ''}
                            </p>
                        </div>
                    </Link>
                </article>
            ))}
        </div>
    );
}
