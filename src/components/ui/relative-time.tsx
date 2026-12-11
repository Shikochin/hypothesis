'use client';

import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { formatRelativeTime, formatTimestamp } from '@/lib/format';

export type RelativeTimeProps = {
    value: string;
    className?: string;
};

/**
 * Relative time, computed after mount only.
 * Rendering it during SSR would make the client markup drift from the server's.
 */
export function RelativeTime({
    value,
    className,
}: RelativeTimeProps): ReactElement {
    const [label, setLabel] = useState(() => formatTimestamp(value));

    useEffect(() => {
        const update = () => setLabel(formatRelativeTime(value));
        update();
        const timer = window.setInterval(update, 60_000);
        return () => window.clearInterval(timer);
    }, [value]);

    return (
        <time
            dateTime={value}
            title={formatTimestamp(value)}
            className={className}
        >
            {label}
        </time>
    );
}
