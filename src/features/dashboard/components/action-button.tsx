'use client';

/**
 * Non-destructive server action button.
 *
 * Used for reversible moderation steps (restore, resolve, dismiss) where a
 * confirmation dialog would be noise. The pending state disables the button and
 * the result is announced through `aria-live`.
 */

import { useActionState } from 'react';

import { Button, type ButtonProps } from '@/components/ui/button';
import {
    IDLE_ACTION_STATE,
    type ActionState,
} from '@/features/dashboard/lib/action-state';
import { cn } from '@/lib/utils';

export function ActionButton({
    action,
    fields = {},
    label,
    pendingLabel = '处理中…',
    variant = 'secondary',
    size = 'sm',
    className,
    icon,
}: {
    action: (state: ActionState, formData: FormData) => Promise<ActionState>;
    fields?: Record<string, string>;
    label: string;
    pendingLabel?: string;
    variant?: ButtonProps['variant'];
    size?: ButtonProps['size'];
    className?: string;
    icon?: React.ReactNode;
}) {
    const [state, formAction, pending] = useActionState(
        action,
        IDLE_ACTION_STATE,
    );

    return (
        <span className="inline-flex flex-col items-start gap-1">
            <form action={formAction} className="inline-flex">
                {Object.entries(fields).map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={value} />
                ))}
                <Button
                    type="submit"
                    variant={variant}
                    size={size}
                    disabled={pending}
                    className={cn('gap-1.5', className)}
                >
                    {icon}
                    {pending ? pendingLabel : label}
                </Button>
            </form>
            {/*
        The live region stays mounted so a result is announced, but it must not
        take layout space while it is empty: a blank line under the button would
        make it taller than its neighbours and push it out of alignment.
      */}
            <span
                aria-live="polite"
                className={cn(
                    'text-[0.72rem] leading-tight',
                    state.status === 'error' ? 'text-danger' : 'text-fg-muted',
                    state.message === null && 'sr-only',
                )}
            >
                {state.message ?? ''}
            </span>
        </span>
    );
}
