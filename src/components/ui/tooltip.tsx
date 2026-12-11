'use client';

import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

function TooltipProvider({
    delayDuration = 200,
    skipDelayDuration = 300,
    ...props
}: ComponentProps<typeof TooltipPrimitive.Provider>) {
    return (
        <TooltipPrimitive.Provider
            data-slot="tooltip-provider"
            delayDuration={delayDuration}
            skipDelayDuration={skipDelayDuration}
            {...props}
        />
    );
}

function Tooltip(props: ComponentProps<typeof TooltipPrimitive.Root>) {
    return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger(
    props: ComponentProps<typeof TooltipPrimitive.Trigger>,
) {
    return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
    className,
    sideOffset = 6,
    children,
    ...props
}: ComponentProps<typeof TooltipPrimitive.Content>) {
    return (
        <TooltipPrimitive.Portal>
            <TooltipPrimitive.Content
                data-slot="tooltip-content"
                sideOffset={sideOffset}
                className={cn(
                    'z-50 inline-flex max-w-xs items-center gap-1.5 rounded-md px-2.5 py-1.5',
                    'border border-line bg-surface text-xs leading-snug text-fg shadow-card-md',
                    'data-[state=delayed-open]:animate-in data-[state=closed]:animate-out',
                    'data-[state=delayed-open]:fade-in-0 data-[state=closed]:fade-out-0',
                    'data-[state=delayed-open]:zoom-in-95 data-[state=closed]:zoom-out-95',
                    'data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1',
                    'data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1',
                    className,
                )}
                {...props}
            >
                {children}
            </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
    );
}

export { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent };
