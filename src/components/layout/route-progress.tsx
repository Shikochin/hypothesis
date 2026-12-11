'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

type Phase = 'idle' | 'loading' | 'done';

/** Never leave the bar hanging if a navigation never lands. */
const FAILSAFE_MS = 10_000;
/** How long the finished bar stays at 100% before fading. */
const DONE_HOLD_MS = 320;

/**
 * A two-pixel progress bar at the very top of the page, shown while a client
 * navigation is in flight.
 *
 * Next has no global "navigation started" event, so the bar starts on an
 * internal link click (capture phase, before Next handles it) or a history
 * traversal, and finishes when `usePathname()` reports the new route. Links to
 * the current path, external links, modifier clicks and downloads are ignored.
 */
export function RouteProgress(): ReactElement {
    const pathname = usePathname();
    const [phase, setPhase] = useState<Phase>('idle');
    const lastPath = useRef(pathname);
    const failsafe = useRef<number | null>(null);

    const start = useCallback(() => {
        setPhase((current) => (current === 'loading' ? current : 'loading'));
        if (failsafe.current !== null) window.clearTimeout(failsafe.current);
        failsafe.current = window.setTimeout(() => {
            setPhase((current) => (current === 'loading' ? 'done' : current));
        }, FAILSAFE_MS);
    }, []);

    // The route changed: the navigation landed.
    useEffect(() => {
        if (pathname === lastPath.current) return;
        lastPath.current = pathname;
        if (failsafe.current !== null) {
            window.clearTimeout(failsafe.current);
            failsafe.current = null;
        }
        setPhase('done');
    }, [pathname]);

    // Let the finished bar sit at 100% for a beat, then fade it away.
    useEffect(() => {
        if (phase !== 'done') return undefined;
        const timer = window.setTimeout(() => setPhase('idle'), DONE_HOLD_MS);
        return () => window.clearTimeout(timer);
    }, [phase]);

    useEffect(() => {
        const onClick = (event: MouseEvent) => {
            if (event.defaultPrevented) return;
            if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
            ) {
                return;
            }
            const anchor = (event.target as Element | null)?.closest('a');
            if (!(anchor instanceof HTMLAnchorElement)) return;
            if (anchor.target && anchor.target !== '_self') return;
            if (anchor.hasAttribute('download')) return;

            const url = new URL(anchor.href, window.location.href);
            if (url.origin !== window.location.origin) return;
            // Same path (hash or query only): no route change to wait for.
            if (url.pathname === window.location.pathname) return;

            start();
        };

        const onPopState = () => start();

        document.addEventListener('click', onClick, true);
        window.addEventListener('popstate', onPopState);
        return () => {
            document.removeEventListener('click', onClick, true);
            window.removeEventListener('popstate', onPopState);
            if (failsafe.current !== null)
                window.clearTimeout(failsafe.current);
        };
    }, [start]);

    const style =
        phase === 'loading'
            ? {
                  width: '85%',
                  opacity: 1,
                  transition:
                      'width 10s cubic-bezier(0.1, 0.75, 0.2, 1), opacity 120ms linear',
              }
            : phase === 'done'
              ? {
                    width: '100%',
                    opacity: 1,
                    transition: 'width 180ms ease-out, opacity 120ms linear',
                }
              : {
                    width: '0%',
                    opacity: 0,
                    // Reset the width only after the fade, so the bar does not slide back.
                    transition: 'width 0s linear 320ms, opacity 320ms ease-out',
                };

    return (
        <div
            aria-hidden="true"
            data-route-progress={phase}
            className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2px]"
        >
            <div className="h-full bg-accent" style={style} />
        </div>
    );
}
