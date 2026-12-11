'use client';

/**
 * Paints resolved annotation ranges without touching the article DOM.
 *
 * Preferred path: the CSS Custom Highlight API registers three named
 * highlights (`annotation`, `annotation-hover`, `annotation-active`) whose
 * colours live in `global.css`. Every browser that lacks it gets the fallback:
 * absolutely positioned `.annotation-overlay-rect` divs inside a layer that the
 * annotation feature owns.
 *
 * Hit-testing is intentionally *not* done here — highlight rectangles are
 * `pointer-events: none` — clicks are mapped through `textOffsetAtPoint()` on
 * the article scope, which works identically in both modes.
 */
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

import type { ResolvedAnnotation } from '../lib/anchor-resolver';
import {
    getClientRects,
    rangeFromOffsets,
    rectsToLines,
    toBox,
} from '../lib/range-utils';

export const HIGHLIGHT_BASE = 'annotation';
export const HIGHLIGHT_HOVER = 'annotation-hover';
export const HIGHLIGHT_ACTIVE = 'annotation-active';

export type HighlightMode = 'native' | 'overlay' | 'none';

export type UseArticleHighlightsOptions = {
    scopeRef: RefObject<HTMLElement | null>;
    overlayRef: RefObject<HTMLElement | null>;
    resolved: readonly ResolvedAnnotation[];
    activeId: string | null;
    hoveredId: string | null;
    enabled?: boolean;
};

export type UseArticleHighlightsResult = {
    mode: HighlightMode;
};

function supportsHighlightApi(): boolean {
    return (
        typeof CSS !== 'undefined' &&
        'highlights' in CSS &&
        typeof Highlight === 'function'
    );
}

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

export function useArticleHighlights(
    options: UseArticleHighlightsOptions,
): UseArticleHighlightsResult {
    const {
        scopeRef,
        overlayRef,
        resolved,
        activeId,
        hoveredId,
        enabled = true,
    } = options;
    const [nativeSupported, setNativeSupported] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setNativeSupported(supportsHighlightApi());
        setMounted(true);
    }, []);

    const mode: HighlightMode = !mounted
        ? 'none'
        : nativeSupported
          ? 'native'
          : 'overlay';

    // ------------------------------------------------------------ native path
    useEffect(() => {
        if (!enabled || !nativeSupported) return undefined;
        const scope = scopeRef.current;
        if (!scope || typeof CSS === 'undefined') return undefined;

        const registry = CSS.highlights;
        const rangesFor = (items: readonly ResolvedAnnotation[]): Range[] => {
            const ranges: Range[] = [];
            for (const item of items) {
                const range = rangeFromOffsets(scope, item.start, item.end);
                if (range) ranges.push(range);
            }
            return ranges;
        };

        const base = resolved.filter(
            (item) =>
                item.annotation.id !== activeId &&
                item.annotation.id !== hoveredId,
        );
        const hover = resolved.filter(
            (item) => item.annotation.id === hoveredId,
        );
        const active = resolved.filter(
            (item) => item.annotation.id === activeId,
        );

        const apply = (
            name: string,
            ranges: Range[],
            priority: number,
        ): void => {
            if (ranges.length === 0) {
                registry.delete(name);
                return;
            }
            const highlight = new Highlight(...ranges);
            highlight.priority = priority;
            registry.set(name, highlight);
        };

        apply(HIGHLIGHT_BASE, rangesFor(base), 1);
        apply(HIGHLIGHT_HOVER, rangesFor(hover), 2);
        apply(HIGHLIGHT_ACTIVE, rangesFor(active), 3);

        return () => {
            for (const name of [
                HIGHLIGHT_BASE,
                HIGHLIGHT_HOVER,
                HIGHLIGHT_ACTIVE,
            ]) {
                registry.delete(name);
            }
        };
    }, [enabled, nativeSupported, scopeRef, resolved, activeId, hoveredId]);

    // ----------------------------------------------------------- overlay path
    useEffect(() => {
        if (!enabled || nativeSupported) return undefined;
        const scope = scopeRef.current;
        const overlay = overlayRef.current;
        if (!scope || !overlay || typeof document === 'undefined')
            return undefined;

        let cancelFrame: (() => void) | null = null;

        const draw = (): void => {
            cancelFrame = null;
            while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
            const overlayRect = overlay.getBoundingClientRect();

            for (const item of resolved) {
                const range = rangeFromOffsets(scope, item.start, item.end);
                if (!range) continue;
                for (const box of rectsToLines(
                    getClientRects(range).map(toBox),
                )) {
                    const rect = document.createElement('div');
                    rect.className = 'annotation-overlay-rect';
                    rect.dataset.annotationId = item.annotation.id;
                    if (item.annotation.id === activeId)
                        rect.dataset.state = 'active';
                    else if (item.annotation.id === hoveredId)
                        rect.dataset.state = 'hover';
                    rect.style.top = `${box.top - overlayRect.top}px`;
                    rect.style.left = `${box.left - overlayRect.left}px`;
                    rect.style.width = `${box.width}px`;
                    rect.style.height = `${box.height}px`;
                    if (item.annotation.id === activeId) {
                        rect.style.background = 'var(--highlight-active)';
                    } else if (item.annotation.id === hoveredId) {
                        rect.style.background = 'var(--highlight-hover)';
                    }
                    overlay.appendChild(rect);
                }
            }
        };

        const schedule = (): void => {
            cancelFrame?.();
            cancelFrame = scheduleFrame(draw);
        };

        schedule();
        window.addEventListener('resize', schedule);

        const observer =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(() => schedule())
                : null;
        observer?.observe(scope);

        return () => {
            window.removeEventListener('resize', schedule);
            observer?.disconnect();
            cancelFrame?.();
            while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
        };
    }, [
        enabled,
        nativeSupported,
        scopeRef,
        overlayRef,
        resolved,
        activeId,
        hoveredId,
    ]);

    return { mode };
}
