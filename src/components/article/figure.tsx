import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Image with an optional caption, rendered from MDX `<Figure>`. */
export function Figure({
    src,
    alt,
    caption,
    width,
    height,
    className,
}: {
    src: string;
    alt: string;
    caption?: ReactNode;
    width?: number;
    height?: number;
    className?: string;
}) {
    return (
        <figure className={cn('article-figure', className)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src={src}
                alt={alt}
                width={width}
                height={height}
                loading="lazy"
                decoding="async"
                data-annotation-ignore=""
                className="w-full rounded-md border border-line bg-surface-muted"
            />
            {caption ? <figcaption>{caption}</figcaption> : null}
        </figure>
    );
}
