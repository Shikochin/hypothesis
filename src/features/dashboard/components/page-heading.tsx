/**
 * Page heading for every dashboard route: title and actions only.
 *
 * The dashboard shows no explanatory paragraph under the title: what a page is
 * for is clear from its content, and the space goes to the data instead.
 */

import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export function PageHeading({
    title,
    actions,
    className,
}: {
    title: string;
    actions?: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn(
                'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
                className,
            )}
        >
            <h1 className="min-w-0 text-[1.6rem] font-semibold leading-tight tracking-tight text-fg">
                {title}
            </h1>
            {actions !== undefined ? (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {actions}
                </div>
            ) : null}
        </div>
    );
}
