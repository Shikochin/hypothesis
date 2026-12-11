import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { CodeEnhancer } from '@/components/article/code-enhancer';
import { mdxComponents } from '@/components/article/mdx-components';
import { Reveal } from '@/components/layout/reveal';
import { getAllPages, getPageBySlug, loadPageModule } from '@/content';
import { formatDate } from '@/lib/format';
import { pageMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
    return getAllPages().map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const page = getPageBySlug(slug);
    if (!page) return {};
    return pageMetadata(page);
}

export default async function ContentPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const page = getPageBySlug(slug);
    if (!page) notFound();

    const module = await loadPageModule(slug);
    if (!module) notFound();
    const Content = module.default;

    return (
        <div className="container-page">
            <div className="article-shell pt-14 sm:pt-20">
                <Reveal>
                    <header className="mb-10">
                        <p className="eyebrow">Page</p>
                        <h1 className="mt-3 text-[2rem] font-semibold leading-tight tracking-tight text-fg sm:text-[2.4rem]">
                            {page.title}
                        </h1>
                        {page.description ? (
                            <p className="mt-3 text-[0.95rem] leading-relaxed text-fg-muted">
                                {page.description}
                            </p>
                        ) : null}
                        {page.updatedAt ? (
                            <p className="mt-4 text-[0.72rem] text-fg-subtle">
                                更新于{' '}
                                <time dateTime={page.updatedAt}>
                                    {formatDate(page.updatedAt)}
                                </time>
                            </p>
                        ) : null}
                    </header>
                </Reveal>

                <div className="article-prose">
                    <Content components={mdxComponents} />
                </div>
                <CodeEnhancer />
            </div>
        </div>
    );
}
