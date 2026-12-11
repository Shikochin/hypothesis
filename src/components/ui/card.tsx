import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const cardVariants = cva('flex flex-col', {
    variants: {
        variant: {
            solid: 'rounded-xl border border-line bg-surface',
            plain: 'rounded-xl',
        },
        padding: {
            none: 'p-0',
            sm: 'p-4',
            default: 'p-6',
            lg: 'p-8',
        },
    },
    defaultVariants: { variant: 'solid', padding: 'default' },
});

type CardProps = ComponentProps<'div'> & VariantProps<typeof cardVariants>;

function Card({ className, variant, padding, ...props }: CardProps) {
    return (
        <div
            data-slot="card"
            className={cn(cardVariants({ variant, padding }), className)}
            {...props}
        />
    );
}

function CardHeader({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            data-slot="card-header"
            className={cn('flex flex-col gap-1.5', className)}
            {...props}
        />
    );
}

function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
    return (
        <h3
            data-slot="card-title"
            className={cn(
                'text-[1.0625rem] font-semibold leading-snug tracking-tight',
                className,
            )}
            {...props}
        />
    );
}

function CardDescription({ className, ...props }: ComponentProps<'p'>) {
    return (
        <p
            data-slot="card-description"
            className={cn('text-sm text-fg-muted', className)}
            {...props}
        />
    );
}

function CardContent({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            data-slot="card-content"
            className={cn('text-sm', className)}
            {...props}
        />
    );
}

function CardFooter({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            data-slot="card-footer"
            className={cn('flex items-center gap-3', className)}
            {...props}
        />
    );
}

export {
    Card,
    CardHeader,
    CardTitle,
    CardDescription,
    CardContent,
    CardFooter,
    cardVariants,
};
