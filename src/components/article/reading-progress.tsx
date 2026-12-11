'use client';

import { useEffect, useState } from 'react';

/** Thin gradient bar that tracks reading progress of the article body. */
export function ReadingProgress({
    selector = '[data-reading-content]',
}: {
    selector?: string;
}) {
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        let frame = 0;

        function update() {
            const target = document.querySelector(selector);
            if (!target) return;
            const rect = target.getBoundingClientRect();
            const total = rect.height - window.innerHeight * 0.4;
            const scrolled = Math.min(
                Math.max(-rect.top + 96, 0),
                Math.max(total, 1),
            );
            setProgress(total <= 0 ? 0 : Math.min(scrolled / total, 1));
        }

        function onScroll() {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(update);
        }

        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, [selector]);

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent"
        >
            <div
                className="h-full origin-left bg-gradient-to-r from-[var(--accent-mesh-a)] via-[var(--accent-mesh-b)] to-[var(--accent-mesh-c)] transition-[width] duration-150 ease-out"
                style={{ width: `${progress * 100}%` }}
            />
        </div>
    );
}
