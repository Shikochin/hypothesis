/**
 * Empty and error states.
 *
 * An empty list states what is missing; a broken read shows the failure. Neither
 * carries an explanatory paragraph: the dashboard keeps its copy to titles and
 * the one action that gets out of the state.
 */

import Link from '@/components/layout/link';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { AdminNavIcon } from '@/features/dashboard/lib/nav';

export function EmptyState({
    title,
    icon: Icon,
    action,
    className,
}: {
    title: string;
    icon?: AdminNavIcon;
    action?: { label: string; href: string };
    className?: string;
}) {
    return (
        <div
            className={cn(
                'flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface-muted/40 px-6 py-12 text-center',
                className,
            )}
        >
            {Icon ? (
                <span
                    className="grid size-10 place-items-center rounded-full bg-surface text-fg-subtle"
                    aria-hidden="true"
                >
                    <Icon className="size-5" />
                </span>
            ) : null}
            <p className="text-[0.95rem] font-medium text-fg">{title}</p>
            {action ? (
                <Button variant="secondary" size="sm" asChild className="mt-1">
                    <Link href={action.href}>{action.label}</Link>
                </Button>
            ) : null}
        </div>
    );
}

/**
 * Explicit failure state for a data read.
 *
 * The message is written for the operator ("check the binding / run migrations")
 * and never contains driver output, SQL or credentials.
 */
export function ErrorCard({
    title,
    message,
    hint,
    className,
}: {
    title: string;
    message: string;
    hint?: ReactNode;
    className?: string;
}) {
    return (
        <Card
            variant="solid"
            padding="lg"
            className={cn('gap-2 border-danger/30', className)}
            role="alert"
        >
            <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-danger">
                数据读取失败
            </p>
            <h2 className="text-[1.05rem] font-semibold text-fg">{title}</h2>
            <p className="max-w-2xl text-[0.85rem] leading-relaxed text-fg-muted">
                {message}
            </p>
            {hint !== undefined ? (
                <p className="max-w-2xl text-[0.8rem] leading-relaxed text-fg-subtle">
                    {hint}
                </p>
            ) : null}
        </Card>
    );
}
