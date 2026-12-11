// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GitHubActivity } from '@/components/portfolio/github-activity';
import type { GitHubActivity as Activity } from '@/content/types';

const ACTIVITY: Activity = {
    login: 'Shikochin',
    total: 123,
    days: [
        { date: '2026-12-08', count: 2 },
        { date: '2026-12-09', count: 5 },
    ],
    repos: [],
};

function jsonResponse(payload: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
    } as unknown as Response;
}

describe('GitHubActivity', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        localStorage.clear();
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
        vi.unstubAllGlobals();
        localStorage.clear();
    });

    it('renders the fetched numbers and caches the payload', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({ data: ACTIVITY })),
        );

        await act(async () => {
            root = createRoot(container);
            root.render(<GitHubActivity />);
        });

        await vi.waitFor(() => {
            expect(container.textContent).toContain('活跃度');
        });
        expect(container.textContent).toContain('123');
        expect(localStorage.getItem('gh-activity:v1')).not.toBeNull();
    });

    it('uses a fresh cache without asking again', async () => {
        localStorage.setItem(
            'gh-activity:v1',
            JSON.stringify({ at: Date.now(), activity: ACTIVITY }),
        );
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        await act(async () => {
            root = createRoot(container);
            root.render(<GitHubActivity />);
        });

        await vi.waitFor(() => {
            expect(container.textContent).toContain('活跃度');
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('stays hidden when the endpoint is unavailable', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({}, 503)),
        );

        await act(async () => {
            root = createRoot(container);
            root.render(<GitHubActivity />);
        });

        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 20));
        });
        expect(container.textContent).not.toContain('活跃度');
    });
});
