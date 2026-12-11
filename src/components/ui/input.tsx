import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

function Input({
    className,
    type = 'text',
    ...props
}: ComponentProps<'input'>) {
    return (
        <input
            type={type}
            data-slot="input"
            className={cn(
                'h-10 w-full rounded-md border border-line bg-surface/80 px-3 text-sm text-fg',
                'placeholder:text-fg-subtle',
                'transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-out)]',
                'hover:border-line-strong focus:border-accent/60 focus:bg-surface',
                'disabled:cursor-not-allowed disabled:opacity-50',
                'aria-[invalid=true]:border-danger/60',
                className,
            )}
            {...props}
        />
    );
}

export { Input };
