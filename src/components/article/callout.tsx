import {
    AlertTriangleIcon,
    InfoIcon,
    LightbulbIcon,
    OctagonAlertIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type CalloutType = 'note' | 'tip' | 'warning' | 'danger';

const STYLES: Record<
    CalloutType,
    { icon: typeof InfoIcon; ring: string; tint: string; label: string }
> = {
    note: {
        icon: InfoIcon,
        ring: 'border-l-accent',
        tint: 'bg-accent-soft',
        label: '说明',
    },
    tip: {
        icon: LightbulbIcon,
        ring: 'border-l-success',
        tint: 'bg-success-soft',
        label: '提示',
    },
    warning: {
        icon: AlertTriangleIcon,
        ring: 'border-l-warning',
        tint: 'bg-warning-soft',
        label: '注意',
    },
    danger: {
        icon: OctagonAlertIcon,
        ring: 'border-l-danger',
        tint: 'bg-danger-soft',
        label: '警告',
    },
};

/**
 * Article callout. Registered globally for MDX, so an article can write
 * `<Callout type="tip" title="…">…</Callout>` without an import.
 */
export function Callout({
    type = 'note',
    title,
    children,
}: {
    type?: CalloutType;
    title?: string;
    children?: ReactNode;
}) {
    const style = STYLES[type] ?? STYLES.note;
    const Icon = style.icon;

    return (
        <aside
            className={cn(
                'my-8 rounded-lg border border-line border-l-[3px] px-4 py-3.5 sm:px-5',
                style.ring,
                'bg-surface-muted',
            )}
            role="note"
        >
            <div className="flex gap-3">
                <span
                    className={cn(
                        'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
                        style.tint,
                    )}
                >
                    <Icon className="size-3.5 text-fg" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[0.8rem] font-semibold tracking-wide text-fg">
                        {title ?? style.label}
                    </p>
                    <div className="text-[0.925rem] leading-relaxed text-fg-muted [&_a]:text-accent [&_a]:underline [&_code]:font-mono [&_p:last-child]:mb-0 [&_p]:mb-2">
                        {children}
                    </div>
                </div>
            </div>
        </aside>
    );
}
