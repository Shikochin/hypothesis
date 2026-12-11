import type { Metadata } from 'next';
import Link from '@/components/layout/link';

import { ActivityIcon } from 'lucide-react';

import { toActivityDto } from '@/server/database/mappers';
import { listActivity } from '@/server/database/repositories/activity';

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
import { PageHeading } from '@/features/dashboard/components/page-heading';
import { Pagination } from '@/features/dashboard/components/pagination';
import { ActivityActionBadge } from '@/features/dashboard/components/status-badge';
import { resolveAdminAccess } from '@/features/dashboard/lib/admin-context';
import {
    activityMetaSummary,
    activityTargetHref,
} from '@/features/dashboard/lib/links';
import {
    formatNumber,
    formatTimestamp,
    shortId,
} from '@/features/dashboard/lib/format';
import {
    DASHBOARD_PAGE_SIZE,
    parseActivityFilters,
    type SearchParamsRecord,
} from '@/features/dashboard/lib/query';
import { attempt } from '@/features/dashboard/lib/result';
import { activityTargetLabel } from '@/features/dashboard/lib/status';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '动态 · 社区管理' };

export default async function AdminActivityPage({
    searchParams,
}: {
    searchParams: Promise<SearchParamsRecord>;
}) {
    const access = await resolveAdminAccess();
    if (access.status !== 'ok') return <AdminAccessNotice access={access} />;

    const filters = parseActivityFilters(await searchParams);
    const pageSize = DASHBOARD_PAGE_SIZE.activity;
    const result = await attempt(() =>
        listActivity(access.db, { page: filters.page, pageSize }),
    );

    return (
        <div className="flex flex-col gap-4">
            <PageHeading title="动态" />

            {!result.ok ? (
                <ErrorCard title="无法读取审计日志" message={result.message} />
            ) : result.data.rows.length === 0 ? (
                <EmptyState icon={ActivityIcon} title="还没有记录" />
            ) : (
                <>
                    <DataTable
                        caption={`审计日志，共 ${formatNumber(result.data.total)} 条`}
                        columns={[
                            { id: 'time', label: '时间' },
                            { id: 'actor', label: '操作者' },
                            { id: 'action', label: '动作' },
                            { id: 'target', label: '对象' },
                            { id: 'meta', label: '备注' },
                        ]}
                    >
                        {result.data.rows.map((row) => {
                            const entry = toActivityDto(row);
                            const href = activityTargetHref(
                                entry.targetType,
                                entry.targetId,
                            );
                            const meta = activityMetaSummary(entry.meta);
                            return (
                                <DataTableRow
                                    key={entry.id}
                                    className="align-top"
                                >
                                    <TableCell className="whitespace-nowrap text-[0.78rem] text-fg-subtle">
                                        <time dateTime={entry.createdAt}>
                                            {formatTimestamp(entry.createdAt)}
                                        </time>
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap text-[0.82rem] text-fg-muted">
                                        {entry.actor === null
                                            ? '系统'
                                            : entry.actor.displayName ||
                                              entry.actor.username}
                                    </TableCell>
                                    <TableCell>
                                        <ActivityActionBadge
                                            action={entry.action}
                                            targetType={entry.targetType}
                                        />
                                    </TableCell>
                                    <TableCell className="text-[0.8rem] text-fg-muted">
                                        {entry.targetId === null ? (
                                            <span className="text-fg-subtle">
                                                {activityTargetLabel(
                                                    entry.targetType,
                                                )}
                                            </span>
                                        ) : href !== null ? (
                                            <Link
                                                href={href}
                                                className="text-accent underline-offset-4 hover:underline"
                                                title={entry.targetId}
                                            >
                                                {activityTargetLabel(
                                                    entry.targetType,
                                                )}{' '}
                                                · {shortId(entry.targetId)}
                                            </Link>
                                        ) : (
                                            <code
                                                className="font-mono text-[0.75rem] text-fg-subtle"
                                                title={entry.targetId}
                                            >
                                                {activityTargetLabel(
                                                    entry.targetType,
                                                )}{' '}
                                                · {shortId(entry.targetId)}
                                            </code>
                                        )}
                                    </TableCell>
                                    <TableCell className="max-w-[20rem] whitespace-normal text-[0.78rem] text-fg-subtle">
                                        {meta ?? '—'}
                                    </TableCell>
                                </DataTableRow>
                            );
                        })}
                    </DataTable>

                    <Pagination
                        page={filters.page}
                        total={result.data.total}
                        pageSize={pageSize}
                        basePath="/admin/activity"
                        label="动态"
                    />
                </>
            )}
        </div>
    );
}
