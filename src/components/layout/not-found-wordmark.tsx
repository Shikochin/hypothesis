'use client';

import { useDeferredComponent } from '@/lib/use-deferred-component';

const loadWarpText = () =>
    import('@/components/portfolio/warp-text').then((module) => module.default);
const title = '404 Not Found';
const size = 'h-[clamp(8rem,20vw,15rem)] min-h-[220px] w-full';

export function NotFoundWordmark() {
    const { Component: WarpText } = useDeferredComponent(loadWarpText, true);

    return (
        <h1 className={size}>
            {WarpText ? (
                <WarpText
                    text={title}
                    className="h-full"
                    fontSize="clamp(3rem, 10vw, 9rem)"
                    fontWeight={800}
                    letterSpacing="-0.05em"
                    intro={false}
                />
            ) : (
                <span className="grid h-full place-items-center text-center text-[clamp(3rem,10vw,9rem)] leading-none font-extrabold tracking-[-0.05em]">
                    {title}
                </span>
            )}
        </h1>
    );
}
