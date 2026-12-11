'use client';

import * as SwitchPrimitive from '@radix-ui/react-switch';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

function Switch({
    className,
    ...props
}: ComponentProps<typeof SwitchPrimitive.Root>) {
    return (
        <SwitchPrimitive.Root
            data-slot="switch"
            className={cn(
                'peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent',
                'transition-colors duration-150 ease-[var(--ease-out)] disabled:cursor-not-allowed disabled:opacity-45',
                'data-[state=checked]:bg-accent data-[state=unchecked]:bg-line-strong',
                className,
            )}
            {...props}
        >
            {/* The knob stays light in both modes, like the platform toggle it imitates. */}
            <SwitchPrimitive.Thumb
                data-slot="switch-thumb"
                className={cn(
                    'pointer-events-none block size-4 rounded-full bg-surface shadow-card-sm dark:bg-fg',
                    'transition-transform duration-150 ease-[var(--ease-spring)]',
                    'data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0',
                )}
            />
        </SwitchPrimitive.Root>
    );
}

export { Switch };
