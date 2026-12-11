import type { Metadata } from 'next';
import Link from '@/components/layout/link';

import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { getTags } from '@/content';
import { termHref } from '@/content/terms';
import { buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
    title: '标签',
    description: '按标签浏览全部文章。',
    path: '/tags',
});

export default function TagsPage() {
    const tags = getTags();
    const max = Math.max(...tags.map((tag) => tag.count), 1);

    return (
        <div className="container-page">
            <PageHeader
                eyebrow="Tags"
                title="标签"
                description={`${tags.length} 个标签。`}
            />

            <div className="flex flex-wrap gap-2.5">
                {tags.map((tag) => {
                    const weight = tag.count / max;
                    return (
                        <Link key={tag.slug} href={termHref(tag.name)}>
                            <Badge
                                variant={weight > 0.66 ? 'accent' : 'soft'}
                                className="px-3.5 py-1.5 text-[0.82rem] transition-transform hover:-translate-y-0.5"
                            >
                                #{tag.name}
                                <span className="ml-1.5 font-mono text-[0.65rem] opacity-70">
                                    {tag.count}
                                </span>
                            </Badge>
                        </Link>
                    );
                })}
            </div>
        </div>
    );
}
