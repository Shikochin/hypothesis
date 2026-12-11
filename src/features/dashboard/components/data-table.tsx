/**
 * Styled table wrapper.
 *
 * Wraps the `table` primitives in a bordered card, renders a real `<thead>` from
 * a column list and keeps a visually
 * hidden `<caption>` for screen readers. Rows are passed in by the page so each
 * table keeps its own cell content and links.
 */

import type { ReactNode } from 'react';

import { Card } from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCaption,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export type DataTableColumn = {
    /** Stable key; also the column's identity in tests. */
    id: string;
    label: string;
    align?: 'left' | 'right' | 'center';
    /** Extra classes for both the header and the cells of this column. */
    className?: string;
    /** Hide from the visible header but keep it in the accessibility tree. */
    visuallyHidden?: boolean;
};

const ALIGN_CLASSES: Record<NonNullable<DataTableColumn['align']>, string> = {
    left: 'text-left',
    right: 'text-right',
    center: 'text-center',
};

export function DataTable({
    caption,
    columns,
    children,
    footer,
    className,
}: {
    /** Describes the whole table for assistive tech (visually hidden). */
    caption: string;
    columns: readonly DataTableColumn[];
    /** `<DataTableRow>` elements. */
    children: ReactNode;
    footer?: ReactNode;
    className?: string;
}) {
    return (
        <Card
            variant="solid"
            padding="none"
            className={cn('overflow-hidden', className)}
        >
            <Table>
                <TableCaption className="sr-only">{caption}</TableCaption>
                <TableHeader>
                    <tr>
                        {columns.map((column) => (
                            <TableHead
                                key={column.id}
                                scope="col"
                                className={cn(
                                    ALIGN_CLASSES[column.align ?? 'left'],
                                    column.visuallyHidden && 'sr-only',
                                    column.className,
                                )}
                            >
                                {column.label}
                            </TableHead>
                        ))}
                    </tr>
                </TableHeader>
                <TableBody>{children}</TableBody>
                {footer !== undefined ? (
                    <TableFooter>{footer}</TableFooter>
                ) : null}
            </Table>
        </Card>
    );
}

/** One row of a `DataTable`; `hover` rows read as clickable. */
export function DataTableRow({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return <TableRow className={className}>{children}</TableRow>;
}
