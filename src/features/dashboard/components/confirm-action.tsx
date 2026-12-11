'use client';

/**
 * Destructive-action confirmation.
 *
 * Wraps `alert-dialog` around a server action: the action only runs from inside
 * the dialog, the dialog stays open while it is pending, and it closes on
 * success so the outcome is announced by the live region next to the trigger.
 * Radix handles the focus trap and restores focus to the trigger on close.
 */

import { useEffect, useId, useState, useActionState } from 'react';

import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants, type ButtonProps } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
    IDLE_ACTION_STATE,
    type ActionState,
} from '@/features/dashboard/lib/action-state';

export type ReasonField = {
    /** Form field name the server action reads. */
    name: string;
    label: string;
    placeholder: string;
    help?: string;
    maxLength: number;
    required?: boolean;
};

export type ConfirmActionTrigger = {
    label: string;
    icon?: React.ReactNode;
    variant?: ButtonProps['variant'];
    size?: ButtonProps['size'];
    /** Rendered disabled; the server action refuses the same cases anyway. */
    disabled?: boolean;
    /** Native tooltip explaining a disabled state. */
    title?: string;
};

export type ConfirmActionProps = {
    /** Server action with the `useActionState` signature. */
    action: (state: ActionState, formData: FormData) => Promise<ActionState>;
    /** Hidden inputs sent with the action (ids, target status, …). */
    fields?: Record<string, string>;
    title: string;
    description: string;
    confirmLabel: string;
    pendingLabel?: string;
    tone?: 'danger' | 'default';
    reasonField?: ReasonField;
    /**
     * Trigger configuration rather than an element: the dialog renders Radix's own
     * `<button>`, so focus management and `aria-*` wiring stay inside the primitive.
     */
    trigger: ConfirmActionTrigger;
    className?: string;
};

export function ConfirmAction({
    action,
    fields = {},
    title,
    description,
    confirmLabel,
    pendingLabel = '处理中…',
    tone = 'danger',
    reasonField,
    trigger,
    className,
}: ConfirmActionProps) {
    const [open, setOpen] = useState(false);
    const [state, formAction, pending] = useActionState(
        action,
        IDLE_ACTION_STATE,
    );
    const fieldId = useId();

    useEffect(() => {
        if (state.status === 'success') setOpen(false);
    }, [state]);

    return (
        <>
            <AlertDialog open={open} onOpenChange={setOpen}>
                <AlertDialogTrigger
                    className={cn(
                        buttonVariants({
                            variant: trigger.variant ?? 'secondary',
                            size: trigger.size ?? 'sm',
                        }),
                    )}
                    disabled={trigger.disabled}
                    title={trigger.title}
                >
                    {trigger.icon}
                    {trigger.label}
                </AlertDialogTrigger>
                <AlertDialogContent className={className}>
                    <form action={formAction} className="flex flex-col gap-5">
                        <AlertDialogHeader>
                            <AlertDialogTitle>{title}</AlertDialogTitle>
                            <AlertDialogDescription>
                                {description}
                            </AlertDialogDescription>
                        </AlertDialogHeader>

                        {Object.entries(fields).map(([name, value]) => (
                            <input
                                key={name}
                                type="hidden"
                                name={name}
                                value={value}
                            />
                        ))}

                        {reasonField !== undefined ? (
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor={`${fieldId}-reason`}>
                                    {reasonField.label}
                                </Label>
                                <Textarea
                                    id={`${fieldId}-reason`}
                                    name={reasonField.name}
                                    placeholder={reasonField.placeholder}
                                    maxLength={reasonField.maxLength}
                                    required={reasonField.required ?? true}
                                    rows={3}
                                    className="min-h-20"
                                />
                                {reasonField.help !== undefined ? (
                                    <p className="text-[0.75rem] leading-relaxed text-fg-subtle">
                                        {reasonField.help}
                                    </p>
                                ) : null}
                            </div>
                        ) : null}

                        {state.status === 'error' && state.message !== null ? (
                            <p
                                role="alert"
                                className="text-[0.8rem] leading-relaxed text-danger"
                            >
                                {state.message}
                            </p>
                        ) : null}

                        <AlertDialogFooter>
                            <AlertDialogCancel disabled={pending}>
                                取消
                            </AlertDialogCancel>
                            <button
                                type="submit"
                                disabled={pending}
                                className={cn(
                                    buttonVariants({
                                        variant:
                                            tone === 'danger'
                                                ? 'danger'
                                                : 'default',
                                    }),
                                )}
                            >
                                {pending ? pendingLabel : confirmLabel}
                            </button>
                        </AlertDialogFooter>
                    </form>
                </AlertDialogContent>
            </AlertDialog>
            <p role="status" aria-live="polite" className="sr-only">
                {state.status === 'success' && state.message !== null
                    ? state.message
                    : ''}
            </p>
        </>
    );
}
