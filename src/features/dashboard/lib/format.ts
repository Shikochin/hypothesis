/**
 * Dashboard formatting helpers.
 *
 * Everything here is a thin, dashboard-specific layer on top of
 * `src/lib/format.ts` and `src/lib/utils.ts`; the shared formatters stay the
 * single source of truth for locale, time zone and number grouping.
 */

import {
    formatNumber,
    formatRelativeTime,
    formatTimestamp,
} from '@/lib/format';
import { truncate } from '@/lib/utils';

export { formatNumber, formatRelativeTime, formatTimestamp };

/** Short form of a UUID for dense tables. The full id stays available on hover/copy. */
export function shortId(value: string, length = 8): string {
    if (value.length <= length) return value;
    return value.slice(0, length);
}

/**
 * One-line excerpt for a table cell or report queue row.
 *
 * Whitespace is collapsed first so a multi-line quote cannot break a table row,
 * and `null` (a report whose target was hard-removed) becomes an empty string.
 */
export function excerpt(value: string | null | undefined, max = 120): string {
    if (value === null || value === undefined) return '';
    const collapsed = value.replace(/\s+/g, ' ').trim();
    if (collapsed === '') return '';
    return truncate(collapsed, max);
}

/** `3 天前` style age, anchored to a server-rendered `now`. */
export function ageLabel(value: string, now: number): string {
    return formatRelativeTime(value, now);
}

/** `25%` — used for the "已处理" share of the report queue. */
export function sharePercent(part: number, total: number): string {
    if (total <= 0 || part <= 0) return '0%';
    const rounded = Math.round((part / total) * 100);
    return `${Math.min(100, rounded)}%`;
}

/** `12 / 48` style progress label for a queue. */
export function fractionLabel(part: number, total: number): string {
    return `${formatNumber(part)} / ${formatNumber(total)}`;
}
