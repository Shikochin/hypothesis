/**
 * Character offsets ↔ DOM `Range` mapping inside the article text container.
 *
 * Both directions use one definition of "the article text": the concatenation
 * of every text node under the container, *excluding* the subtrees listed in
 * {@link DEFAULT_IGNORE_SELECTOR}. Storing a selector against that flattened
 * string keeps anchors stable no matter how the body is split into elements.
 *
 * Nothing in here mutates the DOM: ranges are created ad hoc and handed to the
 * CSS Custom Highlight API (or measured for the overlay fallback).
 */

/** Subtrees whose text must never become part of an annotation. Tables are allowed. */
export const DEFAULT_IGNORE_SELECTOR =
    '[data-annotation-ignore], pre, code, video, iframe, svg, canvas, script, style, noscript';

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

/** A text node plus the character offsets it occupies in the flattened text. */
export type TextSegment = {
    node: Text;
    start: number;
    end: number;
};

/** A rectangle in viewport coordinates. `DOMRect` is structurally compatible. */
export type Box = {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
};

type CaretDocument = Document & {
    caretPositionFromPoint?: (x: number, y: number) => CaretPosition | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

// ------------------------------------------------------------------ index

/** Flattened text of a container plus the offsets of every contributing node. */
export type OffsetIndex = {
    segments: TextSegment[];
    text: string;
    ignoreSelector: string;
    /** Character offset of a DOM boundary, or `null` when it is not annotatable. */
    offsetAt(node: Node, offset: number): number | null;
};

/** Build the text/offset index for `container`. */
export function buildOffsetIndex(
    container: Node,
    ignoreSelector: string = DEFAULT_IGNORE_SELECTOR,
): OffsetIndex {
    const segments = collectTextSegments(container, ignoreSelector);
    const text = segments
        .map((segment) => segment.node.nodeValue ?? '')
        .join('');
    return {
        segments,
        text,
        ignoreSelector,
        offsetAt(node: Node, offset: number): number | null {
            return offsetAtInIndex(
                segments,
                node,
                offset,
                container,
                ignoreSelector,
            );
        },
    };
}

export function collectTextSegments(
    container: Node,
    ignoreSelector: string = DEFAULT_IGNORE_SELECTOR,
): TextSegment[] {
    const segments: TextSegment[] = [];
    let cursor = 0;

    const visit = (node: Node): void => {
        if (node.nodeType === TEXT_NODE) {
            const value = node.nodeValue ?? '';
            if (!value) return;
            const textNode = node as Text;
            segments.push({
                node: textNode,
                start: cursor,
                end: cursor + value.length,
            });
            cursor += value.length;
            return;
        }
        if (node.nodeType !== ELEMENT_NODE) return;
        const element = node as Element;
        if (element.matches(ignoreSelector)) return;
        for (const child of Array.from(element.childNodes)) visit(child);
    };

    if (container.nodeType === ELEMENT_NODE) {
        if ((container as Element).matches(ignoreSelector)) return segments;
        for (const child of Array.from(container.childNodes)) visit(child);
    } else {
        visit(container);
    }

    return segments;
}

/** Flattened text of `container`, using the same rules as the offset index. */
export function getScopeText(
    container: Node,
    ignoreSelector: string = DEFAULT_IGNORE_SELECTOR,
): string {
    return buildOffsetIndex(container, ignoreSelector).text;
}

/**
 * Character offset of the DOM boundary `(node, offset)` inside `container`.
 * Returns `null` for boundaries that live inside an ignored subtree.
 */
export function getTextOffset(
    container: Element,
    node: Node,
    offset: number,
    ignoreSelector: string = DEFAULT_IGNORE_SELECTOR,
): number | null {
    if (!container || !node) return null;
    if (node !== container && !container.contains(node)) return null;
    return buildOffsetIndex(container, ignoreSelector).offsetAt(node, offset);
}

function offsetAtInIndex(
    segments: readonly TextSegment[],
    node: Node,
    offset: number,
    container: Node,
    ignoreSelector: string,
): number | null {
    if (findIgnoredAncestor(node, container, ignoreSelector)) return null;

    if (node.nodeType === TEXT_NODE) {
        const segment = segments.find((entry) => entry.node === node);
        if (!segment) return null;
        const value = node.nodeValue ?? '';
        const local = clampInt(offset, 0, value.length);
        return segment.start + local;
    }

    if (node.nodeType === ELEMENT_NODE) {
        const element = node as Element;
        const children = Array.from(element.childNodes);
        const boundary = clampInt(offset, 0, children.length);

        // Text before the boundary inside this element wins: the boundary then sits
        // at the end of that text.
        for (let index = boundary - 1; index >= 0; index -= 1) {
            const child = children[index];
            if (!child || isIgnoredNode(child, container, ignoreSelector))
                continue;
            const within = segmentsWithin(segments, child);
            if (within) return within.last.end;
        }

        for (let index = boundary; index < children.length; index += 1) {
            const child = children[index];
            if (!child || isIgnoredNode(child, container, ignoreSelector))
                continue;
            const within = segmentsWithin(segments, child);
            if (within) return within.first.start;
        }

        return nextSegmentStart(segments, element);
    }

    return null;
}

// ---------------------------------------------------------------- ranges

/** DOM range for `[start, end)` in the flattened text, or `null` when impossible. */
export function rangeFromOffsets(
    container: Element,
    start: number,
    end: number,
    ignoreSelector: string = DEFAULT_IGNORE_SELECTOR,
): Range | null {
    return rangeFromIndex(
        buildOffsetIndex(container, ignoreSelector),
        start,
        end,
    );
}

export function rangeFromIndex(
    index: OffsetIndex,
    start: number,
    end: number,
): Range | null {
    if (typeof document === 'undefined') return null;
    const total = index.text.length;
    if (total === 0 || !Number.isFinite(start) || !Number.isFinite(end))
        return null;

    const from = clampInt(start, 0, total);
    const to = clampInt(end, 0, total);
    if (from >= to) return null;

    const startPosition = locateOffset(index.segments, from);
    const endPosition = locateOffset(index.segments, to);
    if (!startPosition || !endPosition) return null;

    const range = document.createRange();
    range.setStart(startPosition.node, startPosition.offset);
    range.setEnd(endPosition.node, endPosition.offset);
    return range;
}

type SegmentPosition = { node: Text; offset: number };

function locateOffset(
    segments: readonly TextSegment[],
    offset: number,
): SegmentPosition | null {
    for (const segment of segments) {
        if (offset < segment.end) {
            return { node: segment.node, offset: offset - segment.start };
        }
    }
    const last = segments[segments.length - 1];
    if (!last) return null;
    return { node: last.node, offset: (last.node.nodeValue ?? '').length };
}

export function getClientRects(range: Range | null): DOMRect[] {
    if (!range || typeof range.getClientRects !== 'function') return [];
    try {
        return Array.from(range.getClientRects()).filter(
            (rect) => rect.width > 0 || rect.height > 0,
        );
    } catch {
        return [];
    }
}

export function getRangeBoundingBox(range: Range | null): Box | null {
    if (!range || typeof range.getBoundingClientRect !== 'function')
        return null;
    try {
        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return null;
        return toBox(rect);
    } catch {
        return null;
    }
}

export function toBox(rect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
}): Box {
    return {
        top: rect.top,
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
    };
}

