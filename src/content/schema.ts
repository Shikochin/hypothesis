import { z } from 'zod';

/**
 * Content schemas.
 *
 * These are used by the build-time content pipeline (`scripts/build-content.ts`)
 * and by the `content:check` script. They are the single source of truth for
 * what a valid MDX file looks like.
 *
 * Design notes:
 * - Only `title`, `description`, `date` are required for a post. Everything
 *   else has a sensible default, so writing a new article needs very little
 *   frontmatter.
 * - Unknown keys are rejected (`strictObject`) so typos fail the build instead
 *   of being silently ignored.
 */

const dateString = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a calendar date in YYYY-MM-DD form')
    .refine((value) => {
        const parsed = new Date(`${value}T00:00:00Z`);
        return (
            !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().startsWith(value)
        );
    }, 'is not a real calendar date');

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugSchema = z
    .string()
    .min(1)
    .max(80)
    .regex(slugPattern, 'must be lowercase letters, digits and single hyphens');

const tagSchema = z.string().trim().min(1).max(40);

const seoSchema = z.strictObject({
    /** Overrides the `<title>` tag. Falls back to the post title. */
    title: z.string().min(1).max(120).optional(),
    /** Overrides the meta description. Falls back to `description`. */
    description: z.string().min(1).max(300).optional(),
    /** Absolute URL or a path under /public. Falls back to `cover` or the site OG image. */
    ogImage: z.string().min(1).optional(),
    /** Canonical URL, only needed when the content was first published elsewhere. */
    canonical: z.url().optional(),
    /** Keep the page out of search engines and the sitemap. */
    noIndex: z.boolean().default(false),
    keywords: z.array(tagSchema).max(20).optional(),
});

export const postFrontmatterSchema = z.strictObject({
    title: z.string().trim().min(1).max(120),
    /** Defaults to the file name without extension. */
    slug: slugSchema.optional(),
    description: z.string().trim().min(1).max(300),
    date: dateString,
    updatedAt: dateString.optional(),
    tags: z.array(tagSchema).max(12).default([]),
    /** Path under /public, e.g. `/images/cover.webp`. */
    cover: z.string().min(1).optional(),
    /** Cover image alt text. Falls back to the post title. */
    coverAlt: z.string().min(1).max(200).optional(),
    draft: z.boolean().default(false),
    /** Show on the home page hero / featured list. */
    featured: z.boolean().default(false),
    /** Overrides the site author. */
    author: z.string().trim().min(1).max(80).optional(),
    seo: seoSchema.optional(),
    /** Render the table of contents for this post. */
    toc: z.boolean().default(true),
    /** Manual ordering hint for pages only. */
    order: z.number().int().optional(),
});

export const pageFrontmatterSchema = z.strictObject({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(300).optional(),
    /** Defaults to the file name without extension. */
    slug: slugSchema.optional(),
    draft: z.boolean().default(false),
    updatedAt: dateString.optional(),
    seo: seoSchema.optional(),
    order: z.number().int().optional(),
    /** Hide from the main navigation even though the page exists. */
    hidden: z.boolean().default(false),
});

export const socialLinksSchema = z.strictObject({
    github: z.url().optional(),
    x: z.url().optional(),
    email: z.string().min(3).optional(),
    rss: z.string().optional(),
    mastodon: z.url().optional(),
    bluesky: z.url().optional(),
});

export const siteConfigSchema = z.strictObject({
    title: z.string().min(1).max(80),
    tagline: z.string().min(1).max(120).optional(),
    description: z.string().min(1).max(300),
    url: z.url(),
    locale: z.string().min(2).max(10).default('zh-CN'),
    timezone: z.string().min(1).default('Asia/Shanghai'),
    author: z.strictObject({
        name: z.string().min(1).max(80),
        avatar: z.string().min(1).optional(),
        socials: socialLinksSchema.default({}),
    }),
    nav: z
        .array(
            z.strictObject({
                label: z.string().min(1).max(24),
                href: z.string().min(1).max(120),
                /** Icon shown in the navigation dock. Falls back to a generic link icon. */
                icon: z
                    .enum(['home', 'posts', 'archive', 'tags', 'link'])
                    .optional(),
            }),
        )
        .default([]),
    footer: z
        .strictObject({
            since: z.number().int().min(1970).max(3000).optional(),
            license: z.string().max(60).optional(),
            licenseUrl: z.url().optional(),
        })
        .default({}),
    features: z
        .strictObject({
            annotations: z.boolean().default(true),
            comments: z.boolean().default(true),
        })
        .default({ annotations: true, comments: true }),
});

