"use client";

/**
 * The floating dock shared by the public site and the admin dashboard.
 *
 * It is pinned to the bottom of the viewport so the top of every page stays free
 * for content, and the highlight is a single pill that slides to whichever icon
 * is active. Callers own the route model: they pass already-resolved `active`
 * flags, so "which item am I on" keeps exactly one implementation per area.
 */

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type DockItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  active: boolean;
};

/**
 * One icon link among the trailing controls (home, admin, …). Same geometry as a
 * navigation item, but never "active": it is a way out of the current area, not
 * one of its sections.
 */
export function DockLink({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={href}
          aria-label={label}
          className="grid size-9 place-items-center rounded-full text-fg-subtle transition-colors duration-200 hover:text-fg"
        >
          <Icon className="size-[1.05rem]" />
        </Link>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}

export function Dock({
  label,
  items,
  children,
}: {
  /** Accessible name of the navigation landmark. */
  label: string;
  items: DockItem[];
  /** Trailing controls rendered after a divider (search, theme, account). */
  children?: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [indicator, setIndicator] = useState({ x: 0, width: 0, ready: false });

  const activeIndex = items.findIndex((item) => item.active);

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
          aria-label={label}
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

            {items.map((item, index) => {
              const Icon = item.icon;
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

          {children === undefined ? null : (
            <>
              <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
              {children}
            </>
          )}
        </nav>
      </div>
    </TooltipProvider>
  );
}
