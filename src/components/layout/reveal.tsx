import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Entrance animation for sections and cards.
 *
 * Deliberately CSS-only: a scroll-triggered JS animation would leave the content
 * invisible when JavaScript fails, and this page is content first. The keyframes
 * live in `global.css` and are disabled under `prefers-reduced-motion`.
 */
export function Reveal({
    children,
    delay = 0,
    className,
}: {
    children: ReactNode;
    delay?: number;
    className?: string;
}) {
    return (
        <div
            className={cn('reveal', className)}
            style={
                delay > 0
                    ? { animationDelay: `${Math.round(delay * 1000)}ms` }
                    : undefined
            }
        >
            {children}
        </div>
    );
}
