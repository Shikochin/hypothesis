'use client';

import { PlayIcon } from 'lucide-react';
import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';

/**
 * Native `<video>` in a flat frame. The poster doubles as the idle state so
 * nothing downloads until the reader presses play.
 */
export function VideoPlayer({
    src,
    poster,
    caption,
    className,
}: {
    src: string;
    poster?: string;
    caption?: string;
    className?: string;
}) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [started, setStarted] = useState(false);

    function start() {
        setStarted(true);
        void videoRef.current?.play();
    }

    return (
        <figure className={cn('my-9', className)}>
            <div className="relative overflow-hidden rounded-lg border border-line bg-black shadow-card-md">
                <video
                    ref={videoRef}
                    className="aspect-video w-full"
                    src={src}
                    poster={poster}
                    controls={started}
                    playsInline
                    preload="none"
                    onPlay={() => setStarted(true)}
                >
                    你的浏览器不支持 video 元素。
                </video>

                {!started ? (
                    <button
                        type="button"
                        onClick={start}
                        aria-label="播放视频"
                        className="group absolute inset-0 grid place-items-center bg-gradient-to-t from-black/45 via-transparent to-transparent transition-colors hover:from-black/55"
                    >
                        <span className="grid size-14 place-items-center rounded-full bg-white text-black transition-transform duration-300 ease-[var(--ease-spring)] group-hover:scale-105">
                            <PlayIcon
                                className="ml-0.5 size-5"
                                fill="currentColor"
                            />
                        </span>
                    </button>
                ) : null}
            </div>
            {caption ? (
                <figcaption className="mt-3 text-center text-[0.82rem] text-fg-subtle">
                    {caption}
                </figcaption>
            ) : null}
        </figure>
    );
}
