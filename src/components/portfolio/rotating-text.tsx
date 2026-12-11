'use client';

import { useEffect, useState, type CSSProperties } from 'react';

import { cn } from '@/lib/utils';

const segmenter =
    typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter('en', { granularity: 'grapheme' })
        : null;
const STAGGER_MS = 25;
const MAX_STAGGER_MS = 300;
const EXIT_MS = 240;

type RotatingTextProps = {
    texts: string[];
    rotationInterval?: number;
    className?: string;
};

function splitWord(word: string): string[] {
    return segmenter
        ? Array.from(segmenter.segment(word), ({ segment }) => segment)
        : Array.from(word);
}

/** Stagger letters with CSS and keep one stable description for screen readers. */
export function RotatingText({
    texts,
    rotationInterval = 2800,
    className,
}: RotatingTextProps) {
    const [index, setIndex] = useState(0);
    const [phase, setPhase] = useState<'still' | 'out' | 'in'>('still');
    const activeIndex = texts.length > 0 ? index % texts.length : 0;
    const currentText = texts[activeIndex] ?? '';
    const words = currentText.split(' ').map(splitWord);
    const letters = words.reduce((count, word) => count + word.length, 0);
    const exitDuration =
        EXIT_MS +
        Math.min(MAX_STAGGER_MS, Math.max(0, letters - 1) * STAGGER_MS);

    useEffect(() => {
        if (texts.length < 2) return;
        const preference = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        );
        let cycleTimer: number | undefined;
        let exitTimer: number | undefined;

        const schedule = () => {
            window.clearTimeout(cycleTimer);
            window.clearTimeout(exitTimer);
            if (preference.matches) {
                setPhase('still');
                return;
            }

            cycleTimer = window.setTimeout(
                () => {
                    setPhase('out');
                    exitTimer = window.setTimeout(() => {
                        setIndex((current) => (current + 1) % texts.length);
                        setPhase('in');
                    }, exitDuration);
                },
                Math.max(0, rotationInterval - exitDuration),
            );
        };

        schedule();
        preference.addEventListener('change', schedule);
        return () => {
            window.clearTimeout(cycleTimer);
            window.clearTimeout(exitTimer);
            preference.removeEventListener('change', schedule);
        };
    }, [activeIndex, exitDuration, rotationInterval, texts.length]);

    if (texts.length === 0) return null;
    let offset = 0;

    return (
        <span
            className={cn('inline-flex flex-wrap items-baseline', className)}
            aria-label={`I'm a ${texts.join(' or ')}`}
        >
            <span aria-hidden="true">I&apos;m a&nbsp;</span>
            <span
                className="relative inline-flex overflow-hidden align-baseline"
                aria-hidden="true"
            >
                <span
                    key={activeIndex}
                    className="rotating-text inline-flex whitespace-pre"
                    data-phase={phase}
                >
                    {words.map((word, wordIndex) => (
                        <span key={wordIndex} className="inline-flex">
                            {word.map((character, characterIndex) => {
                                const delay = Math.min(
                                    MAX_STAGGER_MS,
                                    offset++ * STAGGER_MS,
                                );
                                return (
                                    <span
                                        key={characterIndex}
                                        className="rotating-text-letter inline-block"
                                        style={
                                            {
                                                '--rotate-letter-delay': `${delay}ms`,
                                            } as CSSProperties
                                        }
                                    >
                                        {character}
                                    </span>
                                );
                            })}
                            {wordIndex < words.length - 1 ? (
                                <span>&nbsp;</span>
                            ) : null}
                        </span>
                    ))}
                </span>
            </span>
        </span>
    );
}
