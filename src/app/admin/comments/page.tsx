import type { Metadata } from 'next';
import Link from '@/components/layout/link';

import { InboxIcon, MessagesSquareIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { TableCell } from '@/components/ui/table';
import { toPostCommentDto } from '@/server/database/mappers';
import { listPostCommentsForAdmin } from '@/server/database/repositories/post-comments';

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
import { CommentStatusBadge } from '@/features/dashboard/components/status-badge';
import { resolveAdminAccess } from '@/features/dashboard/lib/admin-context';
import {
    excerpt,
    formatNumber,
    formatTimestamp,
} from '@/features/dashboard/lib/format';
import { attempt } from '@/features/dashboard/lib/result';

import { hidePostComment, restorePostComment } from './actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '评论 · 社区管理' };

const PAGE_SIZE = 50;

const STATUS_FILTERS = [
    { value: '', label: '全部' },
    { value: 'active', label: '正常' },
    { value: 'hidden', label: '已隐藏' },
    { value: 'deleted', label: '已删除' },
] as const;

type SearchParamsRecord = Record<string, string | string[] | undefined>;

/**
 * Comments are stored per slug. Article comments use the post slug; page
 * comments carry a `page:` prefix (`page:friends`), so the link has to point at
 * the page, not at a post that does not exist.
 */
function topicHref(slug: string): string {
    return slug.startsWith('page:')
        ? `/${slug.slice('page:'.length)}`
        : `/posts/${slug}`;
}

function readStatus(params: SearchParamsRecord): string | null {
    const raw = Array.isArray(params.status) ? params.status[0] : params.status;
    if (raw === undefined) return null;
    return STATUS_FILTERS.some((filter) => filter.value === raw && raw !== '')
        ? raw
        : null;
}

/**
 * Article comments moderation.
 *
 * Publishing is immediate (annotations and comments are approved by default);
 * this page is the post-hoc safety net: hide a comment, or restore a hidden one.
 * Deleted comments stay deleted for everyone, including here.
 */
export default async function AdminCommentsPage({
    searchParams,
}: {
    searchParams: Promise<SearchParamsRecord>;
}) {
    const access = await resolveAdminAccess();
    if (access.status !== 'ok') return <AdminAccessNotice access={access} />;

    const status = readStatus(await searchParams);
    const result = await attempt(() =>
        listPostCommentsForAdmin(access.db, {
            status: status ?? undefined,
            limit: PAGE_SIZE,
            offset: 0,
        }),
    );

    return (
        <div className="flex flex-col gap-4">
            <PageHeading title="评论" />

            <nav
                aria-label="按状态筛选"
                className="flex flex-wrap items-center gap-1.5"
            >
                {STATUS_FILTERS.map((filter) => {
                    const active = (status ?? '') === filter.value;
                    const href =
                        filter.value === ''
                            ? '/admin/comments'
                            : `/admin/comments?status=${filter.value}`;
                    return (
                        <Button
                            key={filter.value || 'all'}
                            asChild
                            size="sm"
                            variant={active ? 'secondary' : 'ghost'}
                        >
                            <Link
                                href={href}
                                aria-current={active ? 'page' : undefined}
                            >
                                {filter.label}
                            </Link>
                        </Button>
                    );
                })}
            </nav>

            {!result.ok ? (
                <ErrorCard
                    title="无法读取评论列表"
                    message={result.message}
                    hint="筛选条件不会影响数据库连接；请检查 D1 绑定与迁移。"
                />
            ) : result.data.rows.length === 0 ? (
                <EmptyState
                    icon={status === null ? MessagesSquareIcon : InboxIcon}
                    title={
                        status === null
                            ? '还没有评论'
                            : '没有符合这个状态的评论'
                    }
                />
            ) : (
                <DataTable
                    caption={`评论列表，共 ${formatNumber(result.data.total)} 条`}
                    columns={[
                        { id: 'content', label: '内容' },
                        { id: 'article', label: '文章' },
                        { id: 'author', label: '作者' },
                        { id: 'status', label: '状态' },
                        { id: 'created', label: '创建时间', align: 'right' },
                        { id: 'actions', label: '操作', align: 'right' },
                    ]}
                >
                    {result.data.rows.map((row) => {
                        const comment = toPostCommentDto(row, access.viewer);
                        const hidden = comment.status === 'hidden';
                        const deleted = comment.status === 'deleted';
                        return (
                            <DataTableRow
                                key={comment.id}
                                className="align-top"
                            >
                                <TableCell className="max-w-[26rem] whitespace-normal">
                                    <p className="line-clamp-3 leading-relaxed text-fg">
                                        {excerpt(comment.content, 200) ||
                                            '（空内容）'}
                                    </p>
                                    {comment.parentId === null ? null : (
                                        <p className="mt-1 text-[0.72rem] text-fg-subtle">
                                            回复
                                        </p>
                                    )}
                                </TableCell>
                                <TableCell className="max-w-[12rem] whitespace-normal text-[0.8rem] text-fg-muted">
                                    <Link
                                        href={topicHref(comment.articleSlug)}
                                        className="underline-offset-2 hover:text-accent hover:underline"
                                    >
                                        {comment.articleSlug}
                                    </Link>
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-[0.8rem] text-fg-muted">
                                    {comment.author.displayName ||
                                        comment.author.username}
                                </TableCell>
                                <TableCell>
                                    <CommentStatusBadge
                                        status={comment.status}
                                    />
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right text-[0.78rem] text-fg-subtle">
                                    <time
                                        dateTime={comment.createdAt}
                                        title={comment.createdAt}
                                    >
                                        {formatTimestamp(comment.createdAt)}
                                    </time>
                                </TableCell>
                                <TableCell className="text-right">
                                    {deleted ? (
                                        <span className="text-[0.75rem] text-fg-subtle">
                                            不可恢复
                                        </span>
                                    ) : (
                                        <form
                                            action={
                                                hidden
                                                    ? restorePostComment
                                                    : hidePostComment
                                            }
                                            className="inline-flex"
                                        >
                                            <input
                                                type="hidden"
                                                name="id"
                                                value={comment.id}
                                            />
                                            <Button
                                                type="submit"
                                                size="sm"
                                                variant="outline"
                                            >
                                                {hidden ? '恢复' : '隐藏'}
                                            </Button>
                                        </form>
                                    )}
                                </TableCell>
                            </DataTableRow>
                        );
                    })}
                </DataTable>
            )}
        </div>
    );
}
