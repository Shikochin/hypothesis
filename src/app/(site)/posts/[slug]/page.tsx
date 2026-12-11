import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from '@/components/layout/link';
import { notFound } from 'next/navigation';

import { ArticleGallery } from '@/components/article/article-gallery';
import { ArticleHeader } from '@/components/article/article-header';
import { CodeEnhancer } from '@/components/article/code-enhancer';
import { mdxComponents } from '@/components/article/mdx-components';
import { ReadingProgress } from '@/components/article/reading-progress';
import { TableOfContents } from '@/components/article/table-of-contents';
import { PostList } from '@/components/article/post-list';
import { ArticleComments } from '@/features/comments/article-comments';
import { AnnotationLayer } from '@/features/annotations/components/AnnotationLayer';
import {
    getAdjacentPosts,
    getPostBySlug,
    getPostSlugs,
    getRelatedPosts,
    getSite,
    loadPostModule,
} from '@/content';
import { articleJsonLd, breadcrumbJsonLd, postMetadata } from '@/lib/seo';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export const dynamicParams = false;

export function generateStaticParams() {
    return getPostSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const post = getPostBySlug(slug);
    if (!post) return {};
    return postMetadata(post);
}

export default async function PostPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const post = getPostBySlug(slug);
    if (!post) notFound();

    const module = await loadPostModule(slug);
    if (!module) notFound();

    const Content = module.default;
    const site = getSite();
    const { newer, older } = getAdjacentPosts(slug);
    const related = getRelatedPosts(slug, 2);
    const annotationsEnabled = site.features.annotations && !post.draft;

    const jsonLd = articleJsonLd(post);
    const breadcrumbs = breadcrumbJsonLd([
        { name: '首页', path: '/' },
        { name: '文章', path: '/posts' },
        { name: post.title, path: `/posts/${post.slug}` },
    ]);

    const body = (
        <div className="article-prose">
            <Content components={mdxComponents} />
        </div>
    );

    // The rail and the inline toggle both need at least two headings; without
    // them, reserve no rail column so the article is not pushed off-centre.
    const showToc = post.toc && post.headings.length >= 2;

    return (
        <>
            <ReadingProgress />

            <div className="container-page max-w-[64rem] pt-10 sm:pt-14">
                {/*
          The rail needs a second column: `container-page` is capped at 64rem, so
          from lg up the article keeps almost its full measure next to a 12rem
          rail, and below lg the rail is not laid out at all (the inline toggle
          takes over) instead of leaving an empty grid row. Articles without a
          table of contents keep the single column.
        */}
                <div
                    className={cn(
                        'grid gap-10',
                        showToc && 'lg:grid-cols-[12rem_minmax(0,1fr)]',
                    )}
                >
                    {showToc ? (
                        <div className="hidden lg:block">
                            <TableOfContents
                                headings={post.headings}
                                variant="sidebar"
                            />
                        </div>
                    ) : null}

                    <div className="min-w-0">
                        <div className="article-shell">
                            <nav
                                aria-label="面包屑"
                                className="mb-6 text-[0.72rem] text-fg-subtle"
                            >
                                <ol className="flex items-center gap-1.5">
                                    <li>
                                        <Link
                                            href="/"
                                            className="hover:text-fg-muted"
                                        >
                                            首页
                                        </Link>
                                    </li>
                                    <li aria-hidden="true">/</li>
                                    <li>
                                        <Link
                                            href="/posts"
                                            className="hover:text-fg-muted"
                                        >
                                            文章
                                        </Link>
                                    </li>
                                </ol>
                            </nav>

                            <ArticleHeader post={post} />

                            {showToc ? (
                                <div className="mb-8 lg:hidden">
                                    <TableOfContents
                                        headings={post.headings}
                                        variant="inline"
                                    />
                                </div>
                            ) : null}
                        </div>

                        <div className="article-shell" data-reading-content>
                            <ArticleGallery>
                                {annotationsEnabled ? (
                                    <AnnotationLayer
                                        articleSlug={post.slug}
                                        contentHash={post.contentHash}
                                    >
                                        {body}
                                    </AnnotationLayer>
                                ) : (
                                    body
                                )}
                            </ArticleGallery>
                        </div>

                        <CodeEnhancer />

                        {/* ------------------------------------------------------------- footer */}
                        <div className="article-shell mt-14">
                            <div className="hairline mb-8" />

                            <div className="flex flex-wrap items-center justify-between gap-3 text-[0.78rem] text-fg-subtle">
                                <p>
                                    最后更新于{' '}
                                    <time
                                        dateTime={post.updatedAt ?? post.date}
                                    >
                                        {formatDate(
                                            post.updatedAt ?? post.date,
                                        )}
                                    </time>
                                </p>
                                <p className="font-mono text-[0.7rem]">
                                    hash {post.contentHash}
                                </p>
                            </div>

                            <nav
                                className="mt-8 grid gap-3 sm:grid-cols-2"
                                aria-label="相邻文章"
                            >
                                {newer ? (
                                    <Link
                                        href={`/posts/${newer.slug}`}
                                        className="group rounded-lg border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                                    >
                                        <span className="flex items-center gap-1.5 text-[0.7rem] text-fg-subtle">
                                            <ArrowLeftIcon className="size-3" />{' '}
                                            更新的一篇
                                        </span>
                                        <span className="mt-1.5 block text-[0.9rem] font-medium text-fg group-hover:text-accent">
                                            {newer.title}
                                        </span>
                                    </Link>
                                ) : (
                                    <span />
                                )}
                                {older ? (
                                    <Link
                                        href={`/posts/${older.slug}`}
                                        className="group rounded-lg border border-line bg-surface p-4 text-right transition-colors hover:border-line-strong sm:col-start-2"
                                    >
                                        <span className="flex items-center justify-end gap-1.5 text-[0.7rem] text-fg-subtle">
                                            更早的一篇{' '}
                                            <ArrowRightIcon className="size-3" />
                                        </span>
                                        <span className="mt-1.5 block text-[0.9rem] font-medium text-fg group-hover:text-accent">
                                            {older.title}
                                        </span>
                                    </Link>
                                ) : null}
                            </nav>
                        </div>

                        {related.length > 0 ? (
                            <section className="article-shell mt-16">
                                <h2 className="mb-4 text-[0.95rem] font-semibold text-fg">
                                    相关文章
                                </h2>
                                <PostList posts={related} />
                            </section>
                        ) : null}

                        {site.features.comments && !post.draft ? (
                            <ArticleComments articleSlug={post.slug} />
                        ) : null}
                    </div>
                </div>
            </div>

            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify(breadcrumbs),
                }}
            />
        </>
    );
}
