/**
 * Turn a list of annotation DTOs into renderable ranges.
 *
 * Each annotation is resolved against the *current* article text. Unresolvable
 * annotations are reported as `orphaned` and are never painted on guessed text.
 * Overlapping annotations stay overlapped (they are allowed); the sweep below
 * only groups them so hit-testing can pick the smallest range at a click point.
 */
import type { AnnotationDto, AnnotationSelector } from '../types';
import { resolveAnchor } from './text-anchor';
import type { AnchorResolution, AnchorStrategy } from './text-anchor';

export type ResolvedAnnotation = {
    annotation: AnnotationDto;
    start: number;
    end: number;
    score: number;
    strategy: AnchorStrategy;
};

/** A maximal run of annotations that overlap each other. */
export type OverlapGroup = {
    ids: string[];
    start: number;
    end: number;
    annotations: ResolvedAnnotation[];
};

export type AnnotationResolution = {
    resolved: ResolvedAnnotation[];
    orphaned: AnnotationDto[];
    overlapping: OverlapGroup[];
};

/**
 * Resolve every annotation against `text`.
 *
 * Hidden/deleted annotations are excluded from both lists: they are rendered in
 * the sidebar only, never on the article text (the component decides how to
 * label them). Their visibility itself is decided by the server.
 */
export function resolveAnnotations(
    text: string,
    annotations: readonly AnnotationDto[],
): AnnotationResolution {
    const resolved: ResolvedAnnotation[] = [];
    const orphaned: AnnotationDto[] = [];

    for (const annotation of annotations) {
        if (annotation.status === 'hidden' || annotation.status === 'deleted')
            continue;

        const match = resolveAnnotationMatch(text, annotation);
        if (!match) {
            orphaned.push(annotation);
            continue;
        }
        resolved.push({
            annotation,
            start: match.start,
            end: match.end,
            score: match.score,
            strategy: match.strategy,
        });
    }

    resolved.sort(
        (a, b) =>
            a.start - b.start ||
            a.end - b.end ||
            a.annotation.id.localeCompare(b.annotation.id),
    );
    orphaned.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    return { resolved, orphaned, overlapping: groupOverlaps(resolved) };
}

/**
 * Resolve one annotation, trying the stored selector first and then the quoted
 * `selectedText` (a defensive second chance if the two ever disagree).
 */
export function resolveAnnotationMatch(
    text: string,
    annotation: Pick<AnnotationDto, 'selector' | 'selectedText' | 'isOrphaned'>,
): AnchorResolution | null {
    const selector = annotation.selector;
    const direct = resolveAnchor(text, selector);
    if (direct) return direct;

    const selectedText = annotation.selectedText;
    if (selectedText && selectedText !== selector.exact) {
        const fallbackSelector: AnnotationSelector = {
            exact: selectedText,
            prefix: selector.prefix,
            suffix: selector.suffix,
            start: selector.start,
            end: selector.end,
        };
        return resolveAnchor(text, fallbackSelector);
    }

    return null;
}

/** Connected components of overlapping ranges, in reading order. */
export function groupOverlaps(
    resolved: readonly ResolvedAnnotation[],
): OverlapGroup[] {
    const groups: OverlapGroup[] = [];

    for (const item of resolved) {
        const current = groups[groups.length - 1];
        if (current && item.start < current.end) {
            current.end = Math.max(current.end, item.end);
            current.annotations.push(item);
            current.ids.push(item.annotation.id);
            continue;
        }
        groups.push({
            ids: [item.annotation.id],
            start: item.start,
            end: item.end,
            annotations: [item],
        });
    }

    return groups;
}

/**
 * The annotation under a click, when several highlights stack: the *smallest*
 * containing range wins, later-starting ranges break ties (innermost wins).
 */
export function pickAnnotationAt(
    resolved: readonly ResolvedAnnotation[],
    offset: number,
): ResolvedAnnotation | null {
    let best: ResolvedAnnotation | null = null;
    for (const item of resolved) {
        if (offset < item.start || offset >= item.end) continue;
        if (!best) {
            best = item;
            continue;
        }
        const itemLength = item.end - item.start;
        const bestLength = best.end - best.start;
        if (
            itemLength < bestLength ||
            (itemLength === bestLength && item.start > best.start)
        ) {
            best = item;
        }
    }
    return best;
}

/** Annotations that share at least one character with `annotation`. */
export function findOverlaps(
    resolved: readonly ResolvedAnnotation[],
    annotationId: string,
): ResolvedAnnotation[] {
    const target = resolved.find((item) => item.annotation.id === annotationId);
    if (!target) return [];
    return resolved.filter(
        (item) =>
            item.annotation.id !== annotationId &&
            item.start < target.end &&
            item.end > target.start,
    );
}
