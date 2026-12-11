import type { Metadata } from 'next';
import Link from '@/components/layout/link';

import {
    ActivityIcon,
    FlagIcon,
    FileTextIcon,
    MessageSquareIcon,
    MessageSquareTextIcon,
    UsersIcon,
} from 'lucide-react';

import {
    getAllPages,
    getDraftPosts,
    getPublishedPosts,
    getTags,
} from '@/content';
import type { AdminActivityDto } from '@/server/api/types';
import type {
    AnnotationDto,
    AnnotationReportDto,
} from '@/features/annotations/types';
import {
    toActivityDto,
    toAnnotationDto,
    toReportDto,
} from '@/server/database/mappers';
import {
    countAnnotationsByStatus,
    countAnnotationsSince,
    listRecentAnnotations,
} from '@/server/database/repositories/annotations';
import {
    countCommentsByStatus,
    countCommentsSince,
} from '@/server/database/repositories/comments';
import {
    countReportsByStatus,
    listReports,
} from '@/server/database/repositories/reports';
import { countUsers } from '@/server/database/repositories/users';
import {
    countActivity,
    listActivity,
} from '@/server/database/repositories/activity';
import type { D1Database } from '@/server/database/d1';
import type { SessionUser } from '@/features/annotations/types';

import { AdminAccessNotice } from '@/features/dashboard/components/access-notice';
import {
    ActivityActionBadge,
    AnnotationStatusBadge,
    ReportStatusBadge,
} from '@/features/dashboard/components/status-badge';
import {
    EmptyState,
    ErrorCard,
} from '@/features/dashboard/components/empty-state';
import { PageHeading } from '@/features/dashboard/components/page-heading';
import { StatCard, StatGrid } from '@/features/dashboard/components/stat-card';
import { resolveAdminAccess } from '@/features/dashboard/lib/admin-context';
import {
    reportReasonLabel,
    reportTargetTypeLabel,
} from '@/features/dashboard/lib/status';
import { activityTargetHref } from '@/features/dashboard/lib/links';
import {
    contentOverview,
    type ContentOverview,
} from '@/features/dashboard/lib/operations';
import {
    excerpt,
    formatNumber,
    formatRelativeTime,
    formatTimestamp,
} from '@/features/dashboard/lib/format';
import { attempt } from '@/features/dashboard/lib/result';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '概览 · 社区管理' };

const RECENT_ANNOTATION_LIMIT = 6;
const RECENT_REPORT_LIMIT = 5;
const RECENT_ACTIVITY_LIMIT = 6;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

type Overview = {
    annotations: Awaited<ReturnType<typeof countAnnotationsByStatus>> & {
        last7Days: number;
    };
    comments: Awaited<ReturnType<typeof countCommentsByStatus>> & {
        last7Days: number;
    };
    users: Awaited<ReturnType<typeof countUsers>>;
    reports: Awaited<ReturnType<typeof countReportsByStatus>>;
    activityTotal: number;
    recentAnnotations: AnnotationDto[];
    recentReports: AnnotationReportDto[];
    recentActivity: AdminActivityDto[];
};

async function loadOverview(
    db: D1Database,
    viewer: SessionUser,
): Promise<Overview> {
    const since = new Date(Date.now() - SEVEN_DAYS_MS).toISOString();
    const [
        annotations,
        comments,
        users,
        reports,
        annotationsRecent,
        commentsRecent,
        activityTotal,
        recentAnnotations,
        recentReports,
        recentActivity,
    ] = await Promise.all([
        countAnnotationsByStatus(db),
        countCommentsByStatus(db),
        countUsers(db),
        countReportsByStatus(db),
        countAnnotationsSince(db, since),
        countCommentsSince(db, since),
        countActivity(db),
        listRecentAnnotations(db, RECENT_ANNOTATION_LIMIT),
        listReports(db, {
            status: 'open',
            page: 1,
            pageSize: RECENT_REPORT_LIMIT,
        }),
        listActivity(db, { page: 1, pageSize: RECENT_ACTIVITY_LIMIT }),
    ]);

    return {
        annotations: { ...annotations, last7Days: annotationsRecent },
        comments: { ...comments, last7Days: commentsRecent },
        users,
        reports,
        activityTotal,
        recentAnnotations: recentAnnotations.map((row) =>
            toAnnotationDto(row, viewer),
        ),
        recentReports: recentReports.rows.map(toReportDto),
        recentActivity: recentActivity.rows.map(toActivityDto),
    };
}

function contentStats(): ContentOverview {
    return contentOverview({
        publishedPosts: getPublishedPosts().map((post) => ({
            date: post.date,
        })),
        draftCount: getDraftPosts().length,
        pageCount: getAllPages().length,
        tagCount: getTags().length,
    });
}

