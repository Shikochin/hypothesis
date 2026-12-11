import type { MDXComponents } from 'mdx/types';
import type { ComponentType } from 'react';

/** A heading extracted from a compiled MDX document, used by the table of contents. */
export type Heading = {
    id: string;
    text: string;
    depth: 2 | 3;
};

export type SeoMeta = {
    title?: string;
    description?: string;
    ogImage?: string;
    canonical?: string;
    noIndex: boolean;
    keywords?: string[];
};

/** Shared metadata for any compiled MDX document. */
type ContentBase = {
    /** URL segment. For posts this is `/posts/<slug>`. */
    slug: string;
    title: string;
    description: string;
    tags: string[];
    draft: boolean;
    /** Repository-relative path of the source file, e.g. `content/posts/foo.mdx`. */
    filePath: string;
    /**
     * SHA-256 (first 16 hex chars) of the MDX body without frontmatter.
     * Stable identifier for the *content* of an article: annotation anchors are
     * stored against it so they can be re-resolved after an edit.
     */
    contentHash: string;
    headings: Heading[];
    seo: SeoMeta;
};

export type PostMeta = ContentBase & {
    /** ISO date (YYYY-MM-DD). */
    date: string;
    updatedAt?: string;
    featured: boolean;
    author: string;
    cover?: string;
    coverAlt?: string;
    toc: boolean;
    /** Estimated reading time in minutes, rounding up. */
    readingTime: number;
    wordCount: number;
    /** First paragraph of plain text, used for cards and meta descriptions. */
    excerpt: string;
};

export type PageMeta = ContentBase & {
    updatedAt?: string;
    hidden: boolean;
    order?: number;
};

/** What a compiled MDX module exports. */
export type MdxModule = {
    default: ComponentType<{ components?: MDXComponents }>;
};

/** Lazily loaded compiled MDX bodies, keyed by slug. */
export type MdxLoaders = Record<string, () => Promise<MdxModule>>;

export type SearchIndexEntry = {
    slug: string;
    title: string;
    description: string;
    excerpt: string;
    date: string;
    tags: string[];
    headings: string[];
    /** Plain text of the article body, truncated by the pipeline. */
    text: string;
};

export type SearchIndex = {
    /** Build timestamp, useful to confirm a deployed index is fresh. */
    generatedAt: string;
    entries: SearchIndexEntry[];
};

export type TagSummary = {
    name: string;
    slug: string;
    count: number;
};

export type ArchiveYear = {
    year: number;
    posts: PostMeta[];
};

/** Site-wide configuration, validated from `content/config/site.yaml`. */
export type SiteConfig = {
    title: string;
    tagline?: string;
    description: string;
    url: string;
    locale: string;
    timezone: string;
    author: {
        name: string;
        avatar?: string;
        socials: SocialLinks;
    };
    nav: Array<{ label: string; href: string; icon?: NavIcon }>;
    footer: {
        since?: number;
        license?: string;
        licenseUrl?: string;
    };
    features: {
        annotations: boolean;
        comments: boolean;
    };
};

export type NavIcon = 'home' | 'posts' | 'archive' | 'tags' | 'link';

/** A friend link shown on `/friends`, from `content/config/friends.json`. */
export type Friend = {
    name: string;
    description: string;
    url: string;
    avatar?: string;
};

/** Home page portfolio content, validated from `content/config/portfolio.yaml`. */
export type PortfolioConfig = {
    hero: {
        banner?: string;
        /**
         * Intrinsic size of `banner`, filled in by the content build from the file
         * header. The hero uses it to give the banner box its final shape before
         * the image decodes. Absent for remote or unreadable files.
         */
        bannerSize?: { width: number; height: number };
        birthday?: string;
        roles?: string[];
        intro?: string[];
    };
    stack: string[];
    projects: Array<{
        title: string;
        description: string;
        image?: string;
        imageAlt?: string;
        tags: string[];
        status?: string;
        live?: string;
        repo?: string;
    }>;
};

/** Contribution calendar fetched from the GitHub API at build time. */
export type GitHubActivity = {
    login: string;
    total: number;
    days: Array<{ date: string; count: number }>;
    /** Repositories created inside the calendar window, one entry per repo. */
    repos: Array<{ date: string; name: string }>;
};

export type SocialLinks = {
    github?: string;
    x?: string;
    email?: string;
    rss?: string;
    mastodon?: string;
    bluesky?: string;
};

/** Result of validating the whole content tree. */
export type ContentStats = {
    posts: number;
    publishedPosts: number;
    drafts: number;
    pages: number;
    words: number;
    tags: number;
    includeDrafts: boolean;
    durationMs: number;
};
