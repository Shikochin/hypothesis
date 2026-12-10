import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PostList } from "@/components/article/post-list";
import { PageHeader } from "@/components/layout/page-header";
import { getCategories, getPostsByCategory } from "@/content";
import { decodeTermParam, toTermSlug } from "@/content/terms";
import { buildMetadata } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return getCategories().map((category) => ({ category: category.slug }));
}

function findCategory(slug: string) {
  return getCategories().find((category) => category.slug === toTermSlug(decodeTermParam(slug)));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const found = findCategory(category);
  if (!found) return {};
  const posts = getPostsByCategory(found.slug);
  return buildMetadata({
    title: found.name,
    description: `分类「${found.name}」下的 ${posts.length} 篇文章。`,
    path: `/categories/${encodeURIComponent(found.slug)}`,
  });
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const found = findCategory(category);
  if (!found) notFound();
  const posts = getPostsByCategory(found.slug);

  return (
    <div className="container-page">
      <PageHeader eyebrow="Category" title={found.name} description={`${posts.length} 篇文章。`} />
      <PostList posts={posts} />
    </div>
  );
}
