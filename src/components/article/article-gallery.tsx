"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/**
 * Click an image in the article body to open it as a slideshow. All images in
 * the body are collected on click, so the overlay can page through them with
 * the arrow keys or the on-screen controls. The images stay server-rendered;
 * this component only delegates the click.
 */

type GalleryImage = {
  src: string;
  alt: string;
  caption: string;
};

export function ArticleGallery({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<number | null>(null);
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [active, setActive] = useState<number | null>(null);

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
      const image = target.closest("img");
      if (!(image instanceof HTMLImageElement) || !root.contains(image)) return;

      const all = Array.from(root.querySelectorAll<HTMLImageElement>("img")).filter(
        (item) => item.src.length > 0,
      );
      const index = all.indexOf(image);
      if (index === -1) return;

      event.preventDefault();
      setImages(
        all.map((item) => {
          const caption = item.closest("figure")?.querySelector("figcaption")?.textContent?.trim();
          return {
            src: item.currentSrc || item.src,
            alt: item.alt,
            caption: caption || item.alt,
          };
        }),
      );
      setActive(index);
    };

    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, []);

  const close = useCallback(() => setActive(null), []);

  const step = useCallback(
    (delta: number) => {
      setActive((current) => {
        if (current === null || images.length < 2) return current;
        return (current + delta + images.length) % images.length;
      });
    },
    [images.length],
  );

  const position = active ?? 0;
  const current = active === null ? null : images[position] ?? null;

  return (
    <div ref={containerRef}>
      {children}

      <DialogPrimitive.Root
        open={current !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            className="fixed inset-0 z-[60] flex flex-col bg-black/95 text-white outline-none select-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                step(-1);
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                step(1);
              }
            }}
            onTouchStart={(event) => {
              touchStart.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const start = touchStart.current;
              touchStart.current = null;
              const end = event.changedTouches[0]?.clientX;
              if (start === null || end === undefined) return;
              const delta = end - start;
              if (Math.abs(delta) > 48) step(delta > 0 ? -1 : 1);
            }}
          >
            <DialogPrimitive.Title className="sr-only">图片预览</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {current === null
                ? "图片预览"
                : `${current.caption || "图片"}（第 ${position + 1} 张，共 ${images.length} 张）`}
            </DialogPrimitive.Description>

            <button
              type="button"
              onClick={close}
              aria-label="关闭图片预览"
              className="absolute top-4 right-4 z-10 grid size-10 place-items-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
            >
              <XIcon className="size-5" />
            </button>

            {images.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="上一张"
                  className="absolute top-1/2 left-3 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white sm:left-6 sm:size-12"
                >
                  <ChevronLeftIcon className="size-5 sm:size-6" />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="下一张"
                  className="absolute top-1/2 right-3 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white sm:right-6 sm:size-12"
                >
                  <ChevronRightIcon className="size-5 sm:size-6" />
                </button>
              </>
            ) : null}

            <div className="pointer-events-none flex min-h-0 flex-1 items-center justify-center px-4 py-20 sm:px-20">
              {current ? (
                <img
                  key={`${position}-${current.src}`}
                  src={current.src}
                  alt={current.alt}
                  className="pointer-events-auto max-h-full max-w-full animate-in fade-in-0 object-contain duration-200"
                />
              ) : null}
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-1 px-4 text-center">
              {current?.caption ? (
                <p className="max-w-3xl text-[0.82rem] leading-relaxed text-white/70">
                  {current.caption}
                </p>
              ) : null}
              {images.length > 1 ? (
                <p className="font-mono text-[0.7rem] text-white/45">
                  {position + 1} / {images.length}
                </p>
              ) : null}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
