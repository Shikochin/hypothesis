'use client';

import { XIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import type { Box } from '../lib/range-utils';

/** Layout effects do not run during SSR; fall back to an effect on the server. */
const useIsomorphicLayoutEffect =
    typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** Distance between the anchor and the panel. */
const ANCHOR_GAP = 10;
const SIDE_INSET = 12;
const BOTTOM_INSET = 16;
/** Extra breathing room below the sticky site header. */
const HEADER_MARGIN = 8;
const DEFAULT_HEADER_HEIGHT = 64;

export type FloatingPanelProps = {
    /** Viewport box the panel should attach to (selection or highlight). */
    anchor: Box;
    /** Called for Escape, outside pointer down, and the built-in close button. */
    onClose: () => void;
    children: ReactNode;
    /** Preferred horizontal alignment relative to the anchor. */
    align?: 'start' | 'center';
    /** Width utility classes; keep the panel inside the viewport with `min()`. */
    widthClassName?: string;
    /** Hard cap in px; the panel is also capped at 60vh and at the free space. */
    maxHeight?: number;
    role?: 'dialog' | 'region';
    label?: string;
    labelledBy?: string;
    describedBy?: string;
    /** Focus the panel itself on mount. Off when a child manages focus. */
    autoFocus?: boolean;
    showCloseButton?: boolean;
    className?: string;
};

function scheduleFrame(callback: () => void): () => void {
    if (
        typeof window === 'undefined' ||
        typeof window.requestAnimationFrame !== 'function'
    ) {
        const timer = setTimeout(callback, 16);
        return () => clearTimeout(timer);
    }
    const frame = window.requestAnimationFrame(callback);
    return () => window.cancelAnimationFrame(frame);
}

function readHeaderHeight(): number {
    if (typeof document === 'undefined') return DEFAULT_HEADER_HEIGHT;
    const root = document.documentElement;
    const raw = getComputedStyle(root)
        .getPropertyValue('--header-height')
        .trim();
    if (!raw) return DEFAULT_HEADER_HEIGHT;
    const value = Number.parseFloat(raw);
    if (!Number.isFinite(value)) return DEFAULT_HEADER_HEIGHT;
    if (raw.endsWith('rem')) {
        const rootFontSize =
            Number.parseFloat(getComputedStyle(root).fontSize) || 16;
        return value * rootFontSize;
    }
    return value;
}

/**
 * A bounded, viewport-clamped floating panel anchored to a range.
 *
 * Radix's own popover is not used here on purpose: a panel taller than the space
 * above its anchor needs a *known* height before collision avoidance can do its
 * job. This component measures itself first, caps its height (30rem / 60vh /
 * the free space below the sticky header), then flips and clamps into the
 * viewport, so a panel can never be pushed off-screen or under the header.
 *
 * Layout contract for children: header (border-b) + a scrollable body
 * (`FloatingPanelBody`) + pinned footer. Use the exported body helper or a
 * `min-h-0 flex-1 overflow-y-auto` div.
 */
export function FloatingPanel({
    anchor,
    onClose,
    children,
    align = 'center',
    widthClassName,
    maxHeight = 480,
    role = 'dialog',
    label,
    labelledBy,
    describedBy,
    autoFocus = true,
    showCloseButton = false,
    className,
}: FloatingPanelProps): ReactElement | null {
    const panelRef = useRef<HTMLDivElement | null>(null);
    const [mounted, setMounted] = useState(false);
    const [placed, setPlaced] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Position: measure, cap the height, flip, then clamp to the viewport.
    // A ResizeObserver re-runs the same clamp whenever the panel grows later
    // (a thread arrives asynchronously, a reply composer appears, text wraps on a
    // narrow viewport), so the pinned footer can never end up outside the screen.
    useIsomorphicLayoutEffect(() => {
        if (!mounted) return undefined;
        const panel = panelRef.current;
        if (!panel) return undefined;

        let frame: (() => void) | null = null;

        const update = (): void => {
            const viewportWidth = window.innerWidth;
            const viewportHeight = window.innerHeight;
            const headerHeight =
                (document
                    .querySelector<HTMLElement>('header')
                    ?.getBoundingClientRect().height ?? readHeaderHeight()) +
                HEADER_MARGIN;
            const topInset = Math.max(HEADER_MARGIN, headerHeight);
            const freeHeight = viewportHeight - topInset - BOTTOM_INSET;
            const cappedHeight = Math.max(
                160,
                Math.min(maxHeight, viewportHeight * 0.6, freeHeight),
            );

            panel.style.maxHeight = `${Math.round(cappedHeight)}px`;
            const panelRect = panel.getBoundingClientRect();
            const height = Math.min(panelRect.height, cappedHeight);

            const spaceBelow =
                viewportHeight - BOTTOM_INSET - (anchor.bottom + ANCHOR_GAP);
            const spaceAbove = anchor.top - ANCHOR_GAP - topInset;
            const preferBelow =
                spaceBelow >= Math.min(height, 180) || spaceBelow >= spaceAbove;
            const desiredTop = preferBelow
                ? anchor.bottom + ANCHOR_GAP
                : anchor.top - ANCHOR_GAP - height;
            const maxTop = Math.max(
                topInset,
                viewportHeight - BOTTOM_INSET - height,
            );
            const top = Math.min(Math.max(desiredTop, topInset), maxTop);

            const width = panelRect.width;
            const desiredLeft =
                align === 'start'
                    ? anchor.left
                    : anchor.left + anchor.width / 2 - width / 2;
            const maxLeft = Math.max(
                SIDE_INSET,
                viewportWidth - SIDE_INSET - width,
            );
            const left = Math.min(Math.max(desiredLeft, SIDE_INSET), maxLeft);

            panel.style.top = `${Math.round(top)}px`;
            panel.style.left = `${Math.round(left)}px`;
            setPlaced(true);
        };

        const schedule = (): void => {
            frame?.();
            frame = scheduleFrame(update);
        };

        update();

        const observer =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(() => schedule())
                : null;
        observer?.observe(panel);

        window.addEventListener('resize', schedule);
        const visualViewport = window.visualViewport;
        visualViewport?.addEventListener('resize', schedule);

        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', schedule);
            visualViewport?.removeEventListener('resize', schedule);
            frame?.();
            frame = null;
        };
    }, [mounted, anchor, align, maxHeight]);

    // Dismissal: Escape and a pointer down anywhere outside the panel.
    useEffect(() => {
        if (!mounted) return undefined;

        const onPointerDown = (event: PointerEvent): void => {
            const panel = panelRef.current;
            const target = event.target as Node | null;
            if (panel && target && panel.contains(target)) return;
            onClose();
        };
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            onClose();
        };

        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [mounted, onClose]);

    useEffect(() => {
        if (!mounted || !autoFocus) return;
        panelRef.current?.focus({ preventScroll: true });
    }, [mounted, autoFocus]);

    if (!mounted || typeof document === 'undefined') return null;

    return createPortal(
        <div
            ref={panelRef}
            role={role}
            aria-label={labelledBy ? undefined : label}
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            tabIndex={-1}
            data-annotation-floating-panel=""
            className={cn(
                'fixed z-50 flex flex-col overflow-hidden rounded-lg border border-line bg-surface text-fg shadow-card-lg outline-none',
                'animate-in fade-in-0 zoom-in-95',
                widthClassName,
                className,
            )}
            style={{ visibility: placed ? 'visible' : 'hidden' }}
        >
            {children}
            {showCloseButton ? (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="absolute right-2 top-2"
                    aria-label="关闭"
                    title="关闭"
                    onClick={onClose}
                >
                    <XIcon aria-hidden />
                </Button>
            ) : null}
        </div>,
        document.body,
    );
}

export type FloatingPanelBodyProps = {
    children: ReactNode;
    className?: string;
};

/** Scrollable middle section; keeps the footer pinned. */
export function FloatingPanelBody({
    children,
    className,
}: FloatingPanelBodyProps): ReactElement {
    return (
        <div
            className={cn(
                'min-h-0 flex-1 overflow-y-auto overscroll-contain',
                className,
            )}
        >
            {children}
        </div>
    );
}

export type FloatingPanelFooterProps = {
    children: ReactNode;
    className?: string;
};

export function FloatingPanelFooter({
    children,
    className,
}: FloatingPanelFooterProps): ReactElement {
    return (
        <div className={cn('shrink-0 border-t border-line/70', className)}>
            {children}
        </div>
    );
}
