/**
 * TextQuoteSelector creation and resolution.
 *
 * Anchors describe *text*, never coordinates, so they survive edits that shift
 * offsets. Resolution runs in four stages, from strict to forgiving:
 *
 *   1. unique `exact` match            → strategy "exact"
 *   2. duplicate `exact`, best context → strategy "context"
 *   3. ties broken by the old offset   → strategy "offset"
 *   4. fuzzy match (similarity ≥ 0.8)  → strategy "fuzzy"
 *
 * When none of them is trustworthy the resolver returns `null`; the caller keeps
 * the annotation in the sidebar as `orphaned` instead of guessing a position.
 *
 * This module is pure string math: no DOM, no React, safe on the server.
 */
import { ANNOTATION_LIMITS } from '../types';
import type { AnnotationSelector } from '../types';

/** Shortest selection that is allowed to become an annotation. */
export const MIN_SELECTED_TEXT = 2;
/** Longest quoted text (mirrors `ANNOTATION_LIMITS.selectedTextMax`). */
export const MAX_SELECTED_TEXT = ANNOTATION_LIMITS.selectedTextMax;
/** Characters of context stored on each side of the quote. */
export const CONTEXT_LENGTH = ANNOTATION_LIMITS.contextLength;
/** Minimum similarity accepted by the fuzzy stage. */
export const FUZZY_SIMILARITY_THRESHOLD = 0.8;

/** Two context scores closer than this are considered equal, then offset-tied. */
const CONTEXT_TIE_TOLERANCE = 1e-9;
/** How many occurrences of a sampled n-gram we are willing to consider. */
const MAX_OCCURRENCES = 400;
/** Guard against pathological fuzzy scans on very large documents. */
const MAX_FUZZY_TEXT_LENGTH = 400_000;
/** Candidate windows actually compared during the fuzzy stage. */
const MAX_FUZZY_CANDIDATES = 120;

export type AnchorStrategy = 'exact' | 'context' | 'offset' | 'fuzzy';

export type AnchorResolution = {
    start: number;
    end: number;
    score: number;
    strategy: AnchorStrategy;
};

export type SelectionRejectionReason = 'empty' | 'too_short' | 'too_long';

export type SelectionCheck =
    { ok: true } | { ok: false; reason: SelectionRejectionReason };

/** Whether a raw selected string is worth turning into an annotation. */
export function canAnnotateSelection(text: string): SelectionCheck {
    const trimmed = text.trim();
    if (trimmed.length === 0) return { ok: false, reason: 'empty' };
    if (trimmed.length < MIN_SELECTED_TEXT)
        return { ok: false, reason: 'too_short' };
    if (text.length > MAX_SELECTED_TEXT)
        return { ok: false, reason: 'too_long' };
    return { ok: true };
}

/**
 * Build the selector for `rootText[start, end)`.
 *
 * The offsets are clamped into range and the quote is capped at
 * {@link MAX_SELECTED_TEXT} characters; `start`/`end` are written back so they
 * always describe the stored quote exactly.
 */
export function createTextQuoteSelector(
    rootText: string,
    start: number,
    end: number,
): AnnotationSelector {
    const length = rootText.length;
    const from = clampIndex(Math.min(start, end), 0, length);
    let to = clampIndex(Math.max(start, end), from, length);
    if (to - from > MAX_SELECTED_TEXT) to = from + MAX_SELECTED_TEXT;

    const exact = rootText.slice(from, to);
    const prefix = rootText.slice(Math.max(0, from - CONTEXT_LENGTH), from);
    const suffix = rootText.slice(to, Math.min(length, to + CONTEXT_LENGTH));

    return { exact, prefix, suffix, start: from, end: to };
}

/** Every index where `exact` occurs, overlapping occurrences included. */
export function findAllOccurrences(text: string, exact: string): number[] {
    if (!exact) return [];
    const positions: number[] = [];
    let from = 0;
    while (positions.length < MAX_OCCURRENCES) {
        const index = text.indexOf(exact, from);
        if (index === -1) break;
        positions.push(index);
        from = index + 1;
    }
    return positions;
}

