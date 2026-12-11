/**
 * Pagination maths for the dashboard lists.
 *
 * Kept pure and separate from the components so the "最后一页" edge cases are
 * unit-tested instead of discovered in production.
 */

/** Last page number; always at least 1 so an empty list still renders "第 1 / 1 页". */
export function totalPages(total: number, pageSize: number): number {
    if (pageSize <= 0) return 1;
    if (total <= 0) return 1;
    return Math.ceil(total / pageSize);
}

/** `OFFSET` for a 1-based page number, never negative. */
export function pageOffset(page: number, pageSize: number): number {
    if (page <= 1) return 0;
    return (page - 1) * pageSize;
}

/** Clamp a requested page into `[1, totalPages(total)]`. */
export function clampPage(
    page: number,
    total: number,
    pageSize: number,
): number {
    const last = totalPages(total, pageSize);
    if (!Number.isFinite(page) || page < 1) return 1;
    return Math.min(Math.floor(page), last);
}

/** "第 1–20 条" bounds for the current page. */
export function pageRange(
    page: number,
    total: number,
    pageSize: number,
): { from: number; to: number } {
    if (total <= 0) return { from: 0, to: 0 };
    const current = clampPage(page, total, pageSize);
    const from = pageOffset(current, pageSize) + 1;
    const to = Math.min(total, from + pageSize - 1);
    return { from, to };
}

/**
 * Page numbers to render: the first and last page are always reachable, plus a
 * window around the current one. Gaps are rendered as an ellipsis by the
 * `Pagination` component, which compares consecutive numbers.
 */
export function visiblePageNumbers(
    page: number,
    total: number,
    pageSize: number,
    span = 1,
): number[] {
    const last = totalPages(total, pageSize);
    const current = clampPage(page, total, pageSize);
    const pages = new Set<number>([1, last, current]);
    for (let offset = span; offset >= 1; offset -= 1) {
        if (current - offset >= 1) pages.add(current - offset);
        if (current + offset <= last) pages.add(current + offset);
    }
    return [...pages].sort((a, b) => a - b);
}
