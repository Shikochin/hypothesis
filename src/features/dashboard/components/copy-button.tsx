'use client';

/**
 * Copy-to-clipboard for ids and hashes.
 *
 * Moderation work happens across browser tabs, so ids (annotation, user,
 * content hash) need to be copyable without selecting text. The result is
 * announced through `aria-live` because the visual feedback is transient.
 */

import { CheckIcon, CopyIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type CopyState = 'idle' | 'copied' | 'failed';

export function CopyButton({
    value,
    label = '复制',
    copiedLabel = '已复制',
    className,
    variant = 'ghost',
    size = 'icon-sm',
    withLabel = false,
}: {
    value: string;
    label?: string;
    copiedLabel?: string;
    className?: string;
    variant?: 'ghost' | 'secondary' | 'outline';
    size?: 'icon-sm' | 'sm';
    /** Render the label next to the icon (for wide layouts). */
    withLabel?: boolean;
}) {
    const [state, setState] = useState<CopyState>('idle');
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timer.current !== null) clearTimeout(timer.current);
        };
    }, []);

    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
            setState('copied');
        } catch {
            setState('failed');
        }
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(() => setState('idle'), 2000);
    }

    const active = state === 'copied';
    const text =
        state === 'copied'
            ? copiedLabel
            : state === 'failed'
              ? '复制失败'
              : label;

    return (
        <>
            <Button
                type="button"
                variant={variant}
                size={withLabel ? 'sm' : size}
                onClick={copy}
                className={cn('text-fg-muted hover:text-fg', className)}
                aria-label={active ? copiedLabel : `${label}（${value}）`}
            >
                {active ? <CheckIcon className="text-success" /> : <CopyIcon />}
                {withLabel ? <span>{text}</span> : null}
            </Button>
            <span aria-live="polite" className="sr-only">
                {state === 'idle' ? '' : text}
            </span>
        </>
    );
}
