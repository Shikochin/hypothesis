import type { Metadata } from 'next';

import {
    ShieldAlertIcon,
    UserCheckIcon,
    UserXIcon,
    UsersIcon,
} from 'lucide-react';

import type { AdminUserDto } from '@/server/api/types';
import { toAdminUserDto } from '@/server/database/mappers';
import { listUsers } from '@/server/database/repositories/users';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { TableCell } from '@/components/ui/table';
import { AdminAccessNotice } from '@/features/dashboard/components/access-notice';
import { ConfirmAction } from '@/features/dashboard/components/confirm-action';
import {
    DataTable,
    DataTableRow,
} from '@/features/dashboard/components/data-table';
import {
    EmptyState,
    ErrorCard,
} from '@/features/dashboard/components/empty-state';
import { FilterBar } from '@/features/dashboard/components/filter-bar';
import { PageHeading } from '@/features/dashboard/components/page-heading';
import { Pagination } from '@/features/dashboard/components/pagination';
import {
    UserRoleBadge,
    UserStatusBadge,
} from '@/features/dashboard/components/status-badge';
import { updateUserRole, updateUserStatus } from '@/app/admin/users/actions';
import { resolveAdminAccess } from '@/features/dashboard/lib/admin-context';
import { formatNumber, formatTimestamp } from '@/features/dashboard/lib/format';
import {
    DASHBOARD_PAGE_SIZE,
    parseUserFilters,
    userFilterParams,
    type SearchParamsRecord,
} from '@/features/dashboard/lib/query';
import { attempt } from '@/features/dashboard/lib/result';
import { primaryUserActions } from '@/features/dashboard/lib/user-actions';
import { BAN_REASON_MAX } from '@/features/dashboard/lib/validation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '用户 · 社区管理' };

function initials(name: string): string {
    const trimmed = name.trim();
    return trimmed === '' ? '?' : trimmed.slice(0, 2).toUpperCase();
}

function UserActions({
    user,
    viewer,
}: {
    user: AdminUserDto;
    viewer: { id: string; role: 'user' | 'admin'; status: 'active' | 'banned' };
}) {
    const isSelf = user.id === viewer.id;
    const actions = primaryUserActions(viewer, {
        id: user.id,
        role: user.role,
        status: user.status,
    });

    return (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
            {actions.map((action) => {
                const disabled = !action.availability.enabled;
                const icon =
                    action.kind === 'ban' ? (
                        <UserXIcon className="size-3.5" />
                    ) : action.kind === 'unban' ? (
                        <UserCheckIcon className="size-3.5" />
                    ) : (
                        <ShieldAlertIcon className="size-3.5" />
                    );
                const trigger = {
                    label: isSelf ? `${action.label}（自己）` : action.label,
                    icon,
                    variant: 'outline' as const,
                    size: 'sm' as const,
                    disabled,
                    title: action.availability.reason ?? undefined,
                };
                const hint =
                    disabled && action.availability.reason !== null ? (
                        <span className="sr-only">
                            {action.availability.reason}
                        </span>
                    ) : null;

                if (action.kind === 'ban') {
                    return (
                        <span
                            key={action.kind}
                            className="inline-flex items-center"
                        >
                            <ConfirmAction
                                action={updateUserStatus}
                                fields={{ id: user.id, status: 'banned' }}
                                title={`封禁 @${user.username}？`}
                                description="封禁后该账号保留阅读权限，但无法再发布批注、评论或举报。已登录的会话会被立即注销。"
                                confirmLabel="封禁账号"
                                reasonField={{
                                    name: 'reason',
                                    label: '封禁理由（必填）',
                                    placeholder: '例如：多次发布垃圾链接',
                                    help: '理由会写入审计日志，并显示在用户列表中，方便后续复核。',
                                    maxLength: BAN_REASON_MAX,
                                }}
                                trigger={trigger}
                            />
                            {hint}
                        </span>
                    );
                }

                if (action.kind === 'unban') {
                    return (
                        <span
                            key={action.kind}
                            className="inline-flex items-center"
                        >
                            <ConfirmAction
                                action={updateUserStatus}
                                fields={{ id: user.id, status: 'active' }}
                                title={`解除 @${user.username} 的封禁？`}
                                description="解除后该账号可以重新发布批注与评论。"
                                confirmLabel="解除封禁"
                                tone="default"
                                trigger={trigger}
                            />
                            {hint}
                        </span>
                    );
                }

                const role = action.kind === 'promote' ? 'admin' : 'user';
                return (
                    <span
                        key={action.kind}
                        className="inline-flex items-center"
                    >
                        <ConfirmAction
                            action={updateUserRole}
                            fields={{ id: user.id, role }}
                            title={
                                role === 'admin'
                                    ? `将 @${user.username} 设为管理员？`
                                    : `取消 @${user.username} 的管理员权限？`
                            }
                            description={
                                role === 'admin'
                                    ? '管理员可以审核批注、处理举报、管理用户角色，并查看审计日志。'
                                    : '取消后该账号将无法访问社区管理台，但保留普通的批注与评论能力。'
                            }
                            confirmLabel={
                                role === 'admin' ? '设为管理员' : '取消管理员'
                            }
                            tone={role === 'admin' ? 'default' : 'danger'}
                            trigger={trigger}
                        />
                        {hint}
                    </span>
                );
            })}
        </div>
    );
}

