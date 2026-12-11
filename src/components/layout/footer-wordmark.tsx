'use client';

import { useDeferredComponent } from '@/lib/use-deferred-component';
import { useNearViewport } from '@/lib/use-near-viewport';

const loadWordmark = () =>
    import('@/components/portfolio/tech-text').then((module) => module.default);

export function FooterWordmark({ title }: { title: string }) {
    const { ref, near } = useNearViewport();
    const { Component: TechText } = useDeferredComponent(loadWordmark, near);

    return (
        <div ref={ref} className="@container flex aspect-[39/10] items-end">
            {TechText ? (
                <TechText text={title} align="left" valign="bottom" />
            ) : (
                <span className="max-w-full truncate text-[15cqw] leading-none font-semibold tracking-[-0.05em]">
                    {title}
                </span>
            )}
        </div>
    );
}