export function unionBox(boxes: readonly Box[]): Box | null {
    if (boxes.length === 0) return null;
    let top = Infinity;
    let left = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const box of boxes) {
        top = Math.min(top, box.top);
        left = Math.min(left, box.left);
        right = Math.max(right, box.right);
        bottom = Math.max(bottom, box.bottom);
    }
    if (!Number.isFinite(top) || !Number.isFinite(left)) return null;
    return {
        top,
        left,
        right,
        bottom,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
    };
}

/**
 * Merge rectangles that share a visual line into one box per line.
 * Used by the overlay fallback so a wrapped highlight is not 12 slivers.
 */
export function rectsToLines(rects: readonly Box[]): Box[] {
    type Line = { top: number; bottom: number; left: number; right: number };
    const lines: Line[] = [];

    for (const rect of rects) {
        if (rect.width <= 0 || rect.height <= 0) continue;
        const line = lines.find((candidate) => {
            const overlap =
                Math.min(rect.bottom, candidate.bottom) -
                Math.max(rect.top, candidate.top);
            const shortest = Math.min(
                rect.height,
                candidate.bottom - candidate.top,
            );
            return overlap > 0 && overlap >= shortest * 0.5;
        });
        if (line) {
            line.top = Math.min(line.top, rect.top);
            line.bottom = Math.max(line.bottom, rect.bottom);
            line.left = Math.min(line.left, rect.left);
            line.right = Math.max(line.right, rect.right);
        } else {
            lines.push({
                top: rect.top,
                bottom: rect.bottom,
                left: rect.left,
                right: rect.right,
            });
        }
    }

    return lines
        .sort((a, b) => a.top - b.top || a.left - b.left)
        .map((line) => ({
            top: line.top,
            left: line.left,
            right: line.right,
            bottom: line.bottom,
            width: Math.max(0, line.right - line.left),
            height: Math.max(0, line.bottom - line.top),
        }));
}

