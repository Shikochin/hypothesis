'use client';

import * as SelectPrimitive from '@radix-ui/react-select';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** Portalled surfaces float above the page: opaque body, hairline border, soft shadow. */
const overlaySurface = 'border border-line bg-surface shadow-card-lg';

/** Row geometry shared by select items, so labels line up with their values. */
const rowBase =
    'relative flex w-full cursor-default items-center gap-2 rounded-md py-1.5 text-sm text-fg select-none ' +
    'outline-none transition-colors [&_svg]:size-4 [&_svg]:shrink-0';

function Select(props: ComponentProps<typeof SelectPrimitive.Root>) {
    return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectGroup(props: ComponentProps<typeof SelectPrimitive.Group>) {
    return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

function SelectValue(props: ComponentProps<typeof SelectPrimitive.Value>) {
    return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function SelectTrigger({
    className,
    size = 'default',
    children,
    ...props
}: ComponentProps<typeof SelectPrimitive.Trigger> & {
    /** `sm` is for dense toolbars and table filters. */
    size?: 'sm' | 'default';
}) {
    return (
        <SelectPrimitive.Trigger
            data-slot="select-trigger"
            data-size={size}
            className={cn(
                'flex w-full items-center justify-between gap-2 rounded-md border border-line bg-surface/80 text-sm text-fg',
                'transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-out)]',
                'data-[placeholder]:text-fg-subtle',
                'hover:border-line-strong focus:border-accent/60 focus:bg-surface',
                'disabled:cursor-not-allowed disabled:opacity-50',
                'aria-[invalid=true]:border-danger/60',
                '[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-muted [&>span]:truncate',
                size === 'sm' ? 'h-8 px-2.5 py-1' : 'h-10 px-3 py-2',
                className,
            )}
            {...props}
        >
            {children}
            <SelectPrimitive.Icon asChild>
                <ChevronDownIcon />
            </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
    );
}

function SelectContent({
    className,
    children,
    position = 'popper',
    sideOffset = 5,
    ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
    return (
        <SelectPrimitive.Portal>
            <SelectPrimitive.Content
                data-slot="select-content"
                position={position}
                sideOffset={sideOffset}
                className={cn(
                    'relative z-50 max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[8rem] overflow-hidden rounded-lg text-fg',
                    overlaySurface,
                    'data-[state=open]:animate-in data-[state=closed]:animate-out',
                    'data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0',
                    'data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95',
                    'data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2',
                    position === 'popper' &&
                        'w-full min-w-[var(--radix-select-trigger-width)] data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1',
                    className,
                )}
                {...props}
            >
                <SelectPrimitive.ScrollUpButton
                    data-slot="select-scroll-up-button"
                    className="flex cursor-default items-center justify-center py-1 text-fg-muted"
                >
                    <ChevronUpIcon />
                </SelectPrimitive.ScrollUpButton>
                <SelectPrimitive.Viewport
                    data-slot="select-viewport"
                    className={cn(
                        'p-1',
                        position === 'popper' && 'h-full w-full',
                    )}
                >
                    {children}
                </SelectPrimitive.Viewport>
                <SelectPrimitive.ScrollDownButton
                    data-slot="select-scroll-down-button"
                    className="flex cursor-default items-center justify-center py-1 text-fg-muted"
                >
                    <ChevronDownIcon />
                </SelectPrimitive.ScrollDownButton>
            </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
    );
}

function SelectLabel({
    className,
    ...props
}: ComponentProps<typeof SelectPrimitive.Label>) {
    return (
        <SelectPrimitive.Label
            data-slot="select-label"
            className={cn(
                'px-2 py-1.5 text-[0.7rem] font-medium tracking-wide text-fg-subtle uppercase',
                className,
            )}
            {...props}
        />
    );
}

function SelectItem({
    className,
    children,
    ...props
}: ComponentProps<typeof SelectPrimitive.Item>) {
    return (
        <SelectPrimitive.Item
            data-slot="select-item"
            className={cn(
                rowBase,
                'pl-2 pr-8',
                'focus:bg-surface-muted focus:text-fg',
                'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
                className,
            )}
            {...props}
        >
            <span className="pointer-events-none absolute right-2 flex size-3.5 items-center justify-center text-accent">
                <SelectPrimitive.ItemIndicator>
                    <CheckIcon />
                </SelectPrimitive.ItemIndicator>
            </span>
            <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
        </SelectPrimitive.Item>
    );
}

function SelectSeparator({
    className,
    ...props
}: ComponentProps<typeof SelectPrimitive.Separator>) {
    return (
        <SelectPrimitive.Separator
            data-slot="select-separator"
            className={cn('-mx-1 my-1 h-px bg-line', className)}
            {...props}
        />
    );
}

export {
    Select,
    SelectGroup,
    SelectValue,
    SelectTrigger,
    SelectContent,
    SelectLabel,
    SelectItem,
    SelectSeparator,
};
