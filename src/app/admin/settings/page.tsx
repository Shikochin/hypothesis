import type { Metadata } from "next";
import Link from "next/link";

import { DatabaseIcon, ExternalLinkIcon, MessageSquareIcon, SlidersHorizontalIcon } from "lucide-react";

import { getAllPages, getDraftPosts, getPublishedPosts, getSite, getTags } from "@/content";
import { getSiteUrl } from "@/content/url";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminAccessNotice } from "@/features/dashboard/components/access-notice";
import { PageHeading } from "@/features/dashboard/components/page-heading";
import { resolveAdminAccess } from "@/features/dashboard/lib/admin-context";
import { formatNumber, formatTimestamp } from "@/features/dashboard/lib/format";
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

function InfoRow({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-6">
      <dt className="shrink-0 text-[0.8rem] text-fg-subtle sm:w-44">{label}</dt>
      <dd className="min-w-0 flex-1 text-[0.85rem] text-fg">
        {children}
        {hint !== undefined ? (
          <p className="mt-1 text-[0.75rem] leading-relaxed text-fg-subtle">{hint}</p>
        ) : null}
      </dd>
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
      <PageHeading
        title="设置"
        description="只读的运行与内容概况。社区管理台不修改文章、不写入 Git，文章内容始终在本地编辑器中维护。"
      />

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
                <InfoRow
                  key={feature.key}
                  label={feature.label}
                  hint={feature.description}
                >
                  <Badge variant={feature.enabled ? "success" : "soft"}>
                    {feature.enabled ? "已启用" : "已关闭"}
                  </Badge>
                </InfoRow>
              ))}
            </dl>
            <p className="mt-3 text-[0.75rem] leading-relaxed text-fg-subtle">
              开关来自 `content/config/site.yaml` 的 `site.features`，修改后需要重新构建内容索引。
            </p>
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
              <InfoRow
                label="D1 数据库"
                hint="绑定 `DB` 已解析，本页所有计数都来自它。"
              >
                <Badge variant="success">已连接</Badge>
              </InfoRow>
              <InfoRow
                label="数据库迁移"
                hint="Worker 无法在运行时列举迁移文件，这里显示随仓库发布的迁移清单。"
              >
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
                <p className="mt-1 text-[0.75rem] text-fg-subtle">
                  名单中的 GitHub 登录名会在登录时自动获得管理员角色；移除名单不会降级已存储的角色。
                </p>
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
            <p className="text-[0.85rem] leading-relaxed text-fg-muted">
              文章评论由 Giscus 管理，数据存放在 GitHub Discussions。社区管理台不提供第二套评论系统，也不缓存评论内容。
            </p>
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
            ) : (
              <p className="text-[0.78rem] leading-relaxed text-fg-subtle">
                未检测到可用的仓库配置，因此没有 Discussions 链接。请在构建时的环境变量中配置 Giscus 仓库。
              </p>
            )}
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
            <p className="mt-3 text-[0.75rem] leading-relaxed text-fg-subtle">
              内容统计来自构建期生成的索引（`npm run content:build`），与 D1 无关。
            </p>
          </CardContent>
        </Card>
      </div>

      <Card variant="solid" padding="lg" className="gap-2">
        <h2 className="text-[0.95rem] font-semibold text-fg">关于这个管理台</h2>
        <p className="max-w-3xl text-[0.85rem] leading-relaxed text-fg-muted">
          这里只处理社区数据：批注、评论、举报、账号与审计日志。文章本身存放在 Git 仓库中，由本地编辑器维护，
          管理台不会编辑文章、不会提交或推送任何代码。
        </p>
        <p className="text-[0.78rem] text-fg-subtle">
          最后一次渲染：<time dateTime={new Date().toISOString()}>{formatTimestamp(new Date().toISOString())}</time>
        </p>
      </Card>
    </div>
  );
}
