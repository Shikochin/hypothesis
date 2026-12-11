// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SiteDock } from '@/components/layout/site-dock';
import { invalidateSession } from '@/features/annotations/hooks/useSession';

/**
 * The public dock offers the dashboard entry to signed-in admins only. The
 * session is resolved on the client (public pages are static), so nothing is
 * rendered for it until the session request answers.
 */

vi.mock('next/navigation', () => ({
    usePathname: () => '/',
    useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const NAV = [{ label: '首页', href: '/', icon: 'home' as const }];

/** jsdom has no ResizeObserver; the dock only needs one that observes and disconnects. */
class NoopResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}

function sessionResponse(user: unknown): Response {
    return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () =>
            JSON.stringify({ data: { user, csrfToken: 'csrf-token' } }),
    } as unknown as Response;
}

const ADMIN = {
    id: '0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b',
    username: 'shiko',
    displayName: 'Shiko',
    role: 'admin',
    status: 'active',
};

const READER = { ...ADMIN, role: 'user' };

describe('SiteDock', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    async function mount(user: unknown): Promise<void> {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => sessionResponse(user)),
        );
        await act(async () => {
            root = createRoot(container);
            root.render(<SiteDock nav={NAV} />);
        });
        await act(async () => {
            await vi.waitFor(() => {
                expect(fetch).toHaveBeenCalledWith(
                    '/api/auth/session',
                    expect.anything(),
                );
            });
        });
    }

    function adminEntry(): HTMLElement | null {
        return container.querySelector('a[href="/admin"]');
    }

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        vi.stubGlobal('ResizeObserver', NoopResizeObserver);
        // The theme switch listens to the colour-scheme media query on mount.
        vi.stubGlobal(
            'matchMedia',
            vi.fn(() => ({
                matches: false,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            })),
        );
        invalidateSession();
        document.body.innerHTML = '';
        container = document.createElement('div');
        document.body.appendChild(container);
    });

    afterEach(async () => {
        if (root) {
            await act(async () => {
                root?.unmount();
            });
            root = null;
        }
        invalidateSession();
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    it('shows the dashboard entry to a signed-in admin', async () => {
        await mount(ADMIN);
        expect(adminEntry()?.getAttribute('aria-label')).toBe('社区管理');
    });

    it('hides it from a signed-out visitor', async () => {
        await mount(null);
        expect(adminEntry()).toBeNull();
    });

    it('hides it from a signed-in reader', async () => {
        await mount(READER);
        expect(adminEntry()).toBeNull();
    });

    it('never renders it before the session is known', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => {
                await new Promise((resolve) => setTimeout(resolve, 50));
                return sessionResponse(ADMIN);
            }),
        );
        await act(async () => {
            root = createRoot(container);
            root.render(<SiteDock nav={NAV} />);
        });
        expect(adminEntry()).toBeNull();
        expect(container.querySelector('a[href="/"]')).not.toBeNull();
    });
});
