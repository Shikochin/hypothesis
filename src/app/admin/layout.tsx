import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { redirect } from 'next/navigation';

import { AdminAccessNotice } from '@/features/dashboard/components/access-notice';
import { AdminShell } from '@/features/dashboard/components/admin-shell';
import {
    ADMIN_SIGN_IN_PATH,
    resolveAdminAccess,
} from '@/features/dashboard/lib/admin-context';

/**
 * Admin dashboard shell.
 *
 * Every route below reads D1 (and the viewer's session cookie), so nothing here
 * may be prerendered at build time.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: '社区管理',
    robots: { index: false, follow: false },
};

export default async function AdminLayout({
    children,
}: {
    children: ReactNode;
}) {
    const access = await resolveAdminAccess();

    if (access.status === 'anonymous') redirect(ADMIN_SIGN_IN_PATH);
    // Non-admins get a card instead of the dashboard: the layout returns before
    // `children` is rendered, so no community data is ever serialised for them.
    if (access.status !== 'ok') return <AdminAccessNotice access={access} />;

    return <AdminShell viewer={access.viewer}>{children}</AdminShell>;
}
