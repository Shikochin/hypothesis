import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium select-none ' +
        'transition-[transform,background-color,color,box-shadow,filter] duration-200 ease-[var(--ease-out)] ' +
        'active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 ' +
        '[&_svg]:pointer-events-none [&_svg]:shrink-0',
    {
        variants: {
            variant: {
                default: 'bg-accent-fill text-fg-inverse hover:opacity-90',
                secondary:
                    'border border-line-strong bg-surface text-fg hover:bg-surface-muted',
                outline:
                    'border border-line-strong text-fg hover:bg-surface-muted',
                ghost: 'text-fg-muted hover:text-fg hover:bg-surface-muted',
                danger: 'bg-danger-fill text-white hover:opacity-90',
                link: 'text-fg underline-offset-4 hover:underline rounded-none px-0',
            },
            size: {
                sm: 'h-8 px-3 text-[0.8125rem] gap-1.5 [&_svg]:size-3.5',
                default: 'h-10 px-4 text-sm [&_svg]:size-4',
                lg: 'h-11 px-6 text-[0.9375rem] [&_svg]:size-[1.05rem]',
                icon: 'size-10 p-0 [&_svg]:size-[1.1rem]',
                'icon-sm': 'size-8 p-0 [&_svg]:size-4',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    },
);

type ButtonProps = ComponentProps<'button'> &
    VariantProps<typeof buttonVariants> & {
        asChild?: boolean;
    };

function Button({
    className,
    variant,
    size,
    asChild = false,
    ...props
}: ButtonProps) {
    const Component = asChild ? Slot : 'button';
    return (
        <Component
            data-slot="button"
            className={cn(buttonVariants({ variant, size }), className)}
            {...props}
        />
    );
}

export { Button, buttonVariants };
export type { ButtonProps };
