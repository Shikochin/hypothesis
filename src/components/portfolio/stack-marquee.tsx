import { BrainCircuitIcon, CodeIcon, ScanEyeIcon } from 'lucide-react';
import type { ComponentType } from 'react';

import {
    GitIcon,
    ReactIcon,
    TypeScriptIcon,
    VueIcon,
} from '@/components/icons/brand';
import { SectionHeading } from '@/components/portfolio/section-heading';

type Icon = ComponentType<{ className?: string }>;

/** Monochrome marks per stack entry, matched case-insensitively. */
const ICONS: Record<string, Icon> = {
    typescript: TypeScriptIcon,
    react: ReactIcon,
    vue: VueIcon,
    git: GitIcon,
    'machine vision': ScanEyeIcon,
    'machine learning': BrainCircuitIcon,
};

function StackPill({
    name,
    decorative = false,
}: {
    name: string;
    decorative?: boolean;
}) {
    const Icon = ICONS[name.trim().toLowerCase()] ?? CodeIcon;

    return (
        <span
            aria-hidden={decorative || undefined}
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-[0.8rem] text-fg-muted"
        >
            <Icon className="size-3.5 text-fg-subtle" />
            {name}
        </span>
    );
}

/**
 * Tech stack as a slow horizontal ticker. The track holds two copies of the
 * list so the CSS animation can loop seamlessly (see `.marquee-track`).
 */
export function StackMarquee({ items }: { items: string[] }) {
    if (items.length === 0) return null;

    return (
        <section className="mt-14">
            <SectionHeading eyebrow="Stack" title="技术栈" />
            <div className="marquee overflow-hidden py-1">
                <div className="marquee-track gap-2">
                    {items.map((item) => (
                        <StackPill key={item} name={item} />
                    ))}
                    {items.map((item) => (
                        <StackPill
                            key={`${item}-copy`}
                            name={item}
                            decorative
                        />
                    ))}
                </div>
            </div>
        </section>
    );
}
