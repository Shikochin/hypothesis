// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnnotationPopover } from '@/features/annotations/components/AnnotationPopover';
import type { AnnotationDto } from '@/features/annotations/types';

/**
 * Narrow screens put the annotation detail in a bottom sheet. That sheet has no
 * banner of its own — the header row carries the title and the close button, so
 * the close can never float over the header's border.
 */

function stubViewport(width: number): void {
    vi.stubGlobal('matchMedia', (query: string) => {
        const limit = Number(query.match(/(\d+)px/)?.[1] ?? 0);
        const isMax = query.includes('max-width');
        return {
            media: query,
            matches: isMax ? width <= limit : width >= limit,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
        };
    });
}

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

function renderPopover(onClose: () => void = () => {}) {
    return (
        <AnnotationPopover
            annotation={makeAnnotation()}
            anchor={{
                top: 100,
                left: 40,
                width: 100,
                height: 20,
                right: 140,
                bottom: 120,
            }}
            orphaned={false}
            comments={[]}
            commentsLoading={false}
            commentsError={null}
            replyCount={0}
            onClose={onClose}
            onRetry={() => {}}

            onReply={async () => ({ ok: true, comment: null })}
            onDeleteComment={async () => ({ ok: true })}
            onLikeComment={() => {}}
        />
    );
}

describe('AnnotationPopover (narrow sheet)', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        document.body.innerHTML = '';
        container = document.createElement('div');
        document.body.appendChild(container);
        stubViewport(390);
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

    it('keeps the close button inside the header row', async () => {
        await act(async () => {
            root = createRoot(container);
            root.render(renderPopover());
        });

        const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
        expect(dialog).not.toBeNull();

        const header = dialog?.querySelector<HTMLElement>(
            '[data-slot="sheet-header"]',
        );
        expect(header?.textContent).toContain('批注详情');

        const close = dialog?.querySelector<HTMLElement>(
            'button[aria-label="关闭"]',
        );
        expect(close).not.toBeNull();
        // Same row as the title, so it cannot straddle the header's border.
        expect(header?.contains(close ?? null)).toBe(true);
        expect(
            dialog?.querySelectorAll('button[aria-label="关闭"]'),
        ).toHaveLength(1);
    });

    it("waits for the sheet's exit before telling the layer to unmount", async () => {
        const onClose = vi.fn();
        await act(async () => {
            root = createRoot(container);
            root.render(renderPopover(onClose));
        });

        // Opening never reports a close.
        expect(onClose).not.toHaveBeenCalled();

        await act(async () => {
            document
                .querySelector<HTMLElement>('button[aria-label="关闭"]')
                ?.click();
        });

        // The sheet starts closing (Radix plays the slide-out), and the parent is
        // only released once the dialog has actually gone.
        await vi.waitFor(() => {
            expect(onClose).toHaveBeenCalled();
        });
        expect(document.querySelector('[role="dialog"]')).toBeNull();
    });

    it('still keeps the thread body inset from the sheet edge', async () => {
        await act(async () => {
            root = createRoot(container);
            root.render(renderPopover());
        });

        const body = document.querySelector<HTMLElement>(
            '[role="dialog"] .overflow-y-auto',
        );
        expect(body?.className).toContain('px-4');
    });
});
