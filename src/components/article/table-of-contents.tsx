'use client';

import { ListIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { Heading } from '@/content/types';
import { cn } from '@/lib/utils';

function useActiveHeading(headings: Heading[]): string | undefined {
    const [active, setActive] = useState<string | undefined>(headings[0]?.id);

    useEffect(() => {
        if (headings.length === 0) return;
        const elements = headings
            .map((heading) => document.getElementById(heading.id))
            .filter((element): element is HTMLElement => element !== null);
        if (elements.length === 0) return;

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries
                    .filter((entry) => entry.isIntersecting)
                    .sort(
                        (a, b) =>
                            a.boundingClientRect.top - b.boundingClientRect.top,
                    );
                if (visible[0]) {
                    setActive(visible[0].target.id);
                    return;
                }
                // Fall back to the last heading scrolled past.
                const scrolledPast = elements.filter(
                    (element) => element.getBoundingClientRect().top < 120,
                );
                const last = scrolledPast[scrolledPast.length - 1];
                if (last) setActive(last.id);
            },
            { rootMargin: '-96px 0px -70% 0px', threshold: [0, 1] },
        );

        for (const element of elements) observer.observe(element);
        return () => observer.disconnect();
    }, [headings]);

    return active;
}

function TocList({
    headings,
    active,
    onNavigate,
}: {
    headings: Heading[];
    active?: string;
    onNavigate?: () => void;
}) {
    return (
        <ul className="space-y-1.5 text-[0.8125rem]">
            {headings.map((heading) => (
                <li
                    key={heading.id}
                    className={cn(heading.depth === 3 && 'pl-3')}
                >
                    <a
                        href={`#${heading.id}`}
                        onClick={onNavigate}
                        className={cn(
                            'block border-l-2 py-0.5 pl-3 leading-snug transition-colors',
                            active === heading.id
                                ? 'border-accent text-fg'
                                : 'border-transparent text-fg-muted hover:border-line-strong hover:text-fg',
                        )}
                    >
                        {heading.text}
                    </a>
                </li>
            ))}
        </ul>
    );
}

/**
 * Table of contents with scroll spying.
 *
 * `sidebar` renders the sticky rail beside the article, `inline` renders the
 * collapsible toggle shown above the article when there is no room for a rail.
 * Both read the same headings.
 */
export function TableOfContents({
    headings,
    variant = 'sidebar',
}: {
    headings: Heading[];
    variant?: 'sidebar' | 'inline';
}) {
    const filtered = headings.filter((heading) => heading.depth >= 2);
    const active = useActiveHeading(filtered);
    const [open, setOpen] = useState(false);

    if (filtered.length < 2) return null;

    if (variant === 'sidebar') {
        return (
            <aside
                aria-label="目录"
                className="sticky top-24 max-h-[calc(100dvh-8rem)] overflow-y-auto"
            >
                <p className="mb-3 text-[0.7rem] font-medium uppercase tracking-[0.18em] text-fg-subtle">
                    目录
                </p>
                <TocList headings={filtered} active={active} />
            </aside>
        );
    }

    return (
        <div>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[0.78rem] text-fg-muted transition-colors hover:text-fg"
            >
                <ListIcon className="size-3.5" />
                目录
                <span className="text-fg-subtle">{filtered.length}</span>
            </button>
            {open ? (
                <div className="mt-3 rounded-lg border border-line bg-surface p-3">
                    <TocList
                        headings={filtered}
                        active={active}
                        onNavigate={() => setOpen(false)}
                    />
                </div>
            ) : null}
        </div>
    );
}
