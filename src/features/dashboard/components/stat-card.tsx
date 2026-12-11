/**
 * A single dashboard metric.
 *
 * Numbers sit on an opaque card so they stay readable. A card can link to the
 * list it summarises, in which case the whole card is the hit target.
 */

import Link from '@/components/layout/link';
import type { ReactNode } from 'react';

import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/format';
import type { AdminNavIcon } from '@/features/dashboard/lib/nav';

export type StatTone = 'default' | 'accent' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<StatTone, { icon: string; value: string }> = {
    default: { icon: 'bg-surface-muted text-fg-muted', value: 'text-fg' },
    accent: { icon: 'bg-accent-soft text-accent', value: 'text-fg' },
    success: { icon: 'bg-success-soft text-success', value: 'text-fg' },
    warning: { icon: 'bg-warning-soft text-warning', value: 'text-fg' },
    danger: { icon: 'bg-danger-soft text-danger', value: 'text-fg' },
};

export function StatCard({
    label,
    value,
    hint,
    icon: Icon,
    tone = 'default',
    href,
    className,
}: {
    label: string;
    value: number | string;
    hint?: ReactNode;
    icon?: AdminNavIcon;
    tone?: StatTone;
    href?: string;
    className?: string;
}) {
    const toneClasses = TONE_CLASSES[tone];
    const display = typeof value === 'number' ? formatNumber(value) : value;

    const body = (
        <Card
            variant="solid"
            padding="default"
            className={cn(
                'h-full gap-4 transition-colors duration-200',
                href !== undefined && 'hover:border-line-strong',
                className,
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <p className="text-[0.72rem] font-medium uppercase tracking-[0.14em] text-fg-subtle">
                    {label}
                </p>
                {Icon ? (
                    <span
                        className={cn(
                            'grid size-8 shrink-0 place-items-center rounded-full',
                            toneClasses.icon,
                        )}
                        aria-hidden="true"
                    >
                        <Icon className="size-4" />
                    </span>
                ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
                <p
                    className={cn(
                        'text-[1.75rem] font-semibold leading-none tracking-tight tabular-nums',
                        toneClasses.value,
                    )}
                >
                    {display}
                </p>
                {hint !== undefined ? (
                    <p className="text-[0.78rem] leading-relaxed text-fg-muted">
                        {hint}
                    </p>
                ) : null}
            </div>
        </Card>
    );

    if (href === undefined) return body;
    return (
        <Link
            href={href}
            className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
            {body}
            <span className="sr-only">（打开列表）</span>
        </Link>
    );
}

/** Grid wrapper so every page lays its metrics out identically. */
export function StatGrid({ children }: { children: ReactNode }) {
    return (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {children}
        </div>
    );
}
