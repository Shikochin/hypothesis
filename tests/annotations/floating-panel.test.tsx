// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnnotationComposer } from '@/features/annotations/components/AnnotationComposer';
import { AnnotationPopover } from '@/features/annotations/components/AnnotationPopover';
import { FloatingPanel } from '@/features/annotations/components/FloatingPanel';
import type { Box } from '@/features/annotations/lib/range-utils';
import type { AnnotationDto } from '@/features/annotations/types';

const VIEWPORT = { width: 1440, height: 950 };
const PANEL = { width: 368, height: 470 };
const HEADER_HEIGHT = 64;

function rect(width: number, height: number): DOMRect {
    return {
        top: 0,
        left: 0,
        right: width,
        bottom: height,
        width,
        height,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    } as DOMRect;
}

function anchorBox(overrides: Partial<Box> = {}): Box {
    const left = overrides.left ?? 480;
    const top = overrides.top ?? 478;
    const width = overrides.width ?? 60;
    const height = overrides.height ?? 22;
    return {
        top,
        left,
        width,
        height,
        right: overrides.right ?? left + width,
        bottom: overrides.bottom ?? top + height,
    };
}

describe('FloatingPanel geometry', () => {
    let root: Root | null = null;
    let container: HTMLElement;
    let onClose: () => void;

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            writable: true,
            value: VIEWPORT.width,
        });
        Object.defineProperty(window, 'innerHeight', {
            configurable: true,
            writable: true,
            value: VIEWPORT.height,
        });

        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
            function (this: Element) {
                if (this.hasAttribute('data-annotation-floating-panel')) {
                    return rect(PANEL.width, PANEL.height);
                }
                if (this instanceof HTMLElement && this.tagName === 'HEADER') {
                    return rect(VIEWPORT.width, HEADER_HEIGHT);
                }
                return rect(0, 0);
            },
        );

        document.body.innerHTML = '';
        container = document.createElement('div');
        document.body.appendChild(container);
        onClose = vi.fn();
    });

    afterEach(async () => {
        if (root) {
            await act(async () => {
                root?.unmount();
            });
            root = null;
        }
        vi.restoreAllMocks();
        document.body.innerHTML = '';
    });

    async function renderPanel(anchor: Box): Promise<HTMLElement> {
        await act(async () => {
            root = createRoot(container);
            root.render(
                <FloatingPanel
                    anchor={anchor}
                    onClose={onClose}
                    label="批注详情"
                >
                    <div style={{ height: 400 }}>面板内容</div>
                </FloatingPanel>,
            );
        });
        const panel = document.querySelector<HTMLElement>(
            '[data-annotation-floating-panel]',
        );
        expect(panel).not.toBeNull();
        return panel as HTMLElement;
    }

    it('renders into a body portal and becomes visible once measured', async () => {
        const panel = await renderPanel(anchorBox());
        expect(panel.parentElement).toBe(document.body);
        expect(panel.getAttribute('role')).toBe('dialog');
        expect(panel.getAttribute('aria-label')).toBe('批注详情');
        expect(panel.style.visibility).toBe('visible');
        expect(panel.style.maxHeight).not.toBe('');
    });

    it('clamps below the sticky header instead of hiding under it', async () => {
        const panel = await renderPanel(anchorBox({ top: 20, bottom: 42 }));
        const top = Number.parseFloat(panel.style.top);
        expect(top).toBeGreaterThanOrEqual(HEADER_HEIGHT + 8);
    });

    it('keeps the panel inside the bottom edge when the anchor is low', async () => {
        const panel = await renderPanel(anchorBox({ top: 700, bottom: 722 }));
        const top = Number.parseFloat(panel.style.top);
        const maxHeight = Number.parseFloat(panel.style.maxHeight);
        expect(top + Math.min(PANEL.height, maxHeight)).toBeLessThanOrEqual(
            VIEWPORT.height - 16 + 0.5,
        );
    });

    it('flips above the anchor when there is more room above', async () => {
        const anchor = anchorBox({ top: 860, bottom: 882 });
        const panel = await renderPanel(anchor);
        const top = Number.parseFloat(panel.style.top);
        expect(top).toBeLessThan(anchor.top);
    });

    it('clamps horizontally at both viewport edges', async () => {
        const right = await renderPanel(anchorBox({ left: 1400, right: 1460 }));
        expect(Number.parseFloat(right.style.left)).toBeLessThanOrEqual(
            VIEWPORT.width - 12 - PANEL.width + 0.5,
        );

        await act(async () => {
            root?.render(
                <FloatingPanel
                    anchor={anchorBox({ left: -40, right: 20 })}
                    onClose={onClose}
                    label="批注详情"
                >
                    <div style={{ height: 400 }}>面板内容</div>
                </FloatingPanel>,
            );
        });
        const left = document.querySelector<HTMLElement>(
            '[data-annotation-floating-panel]',
        );
        expect(
            Number.parseFloat(left?.style.left ?? '-1'),
        ).toBeGreaterThanOrEqual(12);
    });

    it('dismisses on Escape and on an outside pointer down', async () => {
        await renderPanel(anchorBox());

        await act(async () => {
            document.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape' }),
            );
        });
        expect(onClose).toHaveBeenCalledTimes(1);

        await act(async () => {
            document.body.dispatchEvent(
                new Event('pointerdown', { bubbles: true }),
            );
        });
        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it('does not dismiss for clicks inside the panel', async () => {
        const panel = await renderPanel(anchorBox());
        await act(async () => {
            panel.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        });
        expect(onClose).not.toHaveBeenCalled();
    });
});