/** Normalised similarity in `[0, 1]`, based on code-point edit distance. */
export function similarity(a: string, b: string): number {
    if (a === b) return 1;
    const left = Array.from(a);
    const right = Array.from(b);
    const longest = Math.max(left.length, right.length);
    if (longest === 0) return 1;
    const distance = editDistance(left, right);
    return Math.max(0, 1 - distance / longest);
}

/**
 * How well the context around `index` matches the selector's prefix/suffix.
 * `1` means both sides match perfectly; `0` means neither side does.
 */
export function contextScore(
    text: string,
    index: number,
    selector: Pick<AnnotationSelector, 'exact' | 'prefix' | 'suffix'>,
): number {
    if (index < 0 || index > text.length) return 0;
    const prefix = selector.prefix;
    const suffix = selector.suffix;
    const before = text.slice(Math.max(0, index - prefix.length), index);
    const afterStart = index + selector.exact.length;
    const after = text.slice(afterStart, afterStart + suffix.length);
    const prefixScore =
        prefix.length === 0 && before.length > 0
            ? 0
            : similarity(before, prefix);
    const suffixScore =
        suffix.length === 0 && after.length > 0 ? 0 : similarity(after, suffix);
    return (prefixScore + suffixScore) / 2;
}

/**
 * Locate `selector` inside `text`.
 *
 * Returns `null` when no stage produces a trustworthy position.
 */
export function resolveAnchor(
    text: string,
    selector: AnnotationSelector,
): AnchorResolution | null {
    const exact = selector.exact;
    if (!exact || exact.length < MIN_SELECTED_TEXT) return null;
    if (typeof text !== 'string' || text.length === 0) return null;

    const occurrences = findAllOccurrences(text, exact);
    if (occurrences.length === 1) {
        const start = occurrences[0] ?? 0;
        return {
            start,
            end: start + exact.length,
            score: 1,
            strategy: 'exact',
        };
    }
    if (occurrences.length > 1) {
        return resolveByContext(text, selector, occurrences);
    }
    return resolveFuzzy(text, selector);
}

/** Stage 2 and 3: score duplicates by context, then fall back to the old offset. */
function resolveByContext(
    text: string,
    selector: AnnotationSelector,
    occurrences: readonly number[],
): AnchorResolution {
    const scored = occurrences.map((start) => ({
        start,
        score: contextScore(text, start, selector),
    }));

    let bestScore = -Infinity;
    for (const entry of scored) {
        if (entry.score > bestScore) bestScore = entry.score;
    }

    const tied = scored.filter(
        (entry) => entry.score >= bestScore - CONTEXT_TIE_TOLERANCE,
    );
    let chosen = tied[0];
    let usedOffset = false;

    if (tied.length > 1 && typeof selector.start === 'number') {
        usedOffset = true;
        const reference = selector.start;
        for (const entry of tied) {
            const chosenDistance = Math.abs((chosen?.start ?? 0) - reference);
            const entryDistance = Math.abs(entry.start - reference);
            if (entryDistance < chosenDistance) chosen = entry;
        }
    }

    const start = chosen?.start ?? 0;
    const strategy: AnchorStrategy =
        usedOffset && tied.length > 1 ? 'offset' : 'context';
    return {
        start,
        end: start + selector.exact.length,
        score: chosen?.score ?? 0,
        strategy,
    };
}

/** Stage 4: allow small textual edits, but never guess below the threshold. */
function resolveFuzzy(
    text: string,
    selector: AnnotationSelector,
): AnchorResolution | null {
    const exact = selector.exact;
    if (text.length > MAX_FUZZY_TEXT_LENGTH) return null;

    const starts = limitCandidates(
        fuzzyCandidateStarts(text, selector),
        selector.start,
        MAX_FUZZY_CANDIDATES,
    );
    let best: AnchorResolution | null = null;
    let bestContext = -1;

    const widths = uniqueNumbers([
        exact.length,
        exact.length - 1,
        exact.length + 1,
    ]).filter((width) => width >= MIN_SELECTED_TEXT);

    for (const start of starts) {
        if (start < 0 || start >= text.length) continue;
        for (const width of widths) {
            if (start + width > text.length) continue;
            const candidate = text.slice(start, start + width);
            const score = similarity(candidate, exact);
            if (score < FUZZY_SIMILARITY_THRESHOLD) continue;

            const scoreContext = contextScore(text, start, {
                exact: candidate,
                prefix: selector.prefix,
                suffix: selector.suffix,
            });
            const betterScore =
                !best || score > best.score + CONTEXT_TIE_TOLERANCE;
            const tiedOnScore =
                best !== null &&
                Math.abs(score - best.score) <= CONTEXT_TIE_TOLERANCE;
            if (betterScore || (tiedOnScore && scoreContext > bestContext)) {
                best = { start, end: start + width, score, strategy: 'fuzzy' };
                bestContext = scoreContext;
            }
        }
    }

    return best;
}

