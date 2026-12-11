'use client';

import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

import { cn } from '@/lib/utils';

type Theme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme';
const OPTIONS: Array<{ value: Theme; label: string; Icon: typeof SunIcon }> = [
    { value: 'light', label: '浅色', Icon: SunIcon },
    { value: 'dark', label: '深色', Icon: MoonIcon },
    { value: 'system', label: '跟随系统', Icon: MonitorIcon },
];

function applyTheme(theme: Theme) {
    const isDark =
        theme === 'dark' ||
        (theme === 'system' &&
            window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
}

function prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Three-state theme switch. Rendered as a single icon button that cycles
 * light → dark → system, matching the icon buttons in the dock.
 */
export function ThemeToggle({ className }: { className?: string }) {
    const [theme, setTheme] = useState<Theme>('system');
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const stored =
            (localStorage.getItem(STORAGE_KEY) as Theme | null) ?? 'system';
        setTheme(stored);
        setMounted(true);

        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = () => {
            if (
                (localStorage.getItem(STORAGE_KEY) as Theme | null) === 'system'
            )
                applyTheme('system');
        };
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
    }, []);

    const current =
        OPTIONS.find((option) => option.value === theme) ?? OPTIONS[2]!;
    const Icon = current.Icon;

    function cycle(event: React.MouseEvent<HTMLButtonElement>) {
        const index = OPTIONS.findIndex((option) => option.value === theme);
        const next = OPTIONS[(index + 1) % OPTIONS.length]!.value;

        const commit = () => {
            setTheme(next);
            localStorage.setItem(STORAGE_KEY, next);
            applyTheme(next);
        };

        const wasDark = document.documentElement.classList.contains('dark');
        const willBeDark =
            next === 'dark' ||
            (next === 'system' &&
                window.matchMedia('(prefers-color-scheme: dark)').matches);

        // The theme only visibly changes when the resolved scheme flips. Skip the
        // ripple for light↔system switches that resolve to the same colours, and
        // when the browser lacks View Transitions or the user prefers less motion.
        if (
            wasDark === willBeDark ||
            prefersReducedMotion() ||
            typeof document.startViewTransition !== 'function'
        ) {
            commit();
            return;
        }

        const rect = event.currentTarget.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const radius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y),
        );

        const transition = document.startViewTransition(() => {
            flushSync(commit);
        });

        transition.ready
            .then(() => {
                document.documentElement.animate(
                    {
                        clipPath: [
                            `circle(0px at ${x}px ${y}px)`,
                            `circle(${radius}px at ${x}px ${y}px)`,
                        ],
                    },
                    {
                        duration: 520,
                        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                        pseudoElement: '::view-transition-new(root)',
                    },
                );
            })
            .catch(() => {
                // A rapid second click skips the first transition; the theme is applied.
            });
    }

    return (
        <button
            type="button"
            onClick={cycle}
            aria-label={`主题：${current.label}（点击切换）`}
            title={`主题：${current.label}`}
            className={cn(
                'grid size-9 place-items-center rounded-full text-fg-subtle transition-colors',
                'hover:bg-surface-muted hover:text-fg',
                className,
            )}
        >
            {mounted ? (
                <Icon className="size-[1.05rem]" />
            ) : (
                <span className="size-[1.05rem]" />
            )}
        </button>
    );
}
