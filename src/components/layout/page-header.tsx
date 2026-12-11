import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export function PageHeader({
    eyebrow,
    title,
    description,
    children,
    className,
}: {
    eyebrow?: string;
    title: string;
    description?: ReactNode;
    children?: ReactNode;
    className?: string;
}) {
    return (
        <header className={cn('pt-16 pb-10 sm:pt-24 sm:pb-12', className)}>
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h1 className="mt-4 text-[1.85rem] leading-tight font-semibold tracking-[-0.02em] text-fg sm:text-[2.35rem]">
                {title}
            </h1>
            {description ? (
                <p className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed text-fg-muted">
                    {description}
                </p>
            ) : null}
            {children}
        </header>
    );
}
