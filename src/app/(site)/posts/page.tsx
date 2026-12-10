import type { Metadata } from "next";
import Link from "next/link";

import { PostList } from "@/components/article/post-list";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { getCategories, getPublishedPosts, getTags, site } from "@/content";
import { termHref } from "@/content/terms";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "文章",
  description: `全部文章，按发布时间倒序。${site.description}`,
  path: "/posts",
});

export default function PostsPage() {
  const posts = getPublishedPosts();
  const categories = getCategories();
  const tags = getTags().slice(0, 10);

  return (
    <div className="container-page">
      <PageHeader
        eyebrow="Archive of writing"
        title="文章"
        description={`${posts.length} 篇文章，按发布时间倒序排列。每一篇都来自仓库里的一个 MDX 文件。`}
      />

      <div className="mb-10 flex flex-wrap items-center gap-2">
        {categories.map((category) => (
          <Link key={category.slug} href={termHref("categories", category.name)}>
            <Badge variant="accent" className="px-3 py-1 text-[0.75rem]">
              {category.name}
              <span className="ml-1 font-mono text-[0.62rem] opacity-70">{category.count}</span>
            </Badge>
          </Link>
        ))}
        {tags.map((tag) => (
          <Link key={tag.slug} href={termHref("tags", tag.name)}>
            <Badge variant="soft" className="px-2.5 py-1 text-[0.72rem]">
              #{tag.name}
            </Badge>
          </Link>
        ))}
      </div>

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
