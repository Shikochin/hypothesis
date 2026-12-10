/**
 * Dashboard shell: sidebar on desktop, sheet on mobile, and a top bar with the
 * breadcrumb. The chrome is flat; every table, quote and stat card underneath
 * stays opaque and readable.
 */

import type { ReactNode } from "react";

import type { SessionUser } from "@/features/annotations/types";

import { getSite } from "@/content";
import { AdminNavPanel, AdminTopBar } from "@/features/dashboard/components/admin-nav";

export function AdminShell({
  viewer,
  children,
}: {
  viewer: SessionUser;
  children: ReactNode;
}) {
  const siteTitle = getSite().title;

  return (
    <div className="min-h-dvh">
      <div className="mx-auto flex w-full max-w-[100rem] items-start gap-6 px-4 pb-20 pt-4 sm:px-6 lg:gap-8 lg:px-8 lg:pt-6">
        <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] w-60 shrink-0 lg:block">
          <div className="surface-card flex h-full flex-col overflow-y-auto p-3">
            <AdminNavPanel viewer={viewer} siteTitle={siteTitle} />
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <AdminTopBar viewer={viewer} siteTitle={siteTitle} />
          {/*
            `id="main"` is the target of the skip link in the root layout; admin
            pages are rendered outside the public `(site)` group, which is what
            normally provides that landmark.
          */}
          <main id="main" aria-label="社区管理内容" className="mt-5 pb-10">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
