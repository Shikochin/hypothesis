/**
 * Runtime content API.
 *
 * Everything here reads from the build-time generated index
 * (`src/content/generated`, produced by `scripts/build-content.ts`), never from
 * the filesystem. That keeps the Cloudflare Worker free of IO for article data.
 */
import { githubActivity } from "@/content/generated/github";
import { pages, pagesBySlug, pageLoaders } from "@/content/generated/pages";
import { portfolioConfig } from "@/content/generated/portfolio";
import { posts, postsBySlug, postLoaders } from "@/content/generated/posts";
import { siteConfig } from "@/content/generated/site";
import { toTermSlug } from "@/content/terms";
export { absoluteUrl, getSiteUrl } from "@/content/url";
import type {
  ArchiveYear,
  CategorySummary,
  GitHubActivity,
  MdxModule,
  PageMeta,
  PortfolioConfig,
  PostMeta,
  SiteConfig,
  TagSummary,
} from "@/content/types";

export const site: SiteConfig = siteConfig;
export const portfolio: PortfolioConfig = portfolioConfig;
export const github: GitHubActivity | null = githubActivity;

export function getSite(): SiteConfig {
  return siteConfig;
}

export function getAllPosts(): PostMeta[] {
  return posts;
}

export function getPublishedPosts(): PostMeta[] {
  return posts.filter((post) => !post.draft);
}

export function getDraftPosts(): PostMeta[] {
  return posts.filter((post) => post.draft);
}

export function getFeaturedPosts(limit = 3): PostMeta[] {
  return getPublishedPosts()
    .filter((post) => post.featured)
    .slice(0, limit);
}

export function getPostBySlug(slug: string): PostMeta | undefined {
  return postsBySlug[slug];
}

export function getPostSlugs(): string[] {
  return posts.map((post) => post.slug);
}

export async function loadPostModule(slug: string): Promise<MdxModule | undefined> {
  const loader = postLoaders[slug];
  return loader ? loader() : undefined;
}

export function getAllPages(): PageMeta[] {
  return pages;
}

export function getPageBySlug(slug: string): PageMeta | undefined {
  return pagesBySlug[slug];
}

export async function loadPageModule(slug: string): Promise<MdxModule | undefined> {
  const loader = pageLoaders[slug];
  return loader ? loader() : undefined;
}

function summarise(values: string[]): TagSummary[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, slug: toTermSlug(name), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
}

export function getTags(): TagSummary[] {
  return summarise(getPublishedPosts().flatMap((post) => post.tags));
}

export function getCategories(): CategorySummary[] {
  return summarise(getPublishedPosts().flatMap((post) => post.categories));
}

export function getPostsByTag(tagSlug: string): PostMeta[] {
  return getPublishedPosts().filter((post) =>
    post.tags.some((tag) => toTermSlug(tag) === tagSlug),
  );
}

export function getPostsByCategory(categorySlug: string): PostMeta[] {
  return getPublishedPosts().filter((post) =>
    post.categories.some((category) => toTermSlug(category) === categorySlug),
  );
}

export function getArchive(): ArchiveYear[] {
  const byYear = new Map<number, PostMeta[]>();
  for (const post of getPublishedPosts()) {
    const year = Number(post.date.slice(0, 4));
    const bucket = byYear.get(year) ?? [];
    bucket.push(post);
    byYear.set(year, bucket);
  }
  return [...byYear.entries()]
    .map(([year, yearPosts]) => ({ year, posts: yearPosts }))
    .sort((a, b) => b.year - a.year);
}

export function getAdjacentPosts(slug: string): {
  newer?: PostMeta;
  older?: PostMeta;
} {
  const ordered = getPublishedPosts();
  const index = ordered.findIndex((post) => post.slug === slug);
  if (index === -1) return {};
  const newer = index > 0 ? ordered[index - 1] : undefined;
  const older = index < ordered.length - 1 ? ordered[index + 1] : undefined;
  return { newer, older };
}

export function getRelatedPosts(slug: string, limit = 2): PostMeta[] {
  const current = getPostBySlug(slug);
  if (!current) return [];
  const currentTags = new Set(current.tags);
  return getPublishedPosts()
    .filter((post) => post.slug !== slug)
    .map((post) => {
      const shared = post.tags.filter((tag) => currentTags.has(tag)).length;
      const sameCategory = post.categories.some((category) => current.categories.includes(category))
        ? 1
        : 0;
      return { post, score: shared * 2 + sameCategory };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date))
    .slice(0, limit)
    .map((entry) => entry.post);
}
