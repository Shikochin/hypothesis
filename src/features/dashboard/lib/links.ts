/**
 * Links that leave the dashboard, and the audit-log metadata summary.
 *
 * Pure helpers so tests can assert that no dead link is ever built: a target the
 * dashboard cannot resolve returns `null` and the UI renders plain text instead.
 */

import type { ReportTargetType } from '@/features/annotations/types';

import { isSafeId } from '@/features/dashboard/lib/query';

/** Public article page for an annotation's slug. */
export function postHref(slug: string): string | null {
    if (slug.trim() === '') return null;
    return `/posts/${encodeURIComponent(slug)}`;
}

/** Moderation detail for an annotation. */
export function annotationHref(id: string): string | null {
    return isSafeId(id) ? `/admin/annotations/${encodeURIComponent(id)}` : null;
}

/**
 * Detail link for a report target.
 *
 * An annotation report links straight to its detail page. A comment report links
 * to the parent annotation's detail through `annotationId` (the comment's own
 * id has no page of its own); when that parent is unknown, no link is rendered.
 */
export function reportTargetHref(input: {
    targetType: ReportTargetType;
    targetId: string;
    annotationId?: string | null;
}): string | null {
    if (input.targetType === 'annotation')
        return annotationHref(input.targetId);
    if (input.annotationId === null || input.annotationId === undefined)
        return null;
    return annotationHref(input.annotationId);
}

/** Where an `activity_log` target can be inspected, when it has a page. */
export function activityTargetHref(
    targetType: string | null,
    targetId: string | null,
): string | null {
    if (targetId === null) return null;
    if (targetType === 'annotation') return annotationHref(targetId);
    if (targetType === 'report') return '/admin/reports';
    return null;
}

const META_LABELS: Record<string, string> = {
    reason: '理由',
    from: '原状态',
    to: '新状态',
    role: '角色',
    slug: '文章',
    articleSlug: '文章',
};

const META_MAX_VALUE = 80;
const META_MAX_PARTS = 3;

/**
 * One-line summary of an `activity_log.meta` object.
 *
 * `meta` is written server-side and documented to stay small, but it is still
 * rendered in a table: only known keys with short string values are surfaced, so
 * an unexpectedly large or sensitive value cannot reach the page.
 */
export function activityMetaSummary(
    meta: Record<string, unknown> | null,
): string | null {
    if (meta === null) return null;
    const parts: string[] = [];
    for (const [key, label] of Object.entries(META_LABELS)) {
        const value = meta[key];
        if (typeof value !== 'string') continue;
        const text = value.replace(/\s+/g, ' ').trim();
        if (text === '') continue;
        const capped =
            text.length > META_MAX_VALUE
                ? `${text.slice(0, META_MAX_VALUE)}…`
                : text;
        parts.push(`${label}：${capped}`);
        if (parts.length >= META_MAX_PARTS) break;
    }
    return parts.length === 0 ? null : parts.join(' · ');
}