// ------------------------------------------------------------- guards

/** True when both ends of `range` live inside `scope`. */
export function isRangeInsideScope(range: Range, scope: Element): boolean {
    if (!range || !scope) return false;
    const startsInside =
        range.startContainer === scope || scope.contains(range.startContainer);
    const endsInside =
        range.endContainer === scope || scope.contains(range.endContainer);
    return startsInside && endsInside;
}

export type DescribedSelection = { text: string; start: number; end: number };

/**
 * Map a DOM selection to flattened text offsets.
 *
 * Returns `null` when the selection starts or ends in an excluded subtree, or
 * when the flattened slice does not reproduce `range.toString()` — that mismatch
 * is exactly what a selection spanning a code block/video looks like.
 */
export function describeSelection(
    scope: Element,
    range: Range,
    ignoreSelector: string = DEFAULT_IGNORE_SELECTOR,
): DescribedSelection | null {
    if (!isRangeInsideScope(range, scope)) return null;
    const index = buildOffsetIndex(scope, ignoreSelector);
    const start = index.offsetAt(range.startContainer, range.startOffset);
    const end = index.offsetAt(range.endContainer, range.endOffset);
    if (start === null || end === null || start >= end) return null;

    const text = index.text.slice(start, end);
    if (!text) return null;
    // Range.toString() includes text of excluded subtrees; the index does not.
    if (range.toString() !== text) return null;
    return { text, start, end };
}

// ------------------------------------------------------------------ points

/** Character offset under a viewport point, or `null` over non-text/ignored areas. */
export function textOffsetAtPoint(
    scope: Element,
    x: number,
    y: number,
): number | null {
    if (typeof document === 'undefined') return null;
    const caretDocument = document as CaretDocument;
    let node: Node | null = null;
    let offset = 0;

    try {
        if (typeof caretDocument.caretPositionFromPoint === 'function') {
            const position = caretDocument.caretPositionFromPoint(x, y);
            if (position) {
                node = position.offsetNode;
                offset = position.offset;
            }
        } else if (typeof caretDocument.caretRangeFromPoint === 'function') {
            const range = caretDocument.caretRangeFromPoint(x, y);
            if (range) {
                node = range.startContainer;
                offset = range.startOffset;
            }
        }
    } catch {
        return null;
    }

    if (!node) return null;
    if (node !== scope && !scope.contains(node)) return null;
    return getTextOffset(scope, node, offset);
}

// ---------------------------------------------------------------- helpers

function findIgnoredAncestor(
    node: Node,
    container: Node,
    ignoreSelector: string,
): Element | null {
    let current: Node | null =
        node.nodeType === ELEMENT_NODE ? node : node.parentNode;
    while (current && current !== container) {
        if (
            current.nodeType === ELEMENT_NODE &&
            (current as Element).matches(ignoreSelector)
        ) {
            return current as Element;
        }
        current = current.parentNode;
    }
    return null;
}

function isIgnoredNode(
    node: Node,
    container: Node,
    ignoreSelector: string,
): boolean {
    if (node === container) return false;
    return findIgnoredAncestor(node, container, ignoreSelector) !== null;
}

function segmentsWithin(
    segments: readonly TextSegment[],
    node: Node,
): { first: TextSegment; last: TextSegment } | null {
    let first: TextSegment | null = null;
    let last: TextSegment | null = null;
    for (const segment of segments) {
        if (segment.node === node || node.contains(segment.node)) {
            if (!first) first = segment;
            last = segment;
        }
    }
    if (!first || !last) return null;
    return { first, last };
}

function nextSegmentStart(
    segments: readonly TextSegment[],
    node: Node,
): number {
    const following = 4; // Node.DOCUMENT_POSITION_FOLLOWING
    for (const segment of segments) {
        if (node.compareDocumentPosition(segment.node) & following)
            return segment.start;
    }
    const last = segments[segments.length - 1];
    return last ? last.end : 0;
}

function clampInt(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(Math.max(Math.trunc(value), min), max);
}
