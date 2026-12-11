'use client';

import { useEffect, useState } from 'react';

/**
 * Subscribe to a CSS media query. Returns false until the first client
 * measurement, so server-rendered markup never disagrees with the layout the
 * browser actually has.
 */
export function useMediaQuery(query: string): boolean {
    const [matches, setMatches] = useState(false);

    useEffect(() => {
        if (
            typeof window === 'undefined' ||
            typeof window.matchMedia !== 'function'
        )
            return undefined;
        const media = window.matchMedia(query);
        const update = () => setMatches(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, [query]);

    return matches;
}
