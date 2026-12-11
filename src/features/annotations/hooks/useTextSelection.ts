'use client';

/**
 * Tracks the reader's text selection inside the annotation scope.
 *
 * Reacts to both `selectionchange` (keyboard selection, drag end) and `pointerup`
 * so a selection made with Shift+Arrow keys shows the toolbar exactly like a
 * mouse selection. Reads are throttled with `requestAnimationFrame`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import {
    describeSelection,
    getClientRects,
    getRangeBoundingBox,
    toBox,
    unionBox,
} from '../lib/range-utils';
import type { Box } from '../lib/range-utils';
import { canAnnotateSelection } from '../lib/text-anchor';

export type TextSelection = {
    text: string;
    start: number;
    end: number;
    /** Viewport-relative box of the selection; used to anchor the toolbar. */
    rect: Box;
};

export type UseTextSelectionResult = {
    selection: TextSelection | null;
    clear: () => void;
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

export function useTextSelection(
    scopeRef: RefObject<HTMLElement | null>,
): UseTextSelectionResult {
    const [selection, setSelection] = useState<TextSelection | null>(null);
    const cancelRef = useRef<(() => void) | null>(null);

    const read = useCallback(() => {
        const scope = scopeRef.current;
        if (!scope || typeof window === 'undefined') {
            setSelection(null);
            return;
        }

        const domSelection = window.getSelection();
        if (
            !domSelection ||
            domSelection.rangeCount === 0 ||
            domSelection.isCollapsed
        ) {
            setSelection(null);
            return;
        }

        const range = domSelection.getRangeAt(0);
        const described = describeSelection(scope, range);
        if (!described) {
            setSelection(null);
            return;
        }
        if (!canAnnotateSelection(described.text).ok) {
            setSelection(null);
            return;
        }

        const rect =
            unionBox(
                getClientRects(range)
                    .map(toBox)
                    .filter((box) => box.width > 0 || box.height > 0),
            ) ?? getRangeBoundingBox(range);
        if (!rect) {
            setSelection(null);
            return;
        }

        setSelection({
            text: described.text,
            start: described.start,
            end: described.end,
            rect,
        });
    }, [scopeRef]);

    const schedule = useCallback(() => {
        cancelRef.current?.();
        cancelRef.current = scheduleFrame(() => {
            cancelRef.current = null;
            read();
        });
    }, [read]);

    useEffect(() => {
        if (typeof document === 'undefined') return undefined;

        const onSelectionChange = () => schedule();
        const onPointerUp = () => schedule();

        document.addEventListener('selectionchange', onSelectionChange);
        document.addEventListener('pointerup', onPointerUp, true);
        document.addEventListener('keyup', onPointerUp, true);

        return () => {
            document.removeEventListener('selectionchange', onSelectionChange);
            document.removeEventListener('pointerup', onPointerUp, true);
            document.removeEventListener('keyup', onPointerUp, true);
            cancelRef.current?.();
            cancelRef.current = null;
        };
    }, [schedule]);

    const clear = useCallback(() => {
        if (typeof window !== 'undefined') {
            const domSelection = window.getSelection();
            if (domSelection && !domSelection.isCollapsed)
                domSelection.removeAllRanges();
        }
        setSelection(null);
    }, []);

    return { selection, clear };
}
