import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/*
 * Pure markup, no hooks: server-safe as written, which is why this module has
 * no "use client" directive. The wrapper keeps wide tables scrollable instead
 * of letting them push the page layout sideways.
 */

function Table({ className, ...props }: ComponentProps<'table'>) {
    return (
        <div
            data-slot="table-container"
            className="relative w-full overflow-x-auto"
        >
            <table
                data-slot="table"
                className={cn(
                    'w-full border-collapse text-sm caption-bottom',
                    className,
                )}
                {...props}
            />
        </div>
    );
}

function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
    return (
        <thead
            data-slot="table-header"
            className={cn('bg-surface-muted [&_tr]:border-b', className)}
            {...props}
        />
    );
}

function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
    return (
        <tbody
            data-slot="table-body"
            className={cn('[&_tr:last-child]:border-0', className)}
            {...props}
        />
    );
}

function TableFooter({ className, ...props }: ComponentProps<'tfoot'>) {
    return (
        <tfoot
            data-slot="table-footer"
            className={cn(
                'border-t border-line bg-surface-muted font-medium [&>tr]:last:border-b-0',
                className,
            )}
            {...props}
        />
    );
}

function TableRow({ className, ...props }: ComponentProps<'tr'>) {
    return (
        <tr
            data-slot="table-row"
            className={cn(
                'border-b border-line transition-colors duration-150',
                'hover:bg-surface-muted/70 data-[state=selected]:bg-accent-soft',
                className,
            )}
            {...props}
        />
    );
}

function TableHead({ className, ...props }: ComponentProps<'th'>) {
    return (
        <th
            data-slot="table-head"
            className={cn(
                'h-10 px-3 text-left align-middle text-[0.7rem] font-medium tracking-wide text-fg-subtle uppercase whitespace-nowrap',
                className,
            )}
            {...props}
        />
    );
}

function TableCell({ className, ...props }: ComponentProps<'td'>) {
    return (
        <td
            data-slot="table-cell"
            className={cn(
                'px-3 py-2.5 align-middle text-sm text-fg',
                className,
            )}
            {...props}
        />
    );
}

function TableCaption({ className, ...props }: ComponentProps<'caption'>) {
    return (
        <caption
            data-slot="table-caption"
            className={cn('mt-3 text-sm text-fg-subtle', className)}
            {...props}
        />
    );
}

export {
    Table,
    TableHeader,
    TableBody,
    TableFooter,
    TableRow,
    TableHead,
    TableCell,
    TableCaption,
};