export default async function AdminUsersPage({
    searchParams,
}: {
    searchParams: Promise<SearchParamsRecord>;
}) {
    const access = await resolveAdminAccess();
    if (access.status !== 'ok') return <AdminAccessNotice access={access} />;

    const filters = parseUserFilters(await searchParams);
    const pageSize = DASHBOARD_PAGE_SIZE.users;
    const result = await attempt(() =>
        listUsers(access.db, {
            query: filters.query ?? undefined,
            page: filters.page,
            pageSize,
        }),
    );

    return (
        <div className="flex flex-col gap-4">
            <PageHeading title="用户" />

            <FilterBar
                basePath="/admin/users"
                resetLabel={null}
                fields={[
                    {
                        kind: 'search',
                        name: 'query',
                        label: '搜索用户',
                        value: filters.query ?? '',
                        placeholder: '用户名或显示名',
                    },
                ]}
            />

            {!result.ok ? (
                <ErrorCard title="无法读取用户列表" message={result.message} />
            ) : result.data.rows.length === 0 ? (
                <EmptyState
                    icon={UsersIcon}
                    title={
                        filters.query === null
                            ? '还没有社区用户'
                            : '没有匹配的用户'
                    }
                />
            ) : (
                <>
                    <DataTable
                        caption={`用户列表，共 ${formatNumber(result.data.total)} 人`}
                        columns={[
                            { id: 'user', label: '用户' },
                            { id: 'role', label: '角色' },
                            { id: 'status', label: '状态' },
                            {
                                id: 'annotations',
                                label: '批注',
                                align: 'right',
                            },
                            { id: 'comments', label: '评论', align: 'right' },
                            { id: 'joined', label: '加入时间', align: 'right' },
                            { id: 'actions', label: '操作', align: 'right' },
                        ]}
                    >
                        {result.data.rows.map((row) => {
                            const user = toAdminUserDto(row);
                            const name = user.displayName || user.username;
                            return (
                                <DataTableRow
                                    key={user.id}
                                    className="align-middle"
                                >
                                    <TableCell className="min-w-[12rem]">
                                        <div className="flex items-center gap-2.5">
                                            <Avatar className="size-8">
                                                {user.avatarUrl !== null ? (
                                                    <AvatarImage
                                                        src={user.avatarUrl}
                                                        alt=""
                                                    />
                                                ) : null}
                                                <AvatarFallback>
                                                    {initials(name)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="min-w-0">
                                                <p className="truncate text-[0.85rem] font-medium text-fg">
                                                    {name}
                                                </p>
                                                <p className="truncate text-[0.72rem] text-fg-subtle">
                                                    @{user.username}
                                                </p>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <UserRoleBadge role={user.role} />
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col items-start gap-1">
                                            <UserStatusBadge
                                                status={user.status}
                                            />
                                            {user.bannedReason !== null &&
                                            user.bannedReason !== '' ? (
                                                <span className="max-w-[14rem] whitespace-normal text-[0.7rem] leading-snug text-fg-subtle">
                                                    {user.bannedReason}
                                                </span>
                                            ) : null}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums text-fg-muted">
                                        {formatNumber(user.annotationCount)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums text-fg-muted">
                                        {formatNumber(user.commentCount)}
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap text-right text-[0.78rem] text-fg-subtle">
                                        <time dateTime={user.createdAt}>
                                            {formatTimestamp(user.createdAt)}
                                        </time>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <UserActions
                                            user={user}
                                            viewer={access.viewer}
                                        />
                                    </TableCell>
                                </DataTableRow>
                            );
                        })}
                    </DataTable>

                    <Pagination
                        page={filters.page}
                        total={result.data.total}
                        pageSize={pageSize}
                        basePath="/admin/users"
                        params={userFilterParams(filters)}
                        label="用户"
                    />
                </>
            )}
        </div>
    );
}
