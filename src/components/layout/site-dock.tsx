"use client";

/**
 * Public-site navigation: the floating dock, with search and the theme switch
 * as its trailing controls.
 */

import {
  ArchiveIcon,
  FileTextIcon,
  HomeIcon,
  Link2Icon,
  TagIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";

import { Dock, type DockItem } from "@/components/layout/dock";
import { SearchTrigger } from "@/components/layout/search-trigger";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import type { NavIcon } from "@/content/types";

type NavItem = { label: string; href: string; icon?: NavIcon };

const ICONS: Record<NavIcon, LucideIcon> = {
  home: HomeIcon,
  posts: FileTextIcon,
  archive: ArchiveIcon,
  tags: TagIcon,
  about: UserIcon,
  link: Link2Icon,
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteDock({ nav }: { nav: NavItem[] }) {
  const pathname = usePathname() ?? "/";

  const items: DockItem[] = nav.map((item) => ({
    href: item.href,
    label: item.label,
    icon: ICONS[item.icon ?? "link"],
    active: isActive(pathname, item.href),
  }));

  return (
    <Dock label="主导航" items={items}>
      <SearchTrigger />
      <ThemeToggle />
    </Dock>
  );
}
