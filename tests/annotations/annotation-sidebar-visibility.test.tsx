// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnnotationLayer } from '@/features/annotations/components/AnnotationLayer';

/**
 * Annotations are an on-demand layer: the article never reserves space for the
 * list, and the list is closed until the reader opens it.
 *
 *   - wide screens (>= 1024px) pin a non-modal panel to the right gutter;
 *   - narrower screens keep the bottom sheet;
 *   - in both cases the default state is closed.
 */

const TRIGGER = 'button[aria-label^="打开批注列表"]';
const RAIL = 'aside[aria-label="批注"]';

function jsonResponse(payload: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => null },
        text: async () => JSON.stringify(payload),
    } as unknown as Response;
}

function stubFetch(): void {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url.includes('/api/auth/session')) {
                return jsonResponse({
                    data: { user: null, csrfToken: 'csrf-token' },
                });
            }
            if (url.includes('/api/annotations')) {
                return jsonResponse({
                    data: { annotations: [], viewer: null },
                });
            }
            return jsonResponse({ data: null });
        }),
    );
}

/** jsdom ships no matchMedia; the panel decides by the same 1024px query as CSS. */
function stubViewport(width: number): void {
    vi.stubGlobal('matchMedia', (query: string) => {
        const isMinWidth = query.includes('min-width');
        const limit = Number(query.match(/(\d+)px/)?.[1] ?? 0);
        return {
            media: query,
            matches: isMinWidth ? width >= limit : width < limit,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
        };
    });
}

function articleBody() {
    return (
        <div className="article-prose">
            <p>正文第一段。</p>
        </div>
    );
}

function renderArticle() {
    return (
        <AnnotationLayer articleSlug="text-anchoring" contentHash="hash-1">
            {articleBody()}
        </AnnotationLayer>
    );
}

describe('AnnotationSidebar visibility', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        document.body.innerHTML = '';
        container = document.createElement('div');
        document.body.appendChild(container);
        stubFetch();
    });

    afterEach(async () => {
        if (root) {
            await act(async () => {
                root?.unmount();
            });
            root = null;
        }
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    async function mount(): Promise<void> {
        await act(async () => {
            root = createRoot(container);
            root.render(renderArticle());
        });
    }

    function rail(): HTMLElement | null {
        return container.querySelector<HTMLElement>(RAIL);
    }

    async function openSidebar(): Promise<void> {
        await act(async () => {
            container.querySelector<HTMLElement>(TRIGGER)?.click();
        });
        await vi.waitFor(() => expect(rail()).not.toBeNull());
    }

    /** Let the panel's exit timer run (the slide-out is 200ms). */
    async function flushExit(): Promise<void> {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 240));
        });
    }

    it('server-renders the trigger and omits the unopened sidebar', () => {
        const html = renderToString(renderArticle());
        expect(html).not.toContain('aria-label="批注"');
        expect(html).toContain('aria-label="打开批注列表');
        expect(html).not.toContain('role="dialog"');
    });

    it('keeps the panel unmounted until the trigger is pressed', async () => {
        stubViewport(1440);
        await mount();

        const trigger = container.querySelector<HTMLElement>(TRIGGER);
        expect(trigger).not.toBeNull();
        expect(trigger?.classList.contains('hidden')).toBe(false);
        expect(rail()).toBeNull();
        expect(document.querySelector('[data-annotation-dim]')).toBeNull();
        expect(document.querySelector('[role="dialog"]')).toBeNull();
    });

    it('opens a right-hand panel on wide screens', async () => {
        stubViewport(1440);
        await mount();

        await openSidebar();

        const panel = rail();
        expect(panel?.classList.contains('hidden')).toBe(false);
        // The page behind the panel is dimmed, and the tint is the click-away layer.
        const dim = document.querySelector<HTMLElement>(
            '[data-annotation-dim]',
        );
        expect(dim?.classList.contains('opacity-100')).toBe(true);
        expect(dim?.classList.contains('pointer-events-none')).toBe(false);
        expect(panel?.classList.contains('flex')).toBe(true);
        // Docked to the edge, not a floating card.
        expect(panel?.classList.contains('inset-y-0')).toBe(true);
        expect(panel?.classList.contains('right-0')).toBe(true);
        expect(panel?.classList.contains('shadow-card-md')).toBe(false);
        // Non-modal: no dialog, and the article stays reachable.
        expect(document.querySelector('[role="dialog"]')).toBeNull();
        expect(container.textContent).toContain('还没有批注');
    });

    it('closes the wide panel from its own button and from Escape', async () => {
        stubViewport(1440);
        await mount();

        await openSidebar();
        await act(async () => {
            container
                .querySelector<HTMLElement>('button[aria-label="收起批注"]')
                ?.click();
        });
        await flushExit();
        expect(rail()?.classList.contains('hidden')).toBe(true);

        await openSidebar();
        expect(rail()?.classList.contains('hidden')).toBe(false);

        await act(async () => {
            window.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape' }),
            );
        });
        await flushExit();
        expect(rail()?.classList.contains('hidden')).toBe(true);
    });

    it('closes from the dimmed page, keeping the slide-out', async () => {
        stubViewport(1440);
        await mount();

        await openSidebar();

        await act(async () => {
            document
                .querySelector<HTMLElement>('[data-annotation-dim]')
                ?.click();
        });

        // Still laid out (and animating out) right after the click.
        expect(rail()?.classList.contains('hidden')).toBe(false);
        expect(rail()?.getAttribute('data-state')).toBe('closed');

        await flushExit();
        expect(rail()?.classList.contains('hidden')).toBe(true);
    });

    it('switches to the panel exactly at lg, where the table of contents starts', async () => {
        stubViewport(1024);
        await mount();

        await openSidebar();

        expect(rail()?.classList.contains('hidden')).toBe(false);
        expect(document.querySelector('[role="dialog"]')).toBeNull();
    });

    it('keeps the bottom sheet below lg, the table of contents breakpoint', async () => {
        stubViewport(1000);
        await mount();

        await openSidebar();

        // The sheet is the only surface at this width; the aside stays out of play.
        const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
        expect(dialog).not.toBeNull();
        expect(rail()?.classList.contains('hidden')).toBe(true);
        expect(
            container
                .querySelector<HTMLElement>(TRIGGER)
                ?.classList.contains('hidden'),
        ).toBe(true);

        // On phones the trigger clears the site dock; from sm the corner is free.
        const trigger = container.querySelector<HTMLElement>(TRIGGER);
        expect(trigger?.classList.contains('bottom-20')).toBe(true);
        expect(trigger?.classList.contains('sm:bottom-5')).toBe(true);

        // No banner of its own and no refresh control: the list header carries the
        // name and the close button.
        expect(
            dialog?.querySelector('button[aria-label="收起批注"]'),
        ).not.toBeNull();
        expect(
            dialog?.querySelector('button[aria-label="刷新批注"]'),
        ).toBeNull();
        expect(dialog?.querySelector('button[aria-label="关闭"]')).toBeNull();
        const description = dialog?.querySelector('p');
        expect(description?.className).toContain('sr-only');
    });
});
