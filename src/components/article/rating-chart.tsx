'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useId, useState } from 'react';

import { cn } from '@/lib/utils';

export type RatingDatum = { label: string; value: number };

/**
 * Small interactive bar chart for use inside articles. It is a real React
 * component (not an image), so an article can pass data straight from its MDX.
 */
export function RatingChart({
    title,
    unit = '',
    data,
    interactive = true,
    className,
}: {
    title?: string;
    unit?: string;
    data: RatingDatum[];
    interactive?: boolean;
    className?: string;
}) {
    const reduceMotion = useReducedMotion();
    const [hovered, setHovered] = useState<number | null>(null);
    const max = Math.max(...data.map((datum) => datum.value), 1);
    const descriptionId = useId();

    return (
        <figure
            className={cn('surface-card my-9 overflow-hidden', className)}
            aria-describedby={descriptionId}
        >
            <div className="flex items-baseline justify-between gap-4 px-5 pt-5">
                {title ? (
                    <figcaption className="text-sm font-semibold text-fg">
                        {title}
                    </figcaption>
                ) : (
                    <span />
                )}
                <span className="font-mono text-[0.68rem] tracking-[0.18em] text-fg-subtle uppercase">
                    data
                </span>
            </div>

            <div className="mt-4 space-y-2.5 px-5 pb-5">
                {data.map((datum, index) => {
                    const ratio = datum.value / max;
                    const active = hovered === index;
                    return (
                        <div
                            key={datum.label}
                            className="group grid grid-cols-[4.5rem_1fr_3rem] items-center gap-3"
                            onPointerEnter={() =>
                                interactive && setHovered(index)
                            }
                            onPointerLeave={() =>
                                interactive && setHovered(null)
                            }
                        >
                            <span
                                className={cn(
                                    'truncate text-right text-[0.78rem] transition-colors',
                                    active ? 'text-fg' : 'text-fg-muted',
                                )}
                            >
                                {datum.label}
                            </span>
                            <span className="relative h-2.5 overflow-hidden rounded-full bg-surface-muted">
                                <motion.span
                                    className="absolute inset-y-0 left-0 rounded-full"
                                    style={{
                                        background:
                                            'linear-gradient(90deg, var(--accent-mesh-a), var(--accent-mesh-b) 60%, var(--accent-mesh-c))',
                                    }}
                                    initial={
                                        reduceMotion
                                            ? false
                                            : { width: 0, opacity: 0.6 }
                                    }
                                    animate={{
                                        width: `${Math.max(ratio * 100, 3)}%`,
                                        opacity: active ? 1 : 0.82,
                                    }}
                                    transition={
                                        reduceMotion
                                            ? { duration: 0 }
                                            : {
                                                  type: 'spring',
                                                  stiffness: 120,
                                                  damping: 20,
                                                  delay: index * 0.06,
                                              }
                                    }
                                />
                            </span>
                            <span
                                className={cn(
                                    'font-mono text-[0.78rem] tabular-nums transition-colors',
                                    active ? 'text-fg' : 'text-fg-subtle',
                                )}
                            >
                                {datum.value}
                                {unit}
                            </span>
                        </div>
                    );
                })}
            </div>

            <p id={descriptionId} className="sr-only">
                {title ? `${title}：` : ''}
                {data
                    .map((datum) => `${datum.label} ${datum.value}${unit}`)
                    .join('，')}
            </p>
        </figure>
    );
}
