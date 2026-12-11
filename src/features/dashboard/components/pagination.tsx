/**
 * Server-rendered pagination.
 *
 * Links (not buttons) so a page is shareable and works without JavaScript; the
 * maths lives in `lib/pagination.ts` and the current filters are carried through
 * by `buildHref`, so paging never drops a filter.
 */

import Link from '@/components/layout/link';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/format';
import {
    clampPage,
    pageRange,
    totalPages,
    visiblePageNumbers,
} from '@/features/dashboard/lib/pagination';
import { buildHref, type QueryParams } from '@/features/dashboard/lib/query';

const PAGE_ITEM_CLASS =
    'inline-flex size-8 items-center justify-center rounded-full text-[0.8rem] font-medium tabular-nums transition-colors duration-150';

export function Pagination({
    page,
    total,
    pageSize,
    basePath,
    params = {},
    label = '列表',
    className,
}: {
    /** Requested page (already parsed from the URL). */
    page: number;
    total: number;
    pageSize: number;
    basePath: string;
    /** Current filters, carried into every page link. */
    params?: QueryParams;
    /** Noun used in the accessible name, e.g. "批注". */
    label?: string;
    className?: string;
}) {
    if (total <= 0) return null;

    const last = totalPages(total, pageSize);
    const range = pageRange(page, total, pageSize);
    const current = clampPage(page, total, pageSize);
    const href = (target: number) =>
        buildHref(basePath, { ...params, page: target });
    const numbers = visiblePageNumbers(page, total, pageSize);

    return (
        <nav
            aria-label={`${label}分页`}
            className={cn(
                'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
                className,
            )}
        >
            <p className="text-[0.8rem] tabular-nums text-fg-muted">
                共 {formatNumber(total)} 条 · 第 {formatNumber(range.from)}–
                {formatNumber(range.to)} 条
            </p>

            {last > 1 ? (
                <div className="flex items-center gap-1">
                    {current > 1 ? (
                        <Link
                            href={href(current - 1)}
                            className={cn(
                                PAGE_ITEM_CLASS,
                                'text-fg-muted hover:bg-surface-muted hover:text-fg',
                            )}
                            aria-label="上一页"
                            rel="prev"
                        >
                            <ChevronLeftIcon className="size-4" />
                        </Link>
                    ) : (
                        <span
                            className={cn(
                                PAGE_ITEM_CLASS,
                                'text-fg-subtle opacity-45',
                            )}
                            aria-label="上一页"
                            aria-disabled="true"
                        >
                            <ChevronLeftIcon className="size-4" />
                        </span>
                    )}

                    {numbers.map((number, index) => {
                        const previous = numbers[index - 1];
                        const gap =
                            previous !== undefined && number - previous > 1;
                        return (
                            <span
                                key={number}
                                className="flex items-center gap-1"
                            >
                                {gap ? (
                                    <span
                                        aria-hidden="true"
                                        className="px-1 text-[0.8rem] text-fg-subtle"
                                    >
                                        …
                                    </span>
                                ) : null}
                                {number === current ? (
                                    <span
                                        aria-current="page"
                                        className={cn(
                                            PAGE_ITEM_CLASS,
                                            'bg-accent text-white',
                                        )}
                                    >
                                        {number}
                                    </span>
                                ) : (
                                    <Link
                                        href={href(number)}
                                        className={cn(
                                            PAGE_ITEM_CLASS,
                                            'text-fg-muted hover:bg-surface-muted hover:text-fg',
                                        )}
                                        aria-label={`第 ${number} 页`}
                                    >
                                        {number}
                                    </Link>
                                )}
                            </span>
                        );
                    })}

                    {current < last ? (
                        <Link
                            href={href(current + 1)}
                            className={cn(
                                PAGE_ITEM_CLASS,
                                'text-fg-muted hover:bg-surface-muted hover:text-fg',
                            )}
                            aria-label="下一页"
                            rel="next"
                        >
                            <ChevronRightIcon className="size-4" />
                        </Link>
                    ) : (
                        <span
                            className={cn(
                                PAGE_ITEM_CLASS,
                                'text-fg-subtle opacity-45',
                            )}
                            aria-label="下一页"
                            aria-disabled="true"
                        >
                            <ChevronRightIcon className="size-4" />
                        </span>
                    )}
                </div>
            ) : null}
        </nav>
    );
}
