// @vitest-environment jsdom
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { AdminDock } from '@/features/dashboard/components/admin-nav';
import type { SessionUser } from '@/features/annotations/types';

/**
 * The dashboard navigates through the same floating dock as the public site: five
 * section links, exactly one of them current, plus the account trigger. Rendered
 * on the server here, which is how the first paint reaches the browser.
 */

vi.mock('next/navigation', () => ({
    usePathname: () => '/admin/users',
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

const VIEWER = {
    id: '0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b',
    username: 'shiko',
    displayName: 'Shiko',
    avatarUrl: null,
} as unknown as SessionUser;

describe('AdminDock', () => {
    const html = renderToString(<AdminDock viewer={VIEWER} />);

    it('lists every dashboard section once', () => {
        for (const href of [
            '/admin',
            '/admin/annotations',
            '/admin/users',
            '/admin/reports',
            '/admin/activity',
        ]) {
            expect(html).toContain(`href="${href}"`);
        }
        expect(html).not.toContain('/admin/settings');
    });

    it('marks only the section the pathname belongs to as current', () => {
        const current = html.match(/aria-current="page"[^>]*>/g) ?? [];
        expect(current).toHaveLength(1);
        expect(html).toMatch(/aria-label="用户"[^>]*aria-current="page"/);
    });

    it('offers the way back to the public site as a plain dock button', () => {
        expect(html).toMatch(/aria-label="返回站点"[^>]*href="\/"/);
        // It is a way out, not a section: never marked as the current page.
        expect(html).not.toMatch(
            /aria-current="page"[^>]*aria-label="返回站点"/,
        );
    });

    it('keeps the admin identity behind the account trigger', () => {
        expect(html).toContain('aria-label="管理员账号"');
        expect(html).toContain('SH');
    });
});
