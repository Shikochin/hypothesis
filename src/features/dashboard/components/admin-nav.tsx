'use client';

/**
 * Dashboard navigation chrome.
 *
 * The sections live in the same floating dock the public site uses (see
 * `components/layout/dock.tsx`), so the dashboard has no sidebar and no mobile
 * sheet: one row of icons at every breakpoint. A home button leads back to the
 * public site, the admin identity and sign-out sit in the account menu at the end
 * of the dock, and the breadcrumb keeps deep routes (a single annotation, a
 * single user) readable. `usePathname` decides the active item; the rule itself
 * lives in `lib/nav.ts`.
 */

import Link from '@/components/layout/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import {
    ChevronRightIcon,
    HomeIcon,
    LogOutIcon,
    ShieldIcon,
} from 'lucide-react';

import { Dock, DockLink, type DockItem } from '@/components/layout/dock';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { invalidateSession } from '@/features/annotations/hooks/useSession';
import type { SessionUser } from '@/features/annotations/types';
import {
    ADMIN_NAV,
    isActiveNav,
    resolveSection,
} from '@/features/dashboard/lib/nav';

function initials(name: string): string {
    const trimmed = name.trim();
    if (trimmed === '') return '?';
    return trimmed.slice(0, 2).toUpperCase();
}

/** The only navigation of the dashboard: one floating dock, five sections. */
export function AdminDock({ viewer }: { viewer: SessionUser }) {
    const pathname = usePathname() ?? '/admin';

    const items: DockItem[] = ADMIN_NAV.map((item) => ({
        href: item.href,
        label: item.label,
        icon: item.icon,
        active: isActiveNav(item.href, pathname),
    }));

    return (
        <Dock label="社区管理导航" items={items}>
            <DockLink href="/" label="返回站点" icon={HomeIcon} />
            <ThemeToggle />
            <AdminAccountMenu viewer={viewer} />
        </Dock>
    );
}

/** Avatar button at the end of the dock: identity and sign-out. */
function AdminAccountMenu({ viewer }: { viewer: SessionUser }) {
    const router = useRouter();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    /** Signs out through the JSON API: it needs the CSRF token from `/api/auth/session`. */
    async function signOut() {
        setPending(true);
        setError(null);
        try {
            const sessionResponse = await fetch('/api/auth/session', {
                cache: 'no-store',
            });
            const payload = (await sessionResponse.json()) as {
                data?: { csrfToken?: string };
            };
            const token = payload.data?.csrfToken ?? '';
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
                headers: token === '' ? {} : { 'X-CSRF-Token': token },
            });
            if (!response.ok)
                throw new Error(`logout failed: ${response.status}`);
            // The public dock reads the session from the client store: drop it, or it
            // would keep offering the admin entry after the cookie is gone.
            invalidateSession();
            router.replace('/');
            router.refresh();
        } catch {
            setError('退出失败，请刷新页面后重试。');
        } finally {
            setPending(false);
        }
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label="管理员账号"
                className="grid size-9 place-items-center rounded-full outline-none transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent/40"
            >
                <Avatar className="size-7">
                    {viewer.avatarUrl !== null ? (
                        <AvatarImage src={viewer.avatarUrl} alt="" />
                    ) : null}
                    <AvatarFallback>
                        {initials(viewer.displayName || viewer.username)}
                    </AvatarFallback>
                </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                side="top"
                align="end"
                className="min-w-[13rem]"
            >
                <DropdownMenuLabel className="flex items-center gap-2 normal-case tracking-normal">
                    <div className="min-w-0">
                        <p className="truncate text-[0.82rem] font-medium text-fg">
                            {viewer.displayName || viewer.username}
                        </p>
                        <p className="truncate text-[0.72rem] font-normal text-fg-subtle">
                            @{viewer.username}
                        </p>
                    </div>
                    <ShieldIcon
                        className="ml-auto size-3.5 shrink-0 text-accent"
                        aria-hidden="true"
                    />
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    variant="destructive"
                    onSelect={signOut}
                    disabled={pending}
                >
                    <LogOutIcon />
                    {pending ? '正在退出…' : '退出登录'}
                </DropdownMenuItem>
                {error === null ? null : (
                    <p
                        aria-live="polite"
                        className="px-2 py-1 text-[0.72rem] text-danger"
                    >
                        {error}
                    </p>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** Breadcrumb driven by the current pathname (title lives in the page heading). */
export function AdminBreadcrumb() {
    const pathname = usePathname() ?? '/admin';
    const section = resolveSection(pathname);

    return (
        <nav aria-label="面包屑" className="min-w-0">
            <ol className="flex min-w-0 flex-wrap items-center gap-1.5 text-[0.8rem]">
                <li>
                    <Link
                        href="/admin"
                        className="text-fg-subtle transition-colors hover:text-fg"
                    >
                        社区管理
                    </Link>
                </li>
                <li aria-hidden="true" className="text-fg-subtle">
                    <ChevronRightIcon className="size-3.5" />
                </li>
                <li>
                    {section.isDetail ? (
                        <Link
                            href={section.item.href}
                            className="text-fg-subtle transition-colors hover:text-fg"
                        >
                            {section.item.label}
                        </Link>
                    ) : (
                        <span
                            aria-current="page"
                            className="font-medium text-fg"
                        >
                            {section.item.label}
                        </span>
                    )}
                </li>
                {section.isDetail ? (
                    <>
                        <li aria-hidden="true" className="text-fg-subtle">
                            <ChevronRightIcon className="size-3.5" />
                        </li>
                        <li>
                            <span
                                aria-current="page"
                                className="font-medium text-fg"
                            >
                                {section.title}
                            </span>
                        </li>
                    </>
                ) : null}
            </ol>
        </nav>
    );
}
