import type { Metadata } from 'next';
import Link from '@/components/layout/link';

import { InboxIcon, MessageSquareTextIcon } from 'lucide-react';

import { getAllPosts } from '@/content';
import { ANNOTATION_STATUS_LABELS } from '@/features/annotations/types';
import { toAnnotationDto } from '@/server/database/mappers';
import { listAnnotationsForAdmin } from '@/server/database/repositories/annotations';

import { TableCell } from '@/components/ui/table';
import { AdminAccessNotice } from '@/features/dashboard/components/access-notice';
import {
    DataTable,
    DataTableRow,
} from '@/features/dashboard/components/data-table';
import {
    EmptyState,
    ErrorCard,
} from '@/features/dashboard/components/empty-state';
import {
    FilterBar,
    type FilterField,
} from '@/features/dashboard/components/filter-bar';
import { PageHeading } from '@/features/dashboard/components/page-heading';
import { Pagination } from '@/features/dashboard/components/pagination';
import { AnnotationStatusBadge } from '@/features/dashboard/components/status-badge';
import { resolveAdminAccess } from '@/features/dashboard/lib/admin-context';
import {
    excerpt,
    formatNumber,
    formatTimestamp,
} from '@/features/dashboard/lib/format';
import {
    annotationFilterParams,
    DASHBOARD_PAGE_SIZE,
    parseAnnotationFilters,
    type SearchParamsRecord,
} from '@/features/dashboard/lib/query';
import { attempt } from '@/features/dashboard/lib/result';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '批注 · 社区管理' };

export default async function AdminAnnotationsPage({
    searchParams,
}: {
    searchParams: Promise<SearchParamsRecord>;
}) {
    const access = await resolveAdminAccess();
    if (access.status !== 'ok') return <AdminAccessNotice access={access} />;

    const filters = parseAnnotationFilters(await searchParams);
    const pageSize = DASHBOARD_PAGE_SIZE.annotations;

    const slugOptions = getAllPosts()
        .map((post) => ({
            value: post.slug,
            label: post.draft ? `${post.title}（草稿）` : post.title,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));

    // A filter left over from a previous content revision must still be visible,
    // otherwise the select would silently show "全部" for an active filter.
    if (
        filters.slug !== null &&
        !slugOptions.some((option) => option.value === filters.slug)
    ) {
        slugOptions.unshift({
            value: filters.slug,
            label: `${filters.slug}（不在内容索引中）`,
        });
    }

    const filtersConfig: FilterField[] = [
        {
            kind: 'select',
            name: 'slug',
            label: '文章',
            value: filters.slug ?? '',
            placeholder: '全部文章',
            options: slugOptions,
        },
        {
            kind: 'select',
            name: 'status',
            label: '状态',
            value: filters.status ?? '',
            placeholder: '全部状态',
            options: Object.entries(ANNOTATION_STATUS_LABELS).map(
                ([value, label]) => ({
                    value,
                    label,
                }),
            ),
        },
        {
            kind: 'search',
            name: 'query',
            label: '搜索',
            value: filters.query ?? '',
            placeholder: '选中文本、作者用户名',
        },
    ];

    const result = await attempt(() =>
        listAnnotationsForAdmin(access.db, {
            slug: filters.slug ?? undefined,
            status: filters.status ?? undefined,
            query: filters.query ?? undefined,
            page: filters.page,
            pageSize,
        }),
    );

    return (
        <div className="flex flex-col gap-4">
            <PageHeading title="批注" />

            <FilterBar basePath="/admin/annotations" fields={filtersConfig} />

            {!result.ok ? (
                <ErrorCard
                    title="无法读取批注列表"
                    message={result.message}
                    hint="筛选条件不会影响数据库连接；请检查 D1 绑定与迁移。"
                />
            ) : result.data.rows.length === 0 ? (
                <EmptyState
                    icon={
                        filters.slug === null &&
                        filters.status === null &&
                        filters.query === null
                            ? MessageSquareTextIcon
                            : InboxIcon
                    }
                    title={
                        filters.page > 1
                            ? '这一页没有批注'
                            : filters.slug === null &&
                                filters.status === null &&
                                filters.query === null
                              ? '还没有批注'
                              : '没有符合条件的批注'
                    }
                    action={
                        filters.page > 1
                            ? {
                                  label: '回到第一页',
                                  href: '/admin/annotations',
                              }
                            : undefined
                    }
                />
            ) : (
                <>
                    <DataTable
                        caption={`批注列表，共 ${formatNumber(result.data.total)} 条`}
                        columns={[
                            { id: 'text', label: '选中文本' },
                            { id: 'article', label: '文章' },
                            { id: 'author', label: '作者' },
                            { id: 'status', label: '状态' },
                            { id: 'comments', label: '评论', align: 'right' },
                            { id: 'reports', label: '举报', align: 'right' },
                            {
                                id: 'created',
                                label: '创建时间',
                                align: 'right',
                            },
                        ]}
                    >
                        {result.data.rows.map((row) => {
                            const annotation = toAnnotationDto(
                                row,
                                access.viewer,
                            );
                            return (
                                <DataTableRow
                                    key={annotation.id}
                                    className="align-top"
                                >
                                    <TableCell className="max-w-[24rem] whitespace-normal">
                                        <Link
                                            href={`/admin/annotations/${annotation.id}`}
                                            className="line-clamp-2 leading-relaxed text-fg underline-offset-2 transition-colors hover:text-accent hover:underline"
                                        >
                                            {excerpt(
                                                annotation.selectedText,
                                                160,
                                            ) || '（空选中文本）'}
                                        </Link>
                                    </TableCell>
                                    <TableCell className="max-w-[12rem] whitespace-normal text-[0.8rem] text-fg-muted">
                                        {annotation.articleSlug}
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap text-[0.8rem] text-fg-muted">
                                        {annotation.author.displayName ||
                                            annotation.author.username}
                                    </TableCell>
                                    <TableCell>
                                        <AnnotationStatusBadge
                                            status={annotation.status}
                                        />
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums text-fg-muted">
                                        {formatNumber(annotation.commentCount)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {annotation.reportCount > 0 ? (
                                            <span className="font-medium text-danger">
                                                {formatNumber(
                                                    annotation.reportCount,
                                                )}
                                            </span>
                                        ) : (
                                            <span className="text-fg-subtle">
                                                0
                                            </span>
                                        )}
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap text-right text-[0.78rem] text-fg-subtle">
                                        <time
                                            dateTime={annotation.createdAt}
                                            title={annotation.createdAt}
                                        >
                                            {formatTimestamp(
                                                annotation.createdAt,
                                            )}
                                        </time>
                                    </TableCell>
                                </DataTableRow>
                            );
                        })}
                    </DataTable>

                    <Pagination
                        page={filters.page}
                        total={result.data.total}
                        pageSize={pageSize}
                        basePath="/admin/annotations"
                        params={annotationFilterParams(filters)}
                        label="批注"
                    />
                </>
            )}
        </div>
    );
}
