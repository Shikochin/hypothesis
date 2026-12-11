import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
    return (
        <textarea
            data-slot="textarea"
            className={cn(
                'w-full min-h-[6rem] rounded-md border border-line bg-surface/80 px-3 py-2.5 text-sm leading-relaxed text-fg',
                'placeholder:text-fg-subtle resize-y',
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

export { Textarea };
