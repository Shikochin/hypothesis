"use client";

import {
  ArchiveIcon,
  FileTextIcon,
  HomeIcon,
  Link2Icon,
  TagIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { SearchTrigger } from "@/components/layout/search-trigger";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { NavIcon } from "@/content/types";
import { cn } from "@/lib/utils";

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

/**
 * The only navigation: a floating dock pinned to the bottom of the viewport, so
 * the top of every page stays free for content.
 *
 * The highlight is a single pill that slides to whichever icon is active.
 */
export function SiteDock({ nav }: { nav: NavItem[] }) {
  const pathname = usePathname() ?? "/";
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [indicator, setIndicator] = useState({ x: 0, width: 0, ready: false });

  const activeIndex = nav.findIndex((item) => isActive(pathname, item.href));

  const measure = useCallback(() => {
    const track = trackRef.current;
    const item = itemRefs.current[activeIndex];
    if (!track || !item) {
      setIndicator((current) => ({ ...current, ready: false }));
      return;
    }
    const trackBox = track.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    setIndicator({ x: itemBox.left - trackBox.left, width: itemBox.width, ready: true });
  }, [activeIndex]);

  useEffect(() => {
    measure();
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <TooltipProvider>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        <nav
          aria-label="主导航"
          className="surface-dock pointer-events-auto flex items-center gap-1 rounded-full p-1.5"
        >
          <div ref={trackRef} className="relative flex items-center gap-1">
            {indicator.ready ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full bg-surface-muted transition-[transform,width] duration-300 ease-[var(--ease-out)]"
                style={{ width: indicator.width, transform: `translateX(${indicator.x}px)` }}
              />
            ) : null}

            {nav.map((item, index) => {
              const Icon = ICONS[item.icon ?? "link"];
              const active = index === activeIndex;

              return (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>
                    <Link
                      ref={(element) => {
                        itemRefs.current[index] = element;
                      }}
                      href={item.href}
                      aria-label={item.label}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative grid size-9 place-items-center rounded-full transition-colors duration-200",
                        active ? "text-fg" : "text-fg-subtle hover:text-fg",
                        active && !indicator.ready && "bg-surface-muted",
                      )}
                    >
                      <Icon className="size-[1.05rem]" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="top">{item.label}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>

          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <SearchTrigger />
          <ThemeToggle />
        </nav>
      </div>
    </TooltipProvider>
  );
}
