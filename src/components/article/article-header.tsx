import { CalendarIcon, ClockIcon, PenLineIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { PostMeta } from '@/content/types';
import { termHref } from '@/content/terms';
import { formatDate } from '@/lib/format';
import Link from '@/components/layout/link';

export function ArticleHeader({ post }: { post: PostMeta }) {
    const updated =
        post.updatedAt && post.updatedAt !== post.date
            ? formatDate(post.updatedAt)
            : undefined;

    return (
        <header className="mb-10">
            {post.draft ? (
                <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="warning">草稿 · 未发布</Badge>
                </div>
            ) : null}

            <h1 className="mt-5 text-[2rem] font-semibold leading-[1.18] tracking-tight text-fg sm:text-[2.5rem]">
                {post.title}
            </h1>

            <p className="mt-4 text-[1.0625rem] leading-relaxed text-fg-muted">
                {post.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.78rem] text-fg-subtle">
                <span className="inline-flex items-center gap-1.5">
                    <PenLineIcon className="size-3.5" />
                    {post.author}
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <CalendarIcon className="size-3.5" />
                    <time dateTime={post.date}>{formatDate(post.date)}</time>
                </span>
                {updated ? (
                    <span className="inline-flex items-center gap-1.5">
                        更新于 {updated}
                    </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                    <ClockIcon className="size-3.5" />约 {post.readingTime} 分钟
                    · {post.wordCount.toLocaleString('zh-CN')} 字
                </span>
            </div>

            {post.tags.length > 0 ? (
                <div className="mt-5 flex flex-wrap items-center gap-1.5">
                    {post.tags.map((tag) => (
                        <Link key={tag} href={termHref(tag)}>
                            <Badge
                                variant="outline"
                                className="hover:border-accent/50 hover:text-accent"
                            >
                                #{tag}
                            </Badge>
                        </Link>
                    ))}
                </div>
            ) : null}

            {post.cover ? (
                <div className="mt-8 overflow-hidden rounded-lg border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={post.cover}
                        alt={post.coverAlt ?? post.title}
                        width={1200}
                        height={630}
                        className="w-full"
                    />
                </div>
            ) : null}
        </header>
    );
}