function makeAnnotation(): AnnotationDto {
    return {
        id: 'annotation-1',
        articleSlug: 'text-anchoring',
        articleRevision: 'rev-1',
        contentHash: 'hash-1',
        selector: {
            exact: '被批注的文字',
            prefix: '',
            suffix: '',
            start: 4,
            end: 10,
        },
        selectedText: '被批注的文字',
        status: 'active',
        createdAt: '2026-12-10T08:00:00.000Z',
        updatedAt: '2026-12-10T08:00:00.000Z',
        author: {
            id: 'user-1',
            username: 'lin-reader',
            displayName: '林读者',
            avatarUrl: null,
            role: 'user',
        },
        commentCount: 1,
        isMine: false,
        canDelete: false,
        canModerate: false,
        isOrphaned: false,
        reportCount: 0,
    };
}

describe('AnnotationComposer / AnnotationPopover placement', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            writable: true,
            value: VIEWPORT.width,
        });
        Object.defineProperty(window, 'innerHeight', {
            configurable: true,
            writable: true,
            value: VIEWPORT.height,
        });
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
            function (this: Element) {
                if (this.hasAttribute('data-annotation-floating-panel')) {
                    return rect(PANEL.width, PANEL.height);
                }
                if (this instanceof HTMLElement && this.tagName === 'HEADER') {
                    return rect(VIEWPORT.width, HEADER_HEIGHT);
                }
                return rect(0, 0);
            },
        );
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
        vi.restoreAllMocks();
        document.body.innerHTML = '';
    });

    it('opens the composer on screen, below the header, for a high selection', async () => {
        await act(async () => {
            root = createRoot(container);
            root.render(
                <AnnotationComposer
                    anchor={anchorBox({ top: 150, bottom: 172 })}
                    selectedText="被批注的文字"
                    pending={false}
                    error={null}
                    onSubmit={vi.fn()}
                    onCancel={vi.fn()}
                />,
            );
        });

        const panel = document.querySelector<HTMLElement>(
            '[data-annotation-floating-panel]',
        );
        expect(panel).not.toBeNull();
        expect(panel?.style.visibility).toBe('visible');
        expect(
            Number.parseFloat(panel?.style.top ?? '-1'),
        ).toBeGreaterThanOrEqual(HEADER_HEIGHT + 8);
        expect(panel?.textContent).toContain('添加批注');
        expect(
            panel?.querySelector(
                'textarea[placeholder="这条批注想说些什么？"]',
            ),
        ).not.toBeNull();
    });

    it('caps the thread panel height and pins the reply composer', async () => {
        await act(async () => {
            root = createRoot(container);
            root.render(
                <AnnotationPopover
                    annotation={makeAnnotation()}
                    anchor={anchorBox({ top: 478, bottom: 500 })}
                    orphaned={false}
                    comments={[]}
                    commentsLoading={false}
                    commentsError={null}
                    replyCount={1}
                    onClose={vi.fn()}
                    onRetry={vi.fn()}
                    onReply={async () => ({ ok: true, comment: null })}
                    onDeleteComment={async () => ({ ok: true })}
                    onLikeComment={() => {}}
                />,
            );
        });

        const panel = document.querySelector<HTMLElement>(
            '[data-annotation-floating-panel]',
        );
        expect(panel).not.toBeNull();
        expect(panel?.style.visibility).toBe('visible');
        // Height cap leaves collision avoidance something to work with.
        expect(
            Number.parseFloat(panel?.style.maxHeight ?? '0'),
        ).toBeLessThanOrEqual(480);
        expect(panel?.getAttribute('aria-label')).toBe('批注详情');
        expect(panel?.textContent).toContain('还没有回复');
        // The reply box lives in the pinned footer, outside the scrolling thread body.
        const textareas = panel?.querySelectorAll('textarea') ?? [];
        expect(textareas.length).toBe(1);
        const footer = textareas[0]?.closest('.shrink-0');
        expect(footer).not.toBeNull();
    });
});
