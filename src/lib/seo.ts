import type { Metadata } from 'next';

import { siteConfig } from '@/content/generated/site';
import type { PageMeta, PostMeta } from '@/content/types';
import { absoluteUrl } from '@/content/url';

type SocialImage = {
    url: string;
    alt: string;
    width?: number;
    height?: number;
};

const DEFAULT_OG_IMAGE: SocialImage = {
    url: '/images/og-default.png',
    alt: `${siteConfig.title} · ${siteConfig.tagline ?? siteConfig.description}`,
    width: 1200,
    height: 630,
};

export type MetaInput = {
    title: string;
    description: string;
    /** Path beginning with `/`. Used for the canonical URL and OG url. */
    path: string;
    /** Absolute or public-relative image. */
    image?: string;
    imageAlt?: string;
    type?: 'website' | 'article';
    noIndex?: boolean;
    keywords?: string[];
    publishedTime?: string;
    modifiedTime?: string;
    authors?: string[];
};

/** Build a complete, consistent `Metadata` object for a page. */
export function buildMetadata(input: MetaInput): Metadata {
    const {
        title,
        description,
        path,
        image,
        imageAlt,
        type = 'website',
        noIndex = false,
        keywords,
        publishedTime,
        modifiedTime,
        authors,
    } = input;

    const canonical = absoluteUrl(path);
    const imageUrl = image
        ? image.startsWith('http')
            ? image
            : absoluteUrl(image)
        : undefined;
    const ogImage: SocialImage = imageUrl
        ? { url: imageUrl, alt: imageAlt ?? title, width: 1200, height: 630 }
        : DEFAULT_OG_IMAGE;

    const fullTitle =
        title === siteConfig.title ? title : `${title} · ${siteConfig.title}`;

    return {
        title: fullTitle,
        description,
        keywords,
        alternates: {
            canonical,
            types: {
                'application/rss+xml': absoluteUrl('/feed.xml'),
            },
        },
        robots: noIndex
            ? { index: false, follow: false }
            : {
                  index: true,
                  follow: true,
                  googleBot: { index: true, follow: true },
              },
        openGraph: {
            type,
            title: fullTitle,
            description,
            url: canonical,
            siteName: siteConfig.title,
            locale: siteConfig.locale.replace('-', '_'),
            images: [ogImage],
            ...(type === 'article'
                ? { publishedTime, modifiedTime, authors }
                : {}),
        },
        twitter: {
            card: 'summary_large_image',
            title: fullTitle,
            description,
            images: [ogImage.url],
        },
    };
}

export function postMetadata(post: PostMeta): Metadata {
    return buildMetadata({
        title: post.seo.title ?? post.title,
        description: post.seo.description ?? post.description,
        path: `/posts/${post.slug}`,
        image: post.seo.ogImage ?? post.cover,
        imageAlt: post.coverAlt ?? post.title,
        type: 'article',
        noIndex: post.seo.noIndex || post.draft,
        keywords: post.seo.keywords ?? post.tags,
        publishedTime: `${post.date}T00:00:00.000Z`,
        modifiedTime: `${post.updatedAt ?? post.date}T00:00:00.000Z`,
        authors: [post.author],
    });
}

export function pageMetadata(page: PageMeta): Metadata {
    return buildMetadata({
        title: page.seo.title ?? page.title,
        description: page.seo.description ?? page.description,
        path: `/${page.slug}`,
        image: page.seo.ogImage,
        type: 'website',
        noIndex: page.seo.noIndex || page.draft,
        keywords: page.seo.keywords,
    });
}

/** JSON-LD: the blog itself, rendered once in the root layout. */
export function websiteJsonLd() {
    return {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: siteConfig.title,
        alternateName: siteConfig.tagline,
        description: siteConfig.description,
        url: absoluteUrl('/'),
        inLanguage: siteConfig.locale,
        author: {
            '@type': 'Person',
            name: siteConfig.author.name,
        },
    };
}

/** JSON-LD: a blog post. */
export function articleJsonLd(post: PostMeta) {
    const url = absoluteUrl(`/posts/${post.slug}`);
    return {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.description,
        url,
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        datePublished: `${post.date}T00:00:00.000Z`,
        dateModified: `${post.updatedAt ?? post.date}T00:00:00.000Z`,
        inLanguage: siteConfig.locale,
        wordCount: post.wordCount,
        timeRequired: `PT${post.readingTime}M`,
        author: { '@type': 'Person', name: post.author },
        publisher: {
            '@type': 'Organization',
            name: siteConfig.title,
            url: absoluteUrl('/'),
        },
        image: absoluteUrl(
            post.seo.ogImage ?? post.cover ?? '/images/og-default.png',
        ),
        keywords: post.tags.join(', '),
    };
}

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: absoluteUrl(item.path),
        })),
    };
}
