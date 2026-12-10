import type { Metadata } from "next";

import { DatabaseIcon, ExternalLinkIcon, MessageSquareIcon, SlidersHorizontalIcon } from "lucide-react";

import { getAllPages, getDraftPosts, getPublishedPosts, getSite, getTags } from "@/content";
import { getSiteUrl } from "@/content/url";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminAccessNotice } from "@/features/dashboard/components/access-notice";
import { PageHeading } from "@/features/dashboard/components/page-heading";
import { resolveAdminAccess } from "@/features/dashboard/lib/admin-context";
import { formatNumber } from "@/features/dashboard/lib/format";
import {
  contentOverview,
  discussionsUrl,
  featureRows,
  giscusStatus,
  migrationSummary,
  presenceLabel,
} from "@/features/dashboard/lib/operations";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "设置 · 社区管理" };

/** Presence-only check — the values themselves are never rendered. */
function giscusRepo(): string | null {
  const repo = process.env.NEXT_PUBLIC_GISCUS_REPO ?? "";
  return repo.trim() === "" ? null : repo.trim();
}

function isGiscusConfigured(): boolean {
  return Boolean(
    giscusRepo() !== null &&
      (process.env.NEXT_PUBLIC_GISCUS_REPO_ID ?? "") !== "" &&
      (process.env.NEXT_PUBLIC_GISCUS_CATEGORY_ID ?? "") !== "",
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-6">
      <dt className="shrink-0 text-[0.8rem] text-fg-subtle sm:w-44">{label}</dt>
      <dd className="min-w-0 flex-1 text-[0.85rem] text-fg">{children}</dd>
    </div>
  );
}

export default async function AdminSettingsPage() {
  const access = await resolveAdminAccess();
  if (access.status !== "ok") return <AdminAccessNotice access={access} />;

  const site = getSite();
  const features = featureRows(site.features);
  const migrations = migrationSummary();
  const content = contentOverview({
    publishedPosts: getPublishedPosts().map((post) => ({ date: post.date })),
    draftCount: getDraftPosts().length,
    pageCount: getAllPages().length,
    tagCount: getTags().length,
  });
  const giscus = giscusStatus(isGiscusConfigured());
  const repo = giscusRepo();
  const discussions = discussionsUrl(repo);
  const siteUrl = (access.env.SITE_URL ?? "").trim() || getSiteUrl();

  return (
    <div className="flex flex-col gap-5">
      <PageHeading title="设置" />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card variant="solid" padding="none">
          <CardHeader className="gap-1 border-b border-line p-5">
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontalIcon className="size-4 text-fg-subtle" />
              功能开关
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <dl>
              {features.map((feature) => (
                <InfoRow key={feature.key} label={feature.label}>
                  <Badge variant={feature.enabled ? "success" : "soft"}>
                    {feature.enabled ? "已启用" : "已关闭"}
                  </Badge>
                </InfoRow>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card variant="solid" padding="none">
          <CardHeader className="gap-1 border-b border-line p-5">
            <CardTitle className="flex items-center gap-2">
              <DatabaseIcon className="size-4 text-fg-subtle" />
              运行环境
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <dl>
              <InfoRow label="站点地址（SITE_URL）">
                <code className="break-all font-mono text-[0.78rem]">{siteUrl}</code>
              </InfoRow>
              <InfoRow label="D1 数据库">
                <Badge variant="success">已连接</Badge>
              </InfoRow>
              <InfoRow label="数据库迁移">
                <span className="tabular-nums">{formatNumber(migrations.count)} 个</span>
                <span className="ml-2 text-[0.78rem] text-fg-subtle">
                  最新 {migrations.latest}
                </span>
              </InfoRow>
              <InfoRow label="会话密钥（SESSION_SECRET）">
                <Badge variant={access.env.SESSION_SECRET ? "success" : "warning"}>
                  {presenceLabel(Boolean(access.env.SESSION_SECRET))}
                </Badge>
              </InfoRow>
              <InfoRow label="管理员名单（ADMIN_GITHUB_LOGINS）">
                <Badge variant={access.env.ADMIN_GITHUB_LOGINS ? "success" : "soft"}>
                  {presenceLabel(Boolean(access.env.ADMIN_GITHUB_LOGINS))}
                </Badge>
              </InfoRow>
            </dl>
          </CardContent>
        </Card>

        <Card variant="solid" padding="none">
          <CardHeader className="gap-1 border-b border-line p-5">
            <CardTitle className="flex items-center gap-2">
              <MessageSquareIcon className="size-4 text-fg-subtle" />
              文章评论
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 p-5">
            <dl>
              <InfoRow label="Giscus 配置">
                <Badge variant={giscus.configured ? "success" : "soft"}>{giscus.label}</Badge>
              </InfoRow>
            </dl>
            {discussions !== null ? (
              <Button variant="secondary" size="sm" asChild className="w-fit gap-1.5">
                <a href={discussions} target="_blank" rel="noreferrer noopener">
                  <ExternalLinkIcon className="size-3.5" />
                  在 GitHub Discussions 中审核评论
                </a>
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card variant="solid" padding="none">
          <CardHeader className="gap-1 border-b border-line p-5">
            <CardTitle>内容索引</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <dl>
              <InfoRow label="已发布文章">
                <span className="tabular-nums">{formatNumber(content.published)} 篇</span>
              </InfoRow>
              <InfoRow label="草稿">
                <span className="tabular-nums">{formatNumber(content.drafts)} 篇</span>
              </InfoRow>
              <InfoRow label="标签">
                <span className="tabular-nums">{formatNumber(content.tags)} 个</span>
              </InfoRow>
              <InfoRow label="独立页面">
                <span className="tabular-nums">{formatNumber(content.pages)} 个</span>
              </InfoRow>
              <InfoRow label="最近发布">
                {content.latestPublished === null ? (
                  <span className="text-fg-subtle">暂无</span>
                ) : (
                  <time dateTime={content.latestPublished}>{content.latestPublished}</time>
                )}
              </InfoRow>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
