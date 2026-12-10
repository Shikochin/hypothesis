"use client";

/**
 * Dashboard navigation chrome.
 *
 * One panel is shared by the desktop sidebar and the mobile sheet, so the
 * active state, the admin identity block and the sign-out control can never
 * diverge between form factors. `usePathname` decides the active item; the
 * rule itself lives in `lib/nav.ts`.
 */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import {
  ArrowLeftIcon,
  ChevronRightIcon,
  LogOutIcon,
  MenuIcon,
  ShieldIcon,
} from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { SessionUser } from "@/features/annotations/types";
import { cn } from "@/lib/utils";
import { ADMIN_NAV, isActiveNav, resolveSection } from "@/features/dashboard/lib/nav";

function initials(name: string): string {
  const trimmed = name.trim();
  if (trimmed === "") return "?";
  return trimmed.slice(0, 2).toUpperCase();
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() ?? "/admin";

  return (
    <nav aria-label="社区管理导航" className="min-h-0 flex-1">
      <ul className="flex flex-col gap-0.5">
        {ADMIN_NAV.map((item) => {
          const active = isActiveNav(item.href, pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
                className={cn(
                  "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[0.84rem] font-medium",
                  "transition-colors duration-150",
                  active
                    ? "bg-accent-soft text-accent"
                    : "text-fg-muted hover:bg-surface-muted hover:text-fg",
                )}
              >
                <item.icon
                  className={cn(
                    "size-4 shrink-0",
                    active ? "text-accent" : "text-fg-subtle group-hover:text-fg-muted",
                  )}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Signs out through the JSON API: it needs the CSRF token from `/api/auth/session`. */
export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setPending(true);
    setError(null);
    try {
      const sessionResponse = await fetch("/api/auth/session", { cache: "no-store" });
      const payload = (await sessionResponse.json()) as {
        data?: { csrfToken?: string };
      };
      const token = payload.data?.csrfToken ?? "";
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: token === "" ? {} : { "X-CSRF-Token": token },
      });
      if (!response.ok) throw new Error(`logout failed: ${response.status}`);
      router.replace("/");
      router.refresh();
    } catch {
      setError("退出失败，请刷新页面后重试。");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={signOut}
        disabled={pending}
        className={cn("justify-start gap-2 text-fg-muted hover:text-fg", className)}
      >
        <LogOutIcon className="size-3.5" />
        {pending ? "正在退出…" : "退出登录"}
      </Button>
      <p aria-live="polite" className="text-[0.72rem] text-danger">
        {error ?? ""}
      </p>
    </div>
  );
}

function AdminIdentity({ viewer }: { viewer: SessionUser }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar className="size-8">
        {viewer.avatarUrl !== null ? (
          <AvatarImage src={viewer.avatarUrl} alt="" />
        ) : null}
        <AvatarFallback>{initials(viewer.displayName || viewer.username)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="truncate text-[0.82rem] font-medium text-fg">
          {viewer.displayName || viewer.username}
        </p>
        <p className="truncate text-[0.72rem] text-fg-subtle">@{viewer.username}</p>
      </div>
      <ShieldIcon className="ml-auto size-3.5 shrink-0 text-accent" aria-hidden="true" />
    </div>
  );
}

/** Sidebar + sheet body: brand, nav, admin identity, sign out. */
export function AdminNavPanel({
  viewer,
  siteTitle,
  onNavigate,
}: {
  viewer: SessionUser;
  siteTitle: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="px-1.5 pt-1">
        <p className="text-[0.68rem] font-medium uppercase tracking-[0.18em] text-fg-subtle">
          社区管理
        </p>
        <p className="mt-1 truncate text-[0.92rem] font-semibold text-fg">{siteTitle}</p>
      </div>
      <NavList onNavigate={onNavigate} />
      <div className="mt-auto flex flex-col gap-2 border-t border-line pt-3">
        <AdminIdentity viewer={viewer} />
        <SignOutButton />
      </div>
    </div>
  );
}

/** Mobile: the same panel inside a left-side sheet. */
export function AdminMobileNav({
  viewer,
  siteTitle,
}: {
  viewer: SessionUser;
  siteTitle: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className={buttonVariants({ variant: "secondary", size: "icon-sm" })}
        aria-label="打开管理导航"
      >
        <MenuIcon />
      </SheetTrigger>
      <SheetContent side="left" className="w-[84%] max-w-xs">
        <SheetHeader>
          <SheetTitle className="sr-only">社区管理导航</SheetTitle>
          <SheetDescription className="sr-only">
            在概览、批注、用户、举报、动态与设置之间切换。
          </SheetDescription>
        </SheetHeader>
        <AdminNavPanel
          viewer={viewer}
          siteTitle={siteTitle}
          onNavigate={() => setOpen(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

/** Breadcrumb driven by the current pathname (title lives in the page heading). */
export function AdminBreadcrumb() {
  const pathname = usePathname() ?? "/admin";
  const section = resolveSection(pathname);

  return (
    <nav aria-label="面包屑" className="min-w-0">
      <ol className="flex min-w-0 flex-wrap items-center gap-1.5 text-[0.8rem]">
        <li>
          <Link href="/admin" className="text-fg-subtle transition-colors hover:text-fg">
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
            <span aria-current="page" className="font-medium text-fg">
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
              <span aria-current="page" className="font-medium text-fg">
                {section.title}
              </span>
            </li>
          </>
        ) : null}
      </ol>
    </nav>
  );
}

/**
 * Bar above the page content.
 *
 * Deliberately *not* sticky: it is the first row of the content column, so the
 * page heading always starts below it at every breakpoint, and a long table can
 * scroll past without anything covering its rows.
 */
export function AdminTopBar({
  viewer,
  siteTitle,
}: {
  viewer: SessionUser;
  siteTitle: string;
}) {
  return (
    <div className="surface-card flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl py-2 pl-3 pr-2 sm:rounded-full">
      <div className="lg:hidden">
        <AdminMobileNav viewer={viewer} siteTitle={siteTitle} />
      </div>
      <AdminBreadcrumb />
      <div className="ml-auto flex items-center gap-1.5">
        <Button variant="ghost" size="sm" asChild className="gap-1.5">
          <Link href="/">
            <ArrowLeftIcon className="size-3.5" />
            返回站点
          </Link>
        </Button>
      </div>
    </div>
  );
}