/**
 * Candidate start positions for the fuzzy stage: every place where a sampled
 * n-gram of `exact` aligns, plus the recorded offset. Sampling keeps the scan
 * linear-ish instead of comparing every window in the document.
 */
function fuzzyCandidateStarts(
    text: string,
    selector: AnnotationSelector,
): number[] {
    const exact = selector.exact;
    const starts = new Set<number>();

    const add = (value: number): void => {
        if (!Number.isFinite(value)) return;
        const rounded = Math.trunc(value);
        if (rounded < 0 || rounded >= text.length) return;
        starts.add(rounded);
    };

    if (typeof selector.start === 'number') {
        add(selector.start);
        add(selector.start - 1);
        add(selector.start + 1);
    }

    const gramSize = Math.min(4, Math.max(2, Math.floor(exact.length / 8)));
    const maxGramOffset = Math.max(0, exact.length - gramSize);
    const sampleOffsets = uniqueNumbers([
        0,
        Math.floor(maxGramOffset * 0.25),
        Math.floor(maxGramOffset * 0.5),
        Math.floor(maxGramOffset * 0.75),
        maxGramOffset,
    ]);

    for (const gramOffset of sampleOffsets) {
        const gram = exact.slice(gramOffset, gramOffset + gramSize);
        if (gram.length < gramSize) continue;
        let from = 0;
        while (starts.size < MAX_OCCURRENCES) {
            const index = text.indexOf(gram, from);
            if (index === -1) break;
            add(index - gramOffset);
            from = index + 1;
        }
    }

    // A wholesale rewrite has no shared n-gram worth sampling; anchor on the
    // first character so a one-character edit is still found.
    if (starts.size === 0) {
        const first = exact.slice(0, 1);
        let index = text.indexOf(first);
        while (index !== -1 && starts.size < MAX_OCCURRENCES) {
            add(index);
            index = text.indexOf(first, index + 1);
        }
    }

    return [...starts].sort((a, b) => a - b);
}

/**
 * Keep the scan bounded: prefer the windows nearest to the recorded offset,
 * otherwise take the earliest candidates in reading order.
 */
function limitCandidates(
    starts: readonly number[],
    reference: number | undefined,
    limit: number,
): number[] {
    if (starts.length <= limit) return [...starts];
    if (typeof reference !== 'number') return starts.slice(0, limit);
    return [...starts]
        .sort(
            (a, b) =>
                Math.abs(a - reference) - Math.abs(b - reference) || a - b,
        )
        .slice(0, limit)
        .sort((a, b) => a - b);
}

/** Levenshtein distance over code-point arrays, two rolling rows. */
function editDistance(
    left: readonly string[],
    right: readonly string[],
): number {
    if (left.length === 0) return right.length;
    if (right.length === 0) return left.length;

    let previous = Array.from<number>({ length: right.length + 1 });
    let current = Array.from<number>({ length: right.length + 1 });
    for (let column = 0; column <= right.length; column += 1)
        previous[column] = column;

    for (let row = 1; row <= left.length; row += 1) {
        current[0] = row;
        const leftChar = left[row - 1];
        for (let column = 1; column <= right.length; column += 1) {
            const substitution =
                (previous[column - 1] ?? 0) +
                (leftChar === right[column - 1] ? 0 : 1);
            const deletion = (previous[column] ?? 0) + 1;
            const insertion = (current[column - 1] ?? 0) + 1;
            current[column] = Math.min(substitution, deletion, insertion);
        }
        const swap = previous;
        previous = current;
        current = swap;
    }

    return previous[right.length] ?? Math.max(left.length, right.length);
}

function clampIndex(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(Math.max(Math.trunc(value), min), max);
}

function uniqueNumbers(values: readonly number[]): number[] {
    return [...new Set(values.filter((value) => Number.isFinite(value)))];
}
