'use client';

import { useEffect, useRef, useState } from 'react';

/** Start once the section is near the viewport, and keep it mounted afterwards. */
export function useNearViewport<T extends HTMLElement = HTMLDivElement>(
    enabled = true,
) {
    const ref = useRef<T>(null);
    const [near, setNear] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!enabled || near || !element) return;
        if (typeof IntersectionObserver === 'undefined') {
            setNear(true);
            return;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                observer.disconnect();
                setNear(true);
            },
            { rootMargin: '160px 0px' },
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, [enabled, near]);

    return { ref, near };
}