export default async function AdminOverviewPage() {
    const access = await resolveAdminAccess();
    if (access.status !== 'ok') return <AdminAccessNotice access={access} />;

    const content = contentStats();
    const overview = await attempt(() =>
        loadOverview(access.db, access.viewer),
    );
    const now = Date.now();

    return (
        <div className="flex flex-col gap-6">
            <PageHeading title="概览" />

            {overview.ok ? (
                <StatGrid>
                    <StatCard
                        label="已发布文章"
                        value={content.published}
                        hint={`内容索引：${formatNumber(content.drafts)} 篇草稿 · ${formatNumber(content.pages)} 个页面`}
                        icon={FileTextIcon}
                        href="/posts"
                    />
                    <StatCard
                        label="批注总数"
                        value={overview.data.annotations.total}
                        hint={`正常 ${formatNumber(overview.data.annotations.active)} · 已隐藏 ${formatNumber(overview.data.annotations.hidden)} · 定位失效 ${formatNumber(overview.data.annotations.orphaned)}`}
                        icon={MessageSquareTextIcon}
                        tone="accent"
                        href="/admin/annotations"
                    />
                    <StatCard
                        label="注册用户"
                        value={overview.data.users.total}
                        hint={`管理员 ${formatNumber(overview.data.users.admins)} · 已封禁 ${formatNumber(overview.data.users.banned)}`}
                        icon={UsersIcon}
                        href="/admin/users"
                    />
                    <StatCard
                        label="待处理举报"
                        value={overview.data.reports.open}
                        hint={`已处理 ${formatNumber(overview.data.reports.resolved)} · 已驳回 ${formatNumber(overview.data.reports.dismissed)}`}
                        icon={FlagIcon}
                        tone={
                            overview.data.reports.open > 0
                                ? 'warning'
                                : 'success'
                        }
                        href="/admin/reports"
                    />
                </StatGrid>
            ) : (
                <ErrorCard
                    title="无法读取社区统计"
                    message={overview.message}
                    hint="内容索引中的文章数量仍然可用（见上方卡片与下方内容区块）。"
                />
            )}

            {overview.ok ? (
                <StatGrid>
                    <StatCard
                        label="评论总数"
                        value={overview.data.comments.total}
                        hint={`正常 ${formatNumber(overview.data.comments.active)} · 已隐藏 ${formatNumber(overview.data.comments.hidden)} · 已删除 ${formatNumber(overview.data.comments.deleted)}`}
                        icon={MessageSquareIcon}
                    />
                    <StatCard
                        label="近 7 天新增批注"
                        value={overview.data.annotations.last7Days}
                        hint={`近 7 天新增评论 ${formatNumber(overview.data.comments.last7Days)} 条`}
                        icon={ActivityIcon}
                        tone="accent"
                    />
                    <StatCard
                        label="审计日志条目"
                        value={overview.data.activityTotal}
                        hint="隐藏、删除、封禁等管理动作都会记录"
                        icon={ActivityIcon}
                        href="/admin/activity"
                    />
                    <StatCard
                        label="内容标签"
                        value={content.tags}
                        hint={
                            content.latestPublished === null
                                ? '内容索引中还没有已发布文章'
                                : `最近一篇发布于 ${content.latestPublished}`
                        }
                        icon={FileTextIcon}
                        href="/tags"
                    />
                </StatGrid>
            ) : null}

            {overview.ok ? (
                <div className="grid gap-4 xl:grid-cols-2">
                    <section
                        aria-labelledby="recent-annotations-heading"
                        className="flex flex-col gap-3"
                    >
                        <div className="flex items-baseline justify-between gap-3">
                            <h2
                                id="recent-annotations-heading"
                                className="text-[1rem] font-semibold text-fg"
                            >
                                最近批注
                            </h2>
                            <Link
                                href="/admin/annotations"
                                className="text-[0.8rem] text-accent underline-offset-4 hover:underline"
                            >
                                查看全部
                            </Link>
                        </div>
                        {overview.data.recentAnnotations.length === 0 ? (
                            <EmptyState
                                title="还没有批注"
                                icon={MessageSquareTextIcon}
                            />
                        ) : (
                            <ul className="flex flex-col gap-2">
                                {overview.data.recentAnnotations.map(
                                    (annotation) => (
                                        <li key={annotation.id}>
                                            <Link
                                                href={`/admin/annotations/${annotation.id}`}
                                                className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent/40"
                                            >
                                                <p className="line-clamp-2 text-[0.85rem] leading-relaxed text-fg">
                                                    {excerpt(
                                                        annotation.selectedText,
                                                        160,
                                                    )}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-2 text-[0.72rem] text-fg-subtle">
                                                    <AnnotationStatusBadge
                                                        status={
                                                            annotation.status
                                                        }
                                                    />
                                                    <span className="truncate">
                                                        {annotation.author
                                                            .displayName ||
                                                            annotation.author
                                                                .username}
                                                    </span>
                                                    <span aria-hidden="true">
                                                        ·
                                                    </span>
                                                    <span>
                                                        {annotation.articleSlug}
                                                    </span>
                                                    <span aria-hidden="true">
                                                        ·
                                                    </span>
                                                    <time
                                                        dateTime={
                                                            annotation.createdAt
                                                        }
                                                        title={formatTimestamp(
                                                            annotation.createdAt,
                                                        )}
                                                    >
                                                        {formatRelativeTime(
                                                            annotation.createdAt,
                                                            now,
                                                        )}
                                                    </time>
                                                    <span aria-hidden="true">
                                                        ·
                                                    </span>
                                                    <span>
                                                        {formatNumber(
                                                            annotation.commentCount,
                                                        )}{' '}
                                                        条评论
                                                    </span>
                                                </div>
                                            </Link>
                                        </li>
                                    ),
                                )}
                            </ul>
                        )}
                    </section>

                    <section
                        aria-labelledby="recent-reports-heading"
                        className="flex flex-col gap-3"
                    >
                        <div className="flex items-baseline justify-between gap-3">
                            <h2
                                id="recent-reports-heading"
                                className="text-[1rem] font-semibold text-fg"
                            >
                                待处理举报
                            </h2>
                            <Link
                                href="/admin/reports"
                                className="text-[0.8rem] text-accent underline-offset-4 hover:underline"
                            >
                                打开举报队列
                            </Link>
                        </div>
                        {overview.data.recentReports.length === 0 ? (
                            <EmptyState title="举报队列为空" icon={FlagIcon} />
                        ) : (
                            <ul className="flex flex-col gap-2">
                                {overview.data.recentReports.map((report) => (
                                    <li key={report.id}>
                                        <Link
                                            href="/admin/reports"
                                            className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent/40"
                                        >
                                            <div className="flex flex-wrap items-center gap-2 text-[0.72rem] text-fg-subtle">
                                                <ReportStatusBadge
                                                    status={report.status}
                                                />
                                                <span>
                                                    {reportTargetTypeLabel(
                                                        report.targetType,
                                                    )}
                                                </span>
                                                <span aria-hidden="true">
                                                    ·
                                                </span>
                                                <span>
                                                    {reportReasonLabel(
                                                        report.reason,
                                                    )}
                                                </span>
                                                <span aria-hidden="true">
                                                    ·
                                                </span>
                                                <span>
                                                    举报人{' '}
                                                    {report.reporter
                                                        .displayName ||
                                                        report.reporter
                                                            .username}
                                                </span>
                                                <span aria-hidden="true">
                                                    ·
                                                </span>
                                                <time
                                                    dateTime={report.createdAt}
                                                    title={formatTimestamp(
                                                        report.createdAt,
                                                    )}
                                                >
                                                    {formatRelativeTime(
                                                        report.createdAt,
                                                        now,
                                                    )}
                                                </time>
                                            </div>
                                            <p className="line-clamp-2 text-[0.82rem] leading-relaxed text-fg-muted">
                                                {report.target === null ||
                                                report.target.excerpt === ''
                                                    ? '（被举报内容已不存在）'
                                                    : report.target.excerpt}
                                            </p>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            ) : null}

            {overview.ok ? (
                <section
                    aria-labelledby="recent-activity-heading"
                    className="flex flex-col gap-3"
                >
                    <div className="flex items-baseline justify-between gap-3">
                        <h2
                            id="recent-activity-heading"
                            className="text-[1rem] font-semibold text-fg"
                        >
                            最近动态
                        </h2>
                        <Link
                            href="/admin/activity"
                            className="text-[0.8rem] text-accent underline-offset-4 hover:underline"
                        >
                            查看审计日志
                        </Link>
                    </div>
                    {overview.data.recentActivity.length === 0 ? (
                        <EmptyState title="还没有记录" icon={ActivityIcon} />
                    ) : (
                        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
                            {overview.data.recentActivity.map((entry) => {
                                const href = activityTargetHref(
                                    entry.targetType,
                                    entry.targetId,
                                );
                                const body = (
                                    <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                                        <ActivityActionBadge
                                            action={entry.action}
                                            targetType={entry.targetType}
                                        />
                                        <span className="text-[0.8rem] text-fg-muted">
                                            {entry.actor === null
                                                ? '系统'
                                                : entry.actor.displayName ||
                                                  entry.actor.username}
                                        </span>
                                        <time
                                            dateTime={entry.createdAt}
                                            title={formatTimestamp(
                                                entry.createdAt,
                                            )}
                                            className="ml-auto text-[0.75rem] text-fg-subtle"
                                        >
                                            {formatRelativeTime(
                                                entry.createdAt,
                                                now,
                                            )}
                                        </time>
                                    </div>
                                );
                                return (
                                    <li key={entry.id}>
                                        {href === null ? (
                                            body
                                        ) : (
                                            <Link
                                                href={href}
                                                className="block transition-colors hover:bg-surface-muted/60"
                                            >
                                                {body}
                                            </Link>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            ) : null}

            {!overview.ok ? (
                <section
                    aria-labelledby="content-index-heading"
                    className="flex flex-col gap-3"
                >
                    <h2
                        id="content-index-heading"
                        className="text-[1rem] font-semibold text-fg"
                    >
                        内容索引
                    </h2>
                    <p className="text-[0.85rem] leading-relaxed text-fg-muted">
                        已发布 {formatNumber(content.published)} 篇 · 草稿{' '}
                        {formatNumber(content.drafts)} 篇 · 标签{' '}
                        {formatNumber(content.tags)} 个 · 页面{' '}
                        {formatNumber(content.pages)} 个
                    </p>
                </section>
            ) : null}
        </div>
    );
}
