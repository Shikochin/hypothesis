'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { useDeferredComponent } from '@/lib/use-deferred-component';

import type { GalleryImage } from './article-gallery-dialog';

const loadGallery = () =>
    import('./article-gallery-dialog').then(
        (module) => module.ArticleGalleryDialog,
    );

/**
 * Click an image in the article body to open it as a slideshow. All images in
 * the body are collected on click, so the overlay can page through them with
 * the arrow keys or the on-screen controls. The images stay server-rendered;
 * this component only delegates the click.
 */
export function ArticleGallery({ children }: { children: ReactNode }) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [images, setImages] = useState<GalleryImage[]>([]);
    const [active, setActive] = useState<number | null>(null);
    const {
        Component: GalleryDialog,
        failed,
        retry,
    } = useDeferredComponent(loadGallery, active !== null);

    useEffect(() => {
        const root = containerRef.current;
        if (root === null) return undefined;

        const onClick = (event: MouseEvent) => {
            if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
            ) {
                return;
            }
            const target = event.target;
            if (!(target instanceof Element)) return;
            const image = target.closest('img');
            if (!(image instanceof HTMLImageElement) || !root.contains(image))
                return;

            const all = Array.from(
                root.querySelectorAll<HTMLImageElement>('img'),
            ).filter((item) => item.src.length > 0);
            const index = all.indexOf(image);
            if (index === -1) return;

            event.preventDefault();
            if (failed) retry();
            setImages(
                all.map((item) => {
                    const caption = item
                        .closest('figure')
                        ?.querySelector('figcaption')
                        ?.textContent?.trim();
                    return {
                        src: item.currentSrc || item.src,
                        alt: item.alt,
                        caption: caption || item.alt,
                    };
                }),
            );
            setActive(index);
        };

        root.addEventListener('click', onClick);
        return () => root.removeEventListener('click', onClick);
    }, [failed, retry]);

    const close = useCallback(() => setActive(null), []);

    useEffect(() => {
        if (active === null || GalleryDialog) return;
        const cancel = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close();
        };
        window.addEventListener('keydown', cancel);
        return () => window.removeEventListener('keydown', cancel);
    }, [active, close, GalleryDialog]);

    const step = useCallback(
        (delta: number) => {
            setActive((current) => {
                if (current === null || images.length < 2) return current;
                return (current + delta + images.length) % images.length;
            });
        },
        [images.length],
    );

    return (
        <div ref={containerRef}>
            {children}

            {GalleryDialog ? (
                <GalleryDialog
                    images={images}
                    active={active}
                    close={close}
                    step={step}
                />
            ) : null}
            <span role="status" className="sr-only">
                {active !== null &&
                    !GalleryDialog &&
                    (failed
                        ? '图片预览加载失败，请再次点击图片。'
                        : '正在加载图片预览…')}
            </span>
        </div>
    );
}
