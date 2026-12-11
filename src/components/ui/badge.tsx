import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.7rem] font-medium ' +
        'tracking-wide whitespace-nowrap [&_svg]:size-3',
    {
        variants: {
            variant: {
                default: 'border-transparent bg-fg text-fg-inverse',
                soft: 'border-line bg-surface-muted text-fg-muted',
                outline: 'border-line-strong bg-transparent text-fg-muted',
                accent: 'border-transparent bg-accent-soft text-accent',
                success: 'border-transparent bg-success-soft text-success',
                warning: 'border-transparent bg-warning-soft text-warning',
                danger: 'border-transparent bg-danger-soft text-danger',
            },
        },
        defaultVariants: { variant: 'soft' },
    },
);

function Badge({
    className,
    variant,
    ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
    return (
        <span
            data-slot="badge"
            className={cn(badgeVariants({ variant }), className)}
            {...props}
        />
    );
}

export { Badge, badgeVariants };
