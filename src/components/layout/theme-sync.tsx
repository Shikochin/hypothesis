'use client';

import { useEffect } from 'react';

/**
 * Re-apply the stored theme after hydration for boundaries that can render
 * outside the root layout's `<head>` script (notably Next's development
 * not-found shell). Normal pages are already handled by `ThemeScript` before
 * first paint; this keeps the 404 page from staying light in dark mode.
 */
export function ThemeSync() {
    useEffect(() => {
        const media = window.matchMedia('(prefers-color-scheme: dark)');

        const apply = () => {
            try {
                const stored = localStorage.getItem('theme') ?? 'system';
                const dark =
                    stored === 'dark' || (stored === 'system' && media.matches);
                document.documentElement.classList.toggle('dark', dark);
                document.documentElement.style.colorScheme = dark
                    ? 'dark'
                    : 'light';
            } catch {
                // Private mode can reject localStorage; the default palette is fine.
            }
        };

        apply();
        const onChange = () => {
            try {
                if ((localStorage.getItem('theme') ?? 'system') === 'system')
                    apply();
            } catch {
                // Ignore storage failures; the media query still reflects the system.
            }
        };
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
    }, []);

    return null;
}
