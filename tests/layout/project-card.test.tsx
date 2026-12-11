// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProjectCard } from '@/components/portfolio/project-card';
import type { PortfolioConfig } from '@/content/types';

type Project = PortfolioConfig['projects'][number];

const project = (extra: Partial<Project> = {}): Project => ({
    title: 'maimaid',
    description: 'Yet another maimai essential tools collection.',
    tags: ['Kotlin', 'Swift'],
    repo: 'https://github.com/rhythmeta/maimaid',
    ...extra,
});

function jsonResponse(payload: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 400,
        status,
        json: async () => payload,
    } as unknown as Response;
}

/**
 * A card is exactly as tall as its content (the home page masonry relies on
 * that), and shows license and stars only once GitHub has answered.
 */
describe('ProjectCard', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    async function mount(item: Project): Promise<void> {
        await act(async () => {
            root = createRoot(container);
            root.render(<ProjectCard project={item} />);
        });
    }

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
        document.body.innerHTML = '';
    });

    it('serves no repository numbers in the HTML', () => {
        const html = renderToString(<ProjectCard project={project()} />);
        expect(html).toContain('maimaid');
        expect(html).not.toContain('GitHub 星标数');
        expect(html).toContain('data-slot="skeleton"');
    });

    it('shows the license and the star count once GitHub answers', async () => {
        const fetch = vi.fn(async () =>
            jsonResponse({
                stargazers_count: 1234,
                license: { spdx_id: 'GPL-3.0' },
            }),
        );
        vi.stubGlobal('fetch', fetch);

        await mount(project());

        await vi.waitFor(() =>
            expect(container.textContent).toContain('1,234'),
        );
        expect(fetch).toHaveBeenCalledWith(
            'https://api.github.com/repos/rhythmeta/maimaid',
            expect.objectContaining({
                headers: { Accept: 'application/vnd.github+json' },
            }),
        );
        expect(container.textContent).toContain('GPL-3.0');
        expect(container.textContent).toContain('1,234');
        expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
    });

    it('shows stars without a license', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () =>
                jsonResponse({ stargazers_count: 0, license: null }),
            ),
        );
        await mount(project());
        await vi.waitFor(() => expect(container.textContent).toContain('0'));
        expect(container.textContent).not.toContain('许可证');
    });

    it('stays without the row when GitHub refuses', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({ message: 'rate limited' }, 403)),
        );
        await mount(project());
        expect(container.textContent).toContain('maimaid');
        expect(container.textContent).not.toContain('GitHub 星标数');
        await vi.waitFor(() =>
            expect(
                container.querySelector('[data-slot="skeleton"]'),
            ).toBeNull(),
        );
    });

    it('reuses a cached answer instead of asking GitHub again', async () => {
        const fetch = vi.fn(async () =>
            jsonResponse({ stargazers_count: 13, license: { spdx_id: 'MIT' } }),
        );
        vi.stubGlobal('fetch', fetch);
        await mount(project());
        await vi.waitFor(() => expect(container.textContent).toContain('MIT'));
        expect(fetch).toHaveBeenCalledTimes(1);

        await act(async () => {
            root?.unmount();
            root = null;
        });
        await mount(project());

        await vi.waitFor(() => expect(container.textContent).toContain('MIT'));
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(container.textContent).toContain('13');
    });

    it('asks nothing for a project without a repository or with a non-GitHub one', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);

        await mount(project({ repo: undefined }));
        await act(async () => {
            root?.unmount();
            root = null;
        });
        await mount(project({ repo: 'https://gitlab.com/a/b' }));

        expect(fetch).not.toHaveBeenCalled();
        expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
    });

    it('does not stretch to the height of its neighbour', () => {
        const html = renderToString(<ProjectCard project={project()} />);
        expect(html).not.toContain('h-full');
        // Whole card inside a multi-column layout, with its own bottom gap.
        expect(html).toContain('break-inside-avoid');
        expect(html).toContain('mb-4');
    });
});
