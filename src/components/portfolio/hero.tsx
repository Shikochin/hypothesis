import { MailIcon } from 'lucide-react';
import { Fragment } from 'react';
import { preload } from 'react-dom';

import { GitHubIcon, XIcon } from '@/components/icons/brand';
import { Age } from '@/components/portfolio/age';
import { RotatingText } from '@/components/portfolio/rotating-text';
import { Button } from '@/components/ui/button';
import { portfolio, site } from '@/content';
import { BANNER_SIZES, bannerSrcSet } from '@/lib/banner-srcset';

const AGE_TOKEN = '{age}';

function handleOf(url: string | undefined): string | undefined {
    const segment = url?.replace(/\/+$/, '').split('/').pop();
    return segment ? `@${segment}` : undefined;
}

/**
 * Profile header laid out like a social profile: banner, avatar overlapping
 * it, name, handle, bio and the links that identify the author elsewhere.
 */
export function PortfolioHero() {
    const { hero } = portfolio;
    const socials = site.author.socials;
    const handle = handleOf(socials.x);

    const bannerSrcset = hero.banner ? bannerSrcSet(hero.banner) : undefined;
    if (hero.banner) {
        // Same candidates and sizes as the <img>, so the browser preloads the
        // one file it will actually render instead of the full source PNG.
        preload(hero.banner, {
            as: 'image',
            imageSrcSet: bannerSrcset,
            imageSizes: BANNER_SIZES,
            fetchPriority: 'high',
        });
    }

    return (
        <section className="pt-10 pb-10 sm:pt-12">
            {/*
        The banner is shown whole: full width, height from the image itself.
        The box is pinned to the image's intrinsic ratio (read at build time) so
        it is final before the image decodes — otherwise a browser that sizes
        the frame from a placeholder, Safari included, renders a differently
        shaped banner and crops it.
      */}
            <div
                className="overflow-hidden border border-line bg-surface-muted"
                style={
                    hero.bannerSize
                        ? {
                              aspectRatio: `${hero.bannerSize.width} / ${hero.bannerSize.height}`,
                          }
                        : undefined
                }
            >
                {hero.banner ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={hero.banner}
                        srcSet={bannerSrcset}
                        sizes={BANNER_SIZES}
                        alt=""
                        width={hero.bannerSize?.width}
                        height={hero.bannerSize?.height}
                        fetchPriority="high"
                        decoding="async"
                        className="block h-auto w-full"
                    />
                ) : (
                    <div className="h-32 sm:h-44" />
                )}
            </div>

            <div className="flex items-end justify-between gap-4">
                <div className="-mt-12 size-24 shrink-0 overflow-hidden rounded-full border-4 border-canvas bg-surface-muted sm:-mt-16 sm:size-28">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={site.author.avatar ?? '/images/avatar.svg'}
                        alt={site.author.name}
                        width={112}
                        height={112}
                        decoding="async"
                        className="size-full object-cover"
                    />
                </div>

                <div className="flex items-center gap-2 pb-1">
                    {socials.x ? (
                        <Button asChild size="sm">
                            <a href={socials.x} rel="noreferrer">
                                关注
                            </a>
                        </Button>
                    ) : null}
                </div>
            </div>

            <h1 className="mt-3 text-[1.5rem] leading-tight font-semibold tracking-[-0.02em] text-fg">
                {site.author.name}
            </h1>
            {handle ? (
                <p className="text-[0.9rem] text-fg-subtle">{handle}</p>
            ) : null}

            <div className="mt-4 space-y-2 text-[0.95rem] leading-relaxed text-fg">
                {hero.roles && hero.roles.length > 0 ? (
                    <p>
                        <RotatingText texts={hero.roles} />
                    </p>
                ) : null}
                {hero.intro?.map((paragraph) => (
                    <p key={paragraph}>
                        {paragraph.split(AGE_TOKEN).map((part, index) => (
                            <Fragment key={index}>
                                {index > 0 && hero.birthday ? (
                                    <Age birthday={hero.birthday} />
                                ) : null}
                                {part}
                            </Fragment>
                        ))}
                    </p>
                ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.82rem] text-fg-subtle">
                {socials.github ? (
                    <a
                        href={socials.github}
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-fg"
                    >
                        <GitHubIcon className="size-3.5" />
                        {handleOf(socials.github)}
                    </a>
                ) : null}
                {socials.x ? (
                    <a
                        href={socials.x}
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-fg"
                    >
                        <XIcon className="size-3.5" />
                        {handleOf(socials.x)}
                    </a>
                ) : null}
                {socials.email ? (
                    <a
                        href={`mailto:${socials.email}`}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-fg"
                    >
                        <MailIcon className="size-3.5" />
                        {socials.email}
                    </a>
                ) : null}
            </div>
        </section>
    );
}
