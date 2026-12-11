'use client';

/**
 * Public-site navigation: the floating dock, with search and the theme switch
 * as its trailing controls.
 *
 * The dashboard entry is rendered on the client only, and only for a signed-in
 * admin: public pages are static, so the session is known to the dock alone and
 * showing the link in the server HTML would leak the admin's session to every
 * visitor's cache.
 */

import { useEffect } from 'react';

import {
    ArchiveIcon,
    FileTextIcon,
    HomeIcon,
    LayoutDashboardIcon,
    Link2Icon,
    TagIcon,
    type LucideIcon,
} from 'lucide-react';
import { usePathname } from 'next/navigation';

import { Dock, DockLink, type DockItem } from '@/components/layout/dock';
import { SearchTrigger } from '@/components/layout/search-trigger';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import type { NavIcon } from '@/content/types';
import {
    getSessionSnapshot,
    refreshSession,
    useIsAdmin,
} from '@/features/annotations/hooks/useSession';

type NavItem = { label: string; href: string; icon?: NavIcon };

const ICONS: Record<NavIcon, LucideIcon> = {
    home: HomeIcon,
    posts: FileTextIcon,
    archive: ArchiveIcon,
    tags: TagIcon,
    link: Link2Icon,
};

function isActive(pathname: string, href: string): boolean {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteDock({ nav }: { nav: NavItem[] }) {
    const pathname = usePathname() ?? '/';
    // The store starts empty on both the server and the client, so the first
    // render never shows the entry and hydration agrees; it appears once the
    // session request resolves with an admin.
    const isAdmin = useIsAdmin();

    useEffect(() => {
        // One session request per page load: the article layer already asks on
        // article pages, and a client-side navigation keeps the store.
        if (getSessionSnapshot().status === 'loading') void refreshSession();
    }, []);

    const items: DockItem[] = nav.map((item) => ({
        href: item.href,
        label: item.label,
        icon: ICONS[item.icon ?? 'link'],
        active: isActive(pathname, item.href),
    }));

    return (
        <Dock label="主导航" items={items}>
            <SearchTrigger />
            <ThemeToggle />
            {isAdmin ? (
                <DockLink
                    href="/admin"
                    label="社区管理"
                    icon={LayoutDashboardIcon}
                />
            ) : null}
        </Dock>
    );
}
