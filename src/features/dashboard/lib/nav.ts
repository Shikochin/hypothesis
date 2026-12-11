/**
 * Dashboard navigation model and the active-route rules behind it.
 *
 * Shared by the dock and the breadcrumb, so "which section am I in" has exactly
 * one implementation.
 */

import type { ComponentType } from 'react';

import {
    ActivityIcon,
    FlagIcon,
    LayoutDashboardIcon,
    MessageSquareTextIcon,
    MessagesSquareIcon,
    UsersIcon,
} from 'lucide-react';

export type AdminNavIcon = ComponentType<{ className?: string }>;

export type AdminNavItem = {
    href: string;
    /** Short label used in the nav and the breadcrumb. */
    label: string;
    /** One line describing the section, kept for tooltips and copy. */
    description: string;
    icon: AdminNavIcon;
};

export const OVERVIEW_NAV_ITEM: AdminNavItem = {
    href: '/admin',
    label: '概览',
    description: '社区数据总览，最近的批注与举报',
    icon: LayoutDashboardIcon,
};

export const ADMIN_NAV: readonly AdminNavItem[] = [
    OVERVIEW_NAV_ITEM,
    {
        href: '/admin/annotations',
        label: '批注',
        description: '审核批注与评论，隐藏、恢复或删除',
        icon: MessageSquareTextIcon,
    },
    {
        href: '/admin/comments',
        label: '评论',
        description: '文章评论：隐藏、恢复或查看删除态',
        icon: MessagesSquareIcon,
    },
    {
        href: '/admin/users',
        label: '用户',
        description: '角色与封禁管理',
        icon: UsersIcon,
    },
    {
        href: '/admin/reports',
        label: '举报',
        description: '处理社区举报队列',
        icon: FlagIcon,
    },
    {
        href: '/admin/activity',
        label: '动态',
        description: '社区与管理操作的审计日志',
        icon: ActivityIcon,
    },
];

/**
 * `/admin` only matches itself; deeper sections match themselves and any child
 * route (`/admin/annotations/<id>` stays inside 批注).
 */
export function isActiveNav(href: string, pathname: string): boolean {
    if (href === '/admin')
        return pathname === '/admin' || pathname === '/admin/';
    return pathname === href || pathname.startsWith(`${href}/`);
}

export type AdminSection = {
    item: AdminNavItem;
    /** Heading for the current route ("批注" for a list, "批注详情" for one row). */
    title: string;
    /** Set when the route is a child of the nav item (breadcrumb middle step). */
    isDetail: boolean;
};

/** Resolve the nav item and heading for a pathname (longest matching href wins). */
export function resolveSection(pathname: string): AdminSection {
    const matches = ADMIN_NAV.filter((item) =>
        isActiveNav(item.href, pathname),
    ).sort((a, b) => b.href.length - a.href.length);
    const item = matches[0] ?? OVERVIEW_NAV_ITEM;
    const isDetail = pathname !== item.href && pathname !== `${item.href}/`;
    return {
        item,
        title: isDetail ? `${item.label}详情` : item.label,
        isDetail,
    };
}