/** Shape of a parsed `annotations` selector, validated on the server. */
export const textQuoteSelectorSchema = z.strictObject({
    exact: z.string().min(1).max(2000),
    prefix: z.string().max(200).default(''),
    suffix: z.string().max(200).default(''),
    start: z.number().int().min(0).optional(),
    end: z.number().int().min(0).optional(),
});

/**
 * Portfolio content shown on the home page, validated from
 * `content/config/portfolio.yaml`. Every field is optional so an empty file is
 * a valid portfolio: the home page then simply omits the empty sections.
 */
export const portfolioConfigSchema = z.strictObject({
    hero: z
        .strictObject({
            /** Banner image behind the avatar, e.g. `/images/banner.webp`. */
            banner: z.string().min(1).optional(),
            /** Birthday used by the `{age}` token in `intro`. */
            birthday: dateString.optional(),
            /** Short role line under the name. */
            roles: z.array(z.string().min(1).max(40)).max(8).optional(),
            /** Bio paragraphs, rendered as plain text. */
            intro: z.array(z.string().min(1).max(400)).max(4).optional(),
        })
        .default({}),
    stack: z.array(z.string().min(1).max(40)).max(24).default([]),
    projects: z
        .array(
            z.strictObject({
                title: z.string().min(1).max(80),
                description: z.string().min(1).max(300),
                /** Path under /public, e.g. `/images/projects/foo.webp`. */
                image: z.string().min(1).optional(),
                imageAlt: z.string().min(1).max(200).optional(),
                tags: z.array(z.string().min(1).max(30)).max(8).default([]),
                /** Short state label, e.g. "在线" or "开发中". */
                status: z.string().max(30).optional(),
                live: z.url().optional(),
                repo: z.url().optional(),
            }),
        )
        .max(12)
        .default([]),
});

/**
 * Friend links shown on `/friends`, validated from
 * `content/config/friends.json`.
 */
const friendDescription = z.string().trim().max(160);

/**
 * One friend link.
 *
 * `description` and its short alias `desc` are both accepted so the JSON shown
 * in the application prompt on `/friends` is directly usable; when both are
 * present `description` wins.
 */
export const friendSchema = z
    .strictObject({
        name: z.string().trim().min(1).max(60),
        /** Optional one-liner; the card hides the line when empty. */
        description: friendDescription.optional(),
        desc: friendDescription.optional(),
        url: z
            .url()
            .refine(
                (value) => /^https?:\/\//i.test(value),
                'must be an http(s) URL',
            ),
        /** Absolute URL or a path under /public; omitted renders an initial. */
        avatar: z.string().trim().min(1).max(500).optional(),
    })
    .transform(({ desc, description, ...rest }) => ({
        ...rest,
        description: description ?? desc ?? '',
    }));

export const friendsSchema = z
    .array(friendSchema)
    .max(100)
    .superRefine((friends, ctx) => {
        const seen = new Set<string>();
        for (const [index, friend] of friends.entries()) {
            if (seen.has(friend.url)) {
                ctx.addIssue({
                    code: 'custom',
                    message: 'duplicate url',
                    path: [index, 'url'],
                });
            }
            seen.add(friend.url);
        }
    });

export type PostFrontmatter = z.infer<typeof postFrontmatterSchema>;
export type PageFrontmatter = z.infer<typeof pageFrontmatterSchema>;
export type SiteConfigInput = z.infer<typeof siteConfigSchema>;
export type PortfolioConfigInput = z.infer<typeof portfolioConfigSchema>;
export type SeoFrontmatter = z.infer<typeof seoSchema>;
export type TextQuoteSelector = z.infer<typeof textQuoteSelectorSchema>;
