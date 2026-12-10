/**
 * Read-only operational facts for `/admin/settings`.
 *
 * Everything here is either static build metadata (the migrations that ship with
 * this checkout) or a boolean derived from configuration. No secret values are
 * ever returned — only whether a piece of configuration is present.
 */

import type { SiteConfig } from "@/content/types";

/**
 * Migrations committed under `migrations/`, in apply order.
 *
 * D1 runs `migrations_dir` files in filename order and there is no runtime API
 * to list them from a Worker (no filesystem), so the count shown in the
 * dashboard is this list. Keep it in sync when a migration is added.
 */
export const KNOWN_D1_MIGRATIONS = ["0001_init.sql"] as const;

export type MigrationSummary = {
  count: number;
  latest: string;
};

export function migrationSummary(): MigrationSummary {
  const count = KNOWN_D1_MIGRATIONS.length;
  return {
    count,
    latest: KNOWN_D1_MIGRATIONS[count - 1] ?? "无",
  };
}

export type FeatureRow = {
  key: keyof SiteConfig["features"];
  label: string;
  description: string;
  enabled: boolean;
};

const FEATURE_COPY: Record<
  keyof SiteConfig["features"],
  { label: string; description: string }
> = {
  annotations: {
    label: "文内批注",
    description: "读者可以在文章中选择文字并留下批注与讨论。",
  },
  comments: {
    label: "文章评论",
    description: "由 Giscus 提供，数据存放在 GitHub Discussions。",
  },
};

/** `site.features` as display rows, in a stable order. */
export function featureRows(features: SiteConfig["features"]): FeatureRow[] {
  return (Object.keys(FEATURE_COPY) as Array<keyof SiteConfig["features"]>).map((key) => ({
    key,
    label: FEATURE_COPY[key].label,
    description: FEATURE_COPY[key].description,
    enabled: features[key],
  }));
}

export type GiscusStatus = {
  configured: boolean;
  label: string;
};

/** Presence-only summary: the dashboard never prints repository/category ids. */
export function giscusStatus(configured: boolean): GiscusStatus {
  return { configured, label: configured ? "已配置" : "未配置" };
}

const REPO_PATTERN = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

/**
 * `https://github.com/<owner>/<repo>/discussions` for a configured Giscus repo.
 * Returns `null` when the value is missing or not a repository slug, so the UI
 * can omit the link instead of rendering a dead one.
 */
export function discussionsUrl(repo: string | null | undefined): string | null {
  if (repo === null || repo === undefined) return null;
  const value = repo.trim();
  if (!REPO_PATTERN.test(value)) return null;
  return `https://github.com/${value}/discussions`;
}

/** `已配置` / `未配置` for an optional secret or env var. */
export function presenceLabel(present: boolean): string {
  return present ? "已配置" : "未配置";
}

/** Content index counters shown next to the D1 numbers. */
export type ContentOverview = {
  published: number;
  drafts: number;
  pages: number;
  tags: number;
  latestPublished: string | null;
};

export function contentOverview(input: {
  publishedPosts: ReadonlyArray<{ date: string }>;
  draftCount: number;
  pageCount: number;
  tagCount: number;
}): ContentOverview {
  const latest = input.publishedPosts.reduce<string | null>((current, post) => {
    if (post.date === "") return current;
    if (current === null) return post.date;
    return post.date > current ? post.date : current;
  }, null);
  return {
    published: input.publishedPosts.length,
    drafts: input.draftCount,
    pages: input.pageCount,
    tags: input.tagCount,
    latestPublished: latest,
  };
}
