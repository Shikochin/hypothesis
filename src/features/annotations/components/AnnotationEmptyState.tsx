'use client';

import { MessageSquarePlusIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from '@/lib/utils';

export type AnnotationEmptyStateProps = {
    title?: string;
    description?: string;
    className?: string;
};

/** Quiet empty state for the sidebar, never a dead end. */
export function AnnotationEmptyState({
    title = '还没有批注',
    description = '选中正文里的一段话，就可以留下第一条批注。',
    className,
}: AnnotationEmptyStateProps): ReactElement {
    return (
        <div
            className={cn(
                'flex flex-col items-center gap-2 rounded-lg border border-dashed border-line px-4 py-8 text-center',
                className,
            )}
        >
            <span className="grid size-9 place-items-center rounded-full bg-surface-muted text-fg-subtle">
                <MessageSquarePlusIcon className="size-4" aria-hidden />
            </span>
            <p className="text-sm font-medium text-fg-muted">{title}</p>
            <p className="max-w-[16rem] text-xs leading-relaxed text-fg-subtle">
                {description}
            </p>
        </div>
    );
}
