import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { getTags, getCategories } from "@/content";
import { termHref } from "@/content/terms";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "标签",
  description: "按标签浏览全部文章。",
  path: "/tags",
});

export default function TagsPage() {
  const tags = getTags();
  const categories = getCategories();
  const max = Math.max(...tags.map((tag) => tag.count), 1);

  return (
    <div className="container-page">
      <PageHeader
        eyebrow="Terms"
        title="标签"
        description={`${tags.length} 个标签，${categories.length} 个分类。标签描述主题，分类描述写作方向。`}
      />

      <div className="flex flex-wrap gap-2.5">
        {tags.map((tag) => {
          const weight = tag.count / max;
          return (
            <Link key={tag.slug} href={termHref("tags", tag.name)}>
              <Badge
                variant={weight > 0.66 ? "accent" : "soft"}
                className="px-3.5 py-1.5 text-[0.82rem] transition-transform hover:-translate-y-0.5"
              >
                #{tag.name}
                <span className="ml-1.5 font-mono text-[0.65rem] opacity-70">{tag.count}</span>
              </Badge>
            </Link>
          );
        })}
      </div>

      <h2 className="mt-14 mb-4 text-[1.05rem] font-semibold tracking-tight">分类</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <Link
            key={category.slug}
            href={termHref("categories", category.name)}
            className="group flex items-center justify-between rounded-lg border border-line bg-surface p-4 transition-colors hover:border-line-strong"
          >
            <span className="text-[0.92rem] font-medium text-fg group-hover:text-accent">
              {category.name}
            </span>
            <span className="font-mono text-[0.72rem] text-fg-subtle">{category.count}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
