/**
 * Dashboard shell: a full-width content column with the floating dock as the
 * only navigation. The chrome is flat; every table, quote and stat card
 * underneath stays opaque and readable, and the bottom padding keeps the last
 * row clear of the dock.
 */

import type { ReactNode } from 'react';

import type { SessionUser } from '@/features/annotations/types';

import {
    AdminBreadcrumb,
    AdminDock,
} from '@/features/dashboard/components/admin-nav';

export function AdminShell({
    viewer,
    children,
}: {
    viewer: SessionUser;
    children: ReactNode;
}) {
    return (
        <div className="min-h-dvh">
            <div className="mx-auto w-full max-w-[84rem] px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pt-6">
                <div className="flex min-w-0 flex-col">
                    <AdminBreadcrumb />
                    {/*
            `id="main"` is the target of the skip link in the root layout; admin
            pages are rendered outside the public `(site)` group, which is what
            normally provides that landmark.
          */}
                    <main id="main" aria-label="社区管理内容" className="mt-5">
                        {children}
                    </main>
                </div>
            </div>
            <AdminDock viewer={viewer} />
        </div>
    );
}
