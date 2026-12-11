'use client';

import { LockIcon, MessageSquarePlusIcon, PenLineIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import type { TextSelection } from '../hooks/useTextSelection';

export type AnnotationToolbarProps = {
    selection: TextSelection | null;
    annotationCount: number;
    /** Signed in, not banned. */
    canAnnotate: boolean;
    /** Signed in but restricted — shows a disabled affordance instead of a login link. */
    banned: boolean;
    loginHref: string;
    onCompose: () => void;
    className?: string;
};

const TOOLBAR_HALF_WIDTH = 132;

/**
 * Floating pill toolbar next to the selection.
 *
 * Appears for mouse *and* keyboard selections (the hook listens to
 * `selectionchange`). It disappears when the page scrolls away from the
 * selection or when the selection is cleared. Everything is focusable in DOM
 * order right after the article, so Tab reaches it without stealing focus from
 * the text a reader is selecting.
 */
export function AnnotationToolbar({
    selection,
    annotationCount,
    canAnnotate,
    banned,
    loginHref,
    onCompose,
    className,
}: AnnotationToolbarProps): ReactElement | null {
    const [scrolledAway, setScrolledAway] = useState(false);

    useEffect(() => {
        setScrolledAway(false);
    }, [selection]);

    useEffect(() => {
        if (!selection || typeof window === 'undefined') return undefined;
        const onScroll = () => setScrolledAway(true);
        window.addEventListener('scroll', onScroll, {
            passive: true,
            capture: true,
        });
        return () =>
            window.removeEventListener('scroll', onScroll, { capture: true });
    }, [selection]);

    if (!selection || scrolledAway) return null;

    const rect = selection.rect;
    const viewportWidth =
        typeof window === 'undefined' ? 1280 : window.innerWidth;
    const viewportHeight =
        typeof window === 'undefined' ? 800 : window.innerHeight;

    // Prefer above the selection; drop below when there is no room.
    const aboveTop = rect.top - 48;
    const top =
        aboveTop >= 8
            ? aboveTop
            : Math.min(rect.bottom + 8, viewportHeight - 56);
    const center = rect.left + rect.width / 2;
    const clampedCenter = Math.min(
        Math.max(center, TOOLBAR_HALF_WIDTH + 8),
        viewportWidth - TOOLBAR_HALF_WIDTH - 8,
    );

    return (
        <div
            role="toolbar"
            aria-label="批注操作"
            aria-orientation="horizontal"
            className={cn(
                'fixed z-40 flex items-center gap-1 rounded-full border border-line bg-surface px-1.5 py-1 shadow-card-md',
                className,
            )}
            style={{ top, left: clampedCenter, transform: 'translateX(-50%)' }}
            onMouseDown={(event) => {
                // Keep the text selection alive while the pointer is on the toolbar.
                event.preventDefault();
            }}
        >
            {canAnnotate ? (
                <Button
                    type="button"
                    size="sm"
                    variant="default"
                    onClick={onCompose}
                >
                    <PenLineIcon aria-hidden />
                    添加批注
                </Button>
            ) : banned ? (
                <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled
                    aria-disabled="true"
                >
                    <LockIcon aria-hidden />
                    账号受限，暂无法批注
                </Button>
            ) : (
                <Button asChild size="sm" variant="secondary">
                    <a href={loginHref}>
                        <LockIcon aria-hidden />
                        登录后可批注
                    </a>
                </Button>
            )}

            <span aria-hidden className="mx-0.5 h-4 w-px bg-line-strong/70" />

            <span className="flex items-center gap-1 px-1.5 text-[0.7rem] text-fg-subtle">
                <MessageSquarePlusIcon className="size-3" aria-hidden />
                {annotationCount} 条批注
            </span>
        </div>
    );
}
