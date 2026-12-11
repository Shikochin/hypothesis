// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnnotationLayer } from '@/features/annotations/components/AnnotationLayer';

/**
 * The article page is a server component, so the layer must render its body
 * untouched on the server: no `<mark>`, no per-node wrappers, no duplicated
 * prose container. The client tests below then prove the same body survives
 * annotation state updates (session, annotation list, selection toolbar).
 */

/** jsdom has no layout; install a viewport box so range geometry is testable. */
function installRangeGeometry(box: DOMRect): () => void {
    const prototype = Range.prototype as unknown as Record<string, unknown>;
    const hadBounding = Object.prototype.hasOwnProperty.call(
        prototype,
        'getBoundingClientRect',
    );
    const hadRects = Object.prototype.hasOwnProperty.call(
        prototype,
        'getClientRects',
    );
    const previousBounding = prototype.getBoundingClientRect;
    const previousRects = prototype.getClientRects;

    prototype.getBoundingClientRect = () => box;
    prototype.getClientRects = () =>
        Object.assign([box], {
            item: (index: number) => (index === 0 ? box : null),
        }) as unknown as DOMRectList;

    return () => {
        if (hadBounding) prototype.getBoundingClientRect = previousBounding;
        else delete prototype.getBoundingClientRect;
        if (hadRects) prototype.getClientRects = previousRects;
        else delete prototype.getClientRects;
    };
}

function jsonResponse(payload: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => null },
        text: async () => JSON.stringify(payload),
    } as unknown as Response;
}

const ARTICLE_TEXT = '正文第一段。第二段内容。';

function articleBody() {
    return (
        <div className="article-prose">
            <p>正文第一段。</p>
            <p>第二段内容。</p>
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

describe('AnnotationLayer (server render)', () => {
    const html = renderToString(renderArticle());

    it('mounts the annotation scope around the article body', () => {
        expect(html).toContain('data-annotation-scope');
        expect(html).toContain('data-annotation-root');
        expect(html).toContain('正文第一段。');
        expect(html).toContain('第二段内容。');
    });

    it('never injects highlight markup into the article', () => {
        expect(html).not.toContain('<mark');
        expect(html).not.toContain('annotation-overlay-rect');
    });

    it('renders the prose container exactly once', () => {
        expect(html.split('article-prose')).toHaveLength(2);
    });

    it('renders the entry point before loading the annotation sidebar', () => {
        expect(html).not.toContain('aria-label="批注"');
        expect(html).toContain('aria-label="打开批注列表');
        expect(html).toContain('aria-live="polite"');
    });
});

describe('AnnotationLayer (client mount)', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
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
        document.body.innerHTML = '';
    });

    it('keeps the article readable and measures the text without mutating it', async () => {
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

        await act(async () => {
            root = createRoot(container);
            root.render(renderArticle());
        });

        await vi.waitFor(() => {
            expect(fetch).toHaveBeenCalledWith(
                expect.stringContaining('/api/annotations'),
                expect.anything(),
            );
        });

        const scope = container.querySelector('[data-annotation-scope]');
        expect(scope).not.toBeNull();
        // Same DOM nodes the server sent: one prose container, no wrappers, no marks.
        expect(scope?.querySelectorAll('.article-prose')).toHaveLength(1);
        expect(scope?.textContent).toBe(ARTICLE_TEXT);
        expect(
            scope?.querySelectorAll('span[data-annotation-id]'),
        ).toHaveLength(0);
        expect(scope?.getAttribute('style')).toBeNull();
        expect(document.querySelector('mark')).toBeNull();
        expect(container.textContent).toContain('正文第一段。');
    });

    it('shows a login affordance instead of the composer for anonymous readers', async () => {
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

        await act(async () => {
            root = createRoot(container);
            root.render(renderArticle());
        });

        await vi.waitFor(() => {
            expect(fetch).toHaveBeenCalledWith(
                '/api/auth/session',
                expect.anything(),
            );
        });

        const scope = container.querySelector('[data-annotation-scope]');
        const paragraph = scope?.querySelector('p');
        expect(paragraph?.firstChild).not.toBeNull();

        const restoreGeometry = installRangeGeometry({
            top: 120,
            left: 40,
            right: 140,
            bottom: 140,
            width: 100,
            height: 20,
            x: 40,
            y: 120,
            toJSON: () => ({}),
        } as DOMRect);
        try {
            await act(async () => {
                const range = document.createRange();
                range.setStart(paragraph?.firstChild as Node, 0);
                range.setEnd(paragraph?.firstChild as Node, 5);
                const selection = window.getSelection();
                selection?.removeAllRanges();
                selection?.addRange(range);
                document.dispatchEvent(new Event('selectionchange'));
            });

            // The selection reader is throttled through rAF/setTimeout.
            await act(async () => {
                await new Promise((resolve) => setTimeout(resolve, 80));
            });

            const toolbar = container.querySelector(
                '[role="toolbar"][aria-label="批注操作"]',
            );
            expect(toolbar).not.toBeNull();
            const link = toolbar?.querySelector('a');
            expect(link?.textContent).toContain('登录后可批注');
            expect(link?.getAttribute('href')).toContain(
                '/api/auth/github?returnTo=',
            );
            // Reading is never gated on login.
            expect(scope?.textContent).toBe(ARTICLE_TEXT);
        } finally {
            restoreGeometry();
        }
    });

    it('degrades to a quiet inline error with retry when the list request fails', async () => {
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
                    return jsonResponse(
                        {
                            error: {
                                code: 'server_error',
                                message: '数据库暂时不可用',
                            },
                        },
                        500,
                    );
                }
                return jsonResponse({ data: null });
            }),
        );

        await act(async () => {
            root = createRoot(container);
            root.render(renderArticle());
        });

        await vi.waitFor(() => {
            expect(container.textContent).toContain('批注加载失败');
        });

        expect(
            container.querySelector('[role="alert"]')?.textContent,
        ).toContain('重试');
        const scope = container.querySelector('[data-annotation-scope]');
        expect(scope?.textContent).toBe(ARTICLE_TEXT);
    });
});
