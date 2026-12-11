import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

import { compile } from '@mdx-js/mdx';
import rehypeShiki from '@shikijs/rehype';
import matter from 'gray-matter';
import { toString } from 'hast-util-to-string';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';
import { parse as parseYaml } from 'yaml';
import type { Element, ElementContent, Root } from 'hast';
import type { Plugin, PluggableList } from 'unified';
import type { ZodError } from 'zod';

import { inspectImageFile } from './image-size';
import type { ImageDimensions } from './image-size';
import {
    friendsSchema,
    pageFrontmatterSchema,
    portfolioConfigSchema,
    postFrontmatterSchema,
    siteConfigSchema,
} from '@/content/schema';
import { RESERVED_PAGE_SLUGS } from '@/content/terms';
import type {
    ContentStats,
    Friend,
    Heading,
    PageMeta,
    PortfolioConfig,
    PostMeta,
    SearchIndex,
    SiteConfig,
} from '@/content/types';

export const CONTENT_ROOT = 'content';
export const PUBLIC_DIR = 'public';
export const POSTS_DIR = path.join(CONTENT_ROOT, 'posts');
export const PAGES_DIR = path.join(CONTENT_ROOT, 'pages');
export const SITE_CONFIG_FILE = path.join(CONTENT_ROOT, 'config', 'site.yaml');
export const PORTFOLIO_CONFIG_FILE = path.join(
    CONTENT_ROOT,
    'config',
    'portfolio.yaml',
);
export const FRIENDS_CONFIG_FILE = path.join(
    CONTENT_ROOT,
    'config',
    'friends.json',
);
export const GENERATED_DIR = path.join('src', 'content', 'generated');

/** Characters of body text kept per article in the client search index. */
const SEARCH_TEXT_LIMIT = 4000;

export class ContentError extends Error {
    readonly details: string[];

    constructor(message: string, details: string[] = []) {
        super(
            details.length > 0
                ? `${message}\n${details.map((line) => `  ${line}`).join('\n')}`
                : message,
        );
        this.name = 'ContentError';
        this.details = details;
    }

    format(): string {
        return this.message;
    }
}

export type CompiledContent<TMeta> = {
    meta: TMeta;
    /** Generated ESM source of the compiled MDX module. */
    source: string;
    /** Body rendered down to plain text, used by the search index. */
    plainText: string;
};

export type ContentBuild = {
    posts: CompiledContent<PostMeta>[];
    pages: CompiledContent<PageMeta>[];
    site: SiteConfig;
    portfolio: PortfolioConfig;
    friends: Friend[];
    searchIndex: SearchIndex;
    stats: ContentStats;
    warnings: string[];
};

function isDraftIncluded(): boolean {
    const raw = process.env.INCLUDE_DRAFTS;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return process.env.NODE_ENV === 'development';
}

function formatZodIssues(file: string, error: ZodError): string[] {
    return error.issues.map((issue) => {
        const location =
            issue.path.length > 0 ? issue.path.join('.') : '(frontmatter)';
        return `${file} → ${location}: ${issue.message}`;
    });
}

async function listMdxFiles(dir: string): Promise<string[]> {
    let entries;
    try {
        entries = await readdir(dir, { withFileTypes: true, recursive: true });
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
        throw error;
    }
    return entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.mdx'))
        .map((entry) => path.join(entry.parentPath, entry.name))
        .sort();
}

/** Normalised slug used for tag routes. Keeps CJK characters intact. */
export function toTermSlug(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .replace(/[\s/\\?#%]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/**
 * Strip MDX/Markdown syntax down to readable plain text.
 * Used for excerpts, reading time and the client-side search index.
 */
export function toPlainText(body: string): string {
    return body
        .replace(/^\s*(import|export)\s[^\n]*$/gm, ' ')
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/~~~[\s\S]*?~~~/g, ' ')
        .replace(/<[^>\n]{1,300}>/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^\s*>\s?/gm, '')
        .replace(/[*_~`]/g, '')
        .replace(/\|/g, ' ')
        .replace(/^\s*[-:+]{3,}\s*$/gm, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff]/gu;

/** Chinese-aware reading time: CJK characters and Latin words are counted separately. */
export function countReading(text: string): {
    wordCount: number;
    readingTime: number;
} {
    const cjkMatches = text.match(CJK);
    const cjkChars = cjkMatches ? cjkMatches.length : 0;
    const latinWords = text
        .replace(CJK, ' ')
        .split(/\s+/)
        .filter((word) => /[a-zA-Z0-9]/.test(word)).length;
    const wordCount = cjkChars + latinWords;
    const minutes = Math.max(1, Math.ceil(cjkChars / 350 + latinWords / 220));
    return { wordCount, readingTime: minutes };
}

export function excerptOf(text: string, limit = 160): string {
    if (text.length <= limit) return text;
    const cut = text.slice(0, limit);
    const lastSpace = cut.lastIndexOf(' ');
    const lastSentence = cut.lastIndexOf('。');
    const end = Math.max(lastSpace, lastSentence);
    const safe = end > limit * 0.6 ? cut.slice(0, end) : cut;
    return `${safe.trimEnd()}…`;
}

export function hashBody(body: string): string {
    return createHash('sha256').update(body, 'utf8').digest('hex').slice(0, 16);
}

/**
 * Wraps highlighted code blocks with a macOS-style header: three decorative
 * traffic lights, the language label and a copy button. Runs after Shiki, so the
 * raw code can be recovered from the highlighted tree without duplicating it
 * into an attribute.
 */
const rehypeCodeBlockFrame: Plugin<[], Root> = () => (tree) => {
    visit(tree, 'element', (node: Element, index, parent) => {
        if (node.tagName !== 'pre' || !parent || index === undefined) return;
        if (parent.type === 'element' && parent.tagName === 'figure') return;
        const code = node.children.find(
            (child): child is Element =>
                child.type === 'element' && child.tagName === 'code',
        );
        if (!code) return;
        const languageClass = ([] as unknown[]).concat(
            code.properties?.className ?? [],
        );
        const language = languageClass
            .map((value) => String(value))
            .find((value) => value.startsWith('language-'))
            ?.replace('language-', '');

        const dot = (color: 'red' | 'yellow' | 'green'): Element => ({
            type: 'element',
            tagName: 'span',
            properties: {
                className: ['code-block__dot', `code-block__dot--${color}`],
            },
            children: [],
        });

        const meta: Element = {
            type: 'element',
            tagName: 'span',
            properties: { className: ['code-block__meta'] },
            children: [
                {
                    type: 'element',
                    tagName: 'span',
                    properties: {
                        className: ['code-block__dots'],
                        'aria-hidden': 'true',
                    },
                    children: [dot('red'), dot('yellow'), dot('green')],
                },
                {
                    type: 'element',
                    tagName: 'span',
                    properties: { className: ['code-block__lang'] },
                    children: [{ type: 'text', value: language ?? 'text' }],
                },
            ],
        };

        const header: Element = {
            type: 'element',
            tagName: 'div',
            properties: { className: ['code-block__header'] },
            children: [
                meta,
                {
                    type: 'element',
                    tagName: 'button',
                    properties: {
                        type: 'button',
                        className: ['code-block__copy'],
                        'data-copy-code': '',
                        'aria-label': '复制代码',
                    },
                    children: [{ type: 'text', value: '复制' }],
                },
            ],
        };

        const figure: Element = {
            type: 'element',
            tagName: 'figure',
            properties: {
                className: ['code-block'],
                'data-language': language ?? 'text',
            },
            children: [header, node],
        };
        parent.children[index] = figure as ElementContent;
    });
};

/**
 * A markdown image alone in a paragraph becomes a real `<figure>` with a
 * caption (the title, falling back to the alt text).
 *
 * MDX wraps every image in a `<p>`; rendering a `<figure>` component for it
 * would nest a block element inside a paragraph, which the HTML parser and
 * React's hydration both reject. Images that sit inline with text are left
 * alone — the renderer draws those as plain `<img>`.
 */
const rehypeImageFigure: Plugin<[], Root> = () => (tree) => {
    visit(tree, 'element', (node: Element, index, parent) => {
        if (node.tagName !== 'p' || parent === undefined || index === undefined)
            return;
        const meaningful = node.children.filter(
            (child) => !(child.type === 'text' && child.value.trim() === ''),
        );
        if (meaningful.length !== 1) return;
        const image = meaningful[0];
        if (
            image === undefined ||
            image.type !== 'element' ||
            image.tagName !== 'img'
        )
            return;

        const title = image.properties?.title;
        const alt = image.properties?.alt;
        const caption =
            typeof title === 'string'
                ? title
                : typeof alt === 'string'
                  ? alt.trim()
                  : '';

        const figure: Element = {
            type: 'element',
            tagName: 'figure',
            properties: { className: ['article-figure'] },
            children: [
                {
                    ...image,
                    properties: {
                        ...image.properties,
                        loading: 'lazy',
                        decoding: 'async',
                        'data-annotation-ignore': '',
                    },
                },
                ...(caption.length > 0
                    ? [
                          {
                              type: 'element' as const,
                              tagName: 'figcaption',
                              properties: {},
                              children: [
                                  { type: 'text' as const, value: caption },
                              ],
                          },
                      ]
                    : []),
            ],
        };

        parent.children[index] = figure as ElementContent;
    });
};

function mdxPipeline(headings: Heading[]): {
    remarkPlugins: PluggableList;
    rehypePlugins: PluggableList;
} {
    return {
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
            rehypeSlug,
            [
                rehypeAutolinkHeadings,
                {
                    behavior: 'wrap' as const,
                    properties: { className: ['heading-anchor'] },
                },
            ],
            (() => (tree: Root) => {
                // Collect headings after slug + autolink so ids and text are final.
                visit(tree, 'element', (node: Element) => {
                    if (node.tagName !== 'h2' && node.tagName !== 'h3') return;
                    const id =
                        typeof node.properties?.id === 'string'
                            ? node.properties.id
                            : undefined;
                    const text = toString(node).trim();
                    if (!id || text.length === 0) return;
                    headings.push({
                        id,
                        text,
                        depth: node.tagName === 'h2' ? 2 : 3,
                    });
                });
            }) satisfies Plugin<[], Root>,
            // Wrapping runs before Shiki: the Markdown handler already tagged the
            // <code> element with `language-xxx`, and Shiki then highlights the nested
            // <pre> in place, keeping the copy-button frame intact.
            rehypeCodeBlockFrame,
            [
                rehypeShiki,
                {
                    lazy: true,
                    addLanguageClass: true,
                    defaultLanguage: 'text',
                    themes: { light: 'github-light', dark: 'github-dark' },
                    defaultColor: false,
                },
            ],
            rehypeImageFigure,
        ],
    };
}

type CompiledMdx = {
    source: string;
    headings: Heading[];
    /** Plain text of the body, reused for excerpts and the search index. */
    plainText: string;
};

async function compileMdx(
    body: string,
    filePath: string,
): Promise<CompiledMdx> {
    const headings: Heading[] = [];
    try {
        const compiled = await compile(body, {
            outputFormat: 'program',
            format: 'mdx',
            development: false,
            ...mdxPipeline(headings),
        });
        const banner =
            `// AUTO-GENERATED from ${filePath}. Do not edit by hand.\n` +
            '// Regenerate with `pnpm content:build`.\n' +
            '// @ts-nocheck — compiled output, typed through the MdxModule contract instead.\n\n';
        return {
            source: banner + String(compiled),
            headings,
            plainText: toPlainText(body),
        };
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ContentError(`Failed to compile MDX: ${filePath}`, [reason]);
    }
}

function readFrontmatter(
    raw: string,
    filePath: string,
): {
    data: Record<string, unknown>;
    body: string;
} {
    try {
        const parsed = matter(raw);
        return {
            data: parsed.data as Record<string, unknown>,
            body: parsed.content,
        };
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ContentError(`Invalid frontmatter: ${filePath}`, [reason]);
    }
}

export async function loadSiteConfig(root: string): Promise<SiteConfig> {
    const file = path.join(root, SITE_CONFIG_FILE);
    const raw = await readFile(file, 'utf8');
    let data: unknown;
    try {
        data = parseYaml(raw);
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ContentError(`Invalid YAML: ${SITE_CONFIG_FILE}`, [reason]);
    }
    const parsed = siteConfigSchema.safeParse(data);
    if (!parsed.success) {
        throw new ContentError(
            'Invalid site configuration',
            formatZodIssues(SITE_CONFIG_FILE, parsed.error),
        );
    }
    return parsed.data;
}

/**
 * Filesystem path for a site-local asset URL, or `undefined` when the URL is
 * remote or would resolve outside `public/`.
 */
function publicFilePath(root: string, url: string): string | undefined {
    if (!url.startsWith('/')) return undefined;
    const pathname = url.split(/[?#]/)[0];
    if (!pathname) return undefined;
    const publicDir = path.join(root, PUBLIC_DIR);
    const file = path.join(publicDir, pathname);
    const relative = path.relative(publicDir, file);
    if (
        relative === '' ||
        relative.startsWith('..') ||
        path.isAbsolute(relative)
    )
        return undefined;
    return file;
}

/**
 * Read a site-local banner so the home page can render it at its own aspect
 * ratio from the first paint.
 *
 * The URL gains a content hash: a replaced banner then reaches browsers and
 * CDNs that cached the previous bytes, instead of leaving them on a stale crop.
 * The size becomes `width`/`height` on the `<img>`, which is what lets the hero
 * reserve the right box before the image decodes — the frame Safari sized from
 * a placeholder is how the banner ended up cropped there.
 *
 * Remote URLs and formats we cannot read are returned untouched, and the hero
 * falls back to `width: 100%; height: auto`.
 */
async function decorateHeroBanner(
    root: string,
    banner: string | undefined,
    warnings: string[],
): Promise<{ banner?: string; bannerSize?: ImageDimensions }> {
    if (!banner) return {};

    const file = publicFilePath(root, banner);
    if (!file) return {};

    let meta;
    try {
        meta = await inspectImageFile(file);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        warnings.push(
            `${PORTFOLIO_CONFIG_FILE} → hero.banner points at a missing file: ${banner}`,
        );
        return {};
    }
    if (!meta) return {};

    const url = new URL(banner, 'https://placeholder.invalid');
    url.searchParams.set('v', meta.version);

    return {
        banner: `${url.pathname}${url.search}`,
        bannerSize: { width: meta.width, height: meta.height },
    };
}

/**
 * The portfolio file is optional: a repository without it still builds, and the
 * home page simply renders without the portfolio sections.
 */
export async function loadPortfolioConfig(
    root: string,
    warnings: string[] = [],
): Promise<PortfolioConfig> {
    const file = path.join(root, PORTFOLIO_CONFIG_FILE);
    let raw: string;
    try {
        raw = await readFile(file, 'utf8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
            return portfolioConfigSchema.parse({});
        throw error;
    }

    let data: unknown;
    try {
        data = parseYaml(raw);
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ContentError(`Invalid YAML: ${PORTFOLIO_CONFIG_FILE}`, [
            reason,
        ]);
    }
    const parsed = portfolioConfigSchema.safeParse(data ?? {});
    if (!parsed.success) {
        throw new ContentError(
            'Invalid portfolio configuration',
            formatZodIssues(PORTFOLIO_CONFIG_FILE, parsed.error),
        );
    }

    const banner = await decorateHeroBanner(
        root,
        parsed.data.hero.banner,
        warnings,
    );
    if (Object.keys(banner).length === 0) return parsed.data;

    return { ...parsed.data, hero: { ...parsed.data.hero, ...banner } };
}

/**
 * Friend links are optional: a repository without the file renders the empty
 * state on `/friends` instead of failing the build.
 */
export async function loadFriends(root: string): Promise<Friend[]> {
    const file = path.join(root, FRIENDS_CONFIG_FILE);
    let raw: string;
    try {
        raw = await readFile(file, 'utf8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
        throw error;
    }

    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new ContentError(`Invalid JSON: ${FRIENDS_CONFIG_FILE}`, [
            reason,
        ]);
    }

    const parsed = friendsSchema.safeParse(data);
    if (!parsed.success) {
        throw new ContentError(
            'Invalid friends configuration',
            formatZodIssues(FRIENDS_CONFIG_FILE, parsed.error),
        );
    }
    return parsed.data;
}

async function buildPosts(
    root: string,
    site: SiteConfig,
    errors: string[],
): Promise<CompiledContent<PostMeta>[]> {
    const files = await listMdxFiles(path.join(root, POSTS_DIR));
    const seen = new Map<string, string>();
    const results: CompiledContent<PostMeta>[] = [];

    for (const absolutePath of files) {
        const relPath = path
            .relative(root, absolutePath)
            .split(path.sep)
            .join('/');
        const raw = await readFile(absolutePath, 'utf8');
        let parsedFrontmatter: { data: Record<string, unknown>; body: string };
        try {
            parsedFrontmatter = readFrontmatter(raw, relPath);
        } catch (error) {
            errors.push(
                error instanceof ContentError
                    ? error.details.join('\n')
                    : String(error),
            );
            continue;
        }

        const validated = postFrontmatterSchema.safeParse(
            parsedFrontmatter.data,
        );
        if (!validated.success) {
            errors.push(...formatZodIssues(relPath, validated.error));
            continue;
        }

        const frontmatter = validated.data;
        const fallbackSlug = path.basename(absolutePath, '.mdx');
        const slug = frontmatter.slug ?? fallbackSlug;

        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            errors.push(
                `${relPath} → slug: "${slug}" is not URL safe. Rename the file or set \`slug\` to lowercase letters, digits and hyphens.`,
            );
            continue;
        }

        const duplicate = seen.get(slug);
        if (duplicate) {
            errors.push(
                `${relPath} → slug: "${slug}" is already used by ${duplicate}.`,
            );
            continue;
        }
        seen.set(slug, relPath);

        let compiled: CompiledMdx;
        try {
            compiled = await compileMdx(parsedFrontmatter.body, relPath);
        } catch (error) {
            errors.push(
                error instanceof ContentError ? error.format() : String(error),
            );
            continue;
        }

        const plainText = compiled.plainText;
        const { wordCount, readingTime } = countReading(plainText);

        const meta: PostMeta = {
            slug,
            title: frontmatter.title,
            description: frontmatter.description,
            date: frontmatter.date,
            updatedAt: frontmatter.updatedAt,
            tags: frontmatter.tags,
            draft: frontmatter.draft,
            featured: frontmatter.featured,
            author: frontmatter.author ?? site.author.name,
            cover: frontmatter.cover,
            coverAlt: frontmatter.coverAlt,
            toc: frontmatter.toc,
            filePath: relPath,
            contentHash: hashBody(parsedFrontmatter.body),
            headings: compiled.headings,
            readingTime,
            wordCount,
            excerpt: excerptOf(plainText),
            seo: {
                title: frontmatter.seo?.title,
                description: frontmatter.seo?.description,
                ogImage: frontmatter.seo?.ogImage,
                canonical: frontmatter.seo?.canonical,
                noIndex: frontmatter.seo?.noIndex ?? false,
                keywords: frontmatter.seo?.keywords,
            },
        };

        results.push({ meta, source: compiled.source, plainText });
    }

    return results.sort((a, b) => b.meta.date.localeCompare(a.meta.date));
}

async function buildPages(
    root: string,
    errors: string[],
): Promise<CompiledContent<PageMeta>[]> {
    const files = await listMdxFiles(path.join(root, PAGES_DIR));
    const seen = new Map<string, string>();
    const results: CompiledContent<PageMeta>[] = [];

    for (const absolutePath of files) {
        const relPath = path
            .relative(root, absolutePath)
            .split(path.sep)
            .join('/');
        const raw = await readFile(absolutePath, 'utf8');
        let parsedFrontmatter: { data: Record<string, unknown>; body: string };
        try {
            parsedFrontmatter = readFrontmatter(raw, relPath);
        } catch (error) {
            errors.push(
                error instanceof ContentError
                    ? error.details.join('\n')
                    : String(error),
            );
            continue;
        }

        const validated = pageFrontmatterSchema.safeParse(
            parsedFrontmatter.data,
        );
        if (!validated.success) {
            errors.push(...formatZodIssues(relPath, validated.error));
            continue;
        }

        const frontmatter = validated.data;
        const slug = frontmatter.slug ?? path.basename(absolutePath, '.mdx');

        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
            errors.push(
                `${relPath} → slug: "${slug}" is not URL safe. Use lowercase letters, digits and hyphens.`,
            );
            continue;
        }
        if (RESERVED_PAGE_SLUGS.has(slug)) {
            errors.push(
                `${relPath} → slug: "${slug}" is a reserved route and cannot be used by a page.`,
            );
            continue;
        }

        const duplicate = seen.get(slug);
        if (duplicate) {
            errors.push(
                `${relPath} → slug: "${slug}" is already used by ${duplicate}.`,
            );
            continue;
        }
        seen.set(slug, relPath);

        let compiled: CompiledMdx;
        try {
            compiled = await compileMdx(parsedFrontmatter.body, relPath);
        } catch (error) {
            errors.push(
                error instanceof ContentError ? error.format() : String(error),
            );
            continue;
        }

        const plainText = compiled.plainText;
        const meta: PageMeta = {
            slug,
            title: frontmatter.title,
            description: frontmatter.description ?? excerptOf(plainText, 160),
            tags: [],
            draft: frontmatter.draft,
            hidden: frontmatter.hidden,
            order: frontmatter.order,
            filePath: relPath,
            contentHash: hashBody(parsedFrontmatter.body),
            headings: compiled.headings,
            updatedAt: frontmatter.updatedAt,
            seo: {
                title: frontmatter.seo?.title,
                description: frontmatter.seo?.description,
                ogImage: frontmatter.seo?.ogImage,
                canonical: frontmatter.seo?.canonical,
                noIndex: frontmatter.seo?.noIndex ?? false,
                keywords: frontmatter.seo?.keywords,
            },
        };

        results.push({ meta, source: compiled.source, plainText });
    }

    return results.sort((a, b) => (a.meta.order ?? 0) - (b.meta.order ?? 0));
}

function buildSearchIndex(
    posts: PostMeta[],
    bodies: Map<string, string>,
): SearchIndex {
    return {
        generatedAt: new Date().toISOString(),
        entries: posts.map((post) => ({
            slug: post.slug,
            title: post.title,
            description: post.description,
            excerpt: post.excerpt,
            date: post.date,
            tags: post.tags,
            headings: post.headings.map((heading) => heading.text),
            text: (bodies.get(post.slug) ?? '').slice(0, SEARCH_TEXT_LIMIT),
        })),
    };
}

/**
 * Read, validate and compile the whole content tree.
 * Throws a single {@link ContentError} listing every problem found.
 */
export async function buildContentTree(root: string): Promise<ContentBuild> {
    const startedAt = Date.now();
    const includeDrafts = isDraftIncluded();
    const errors: string[] = [];
    const warnings: string[] = [];

    const site = await loadSiteConfig(root);
    const portfolio = await loadPortfolioConfig(root, warnings);
    const friends = await loadFriends(root);
    const allPosts = await buildPosts(root, site, errors);
    const allPages = await buildPages(root, errors);

    if (errors.length > 0) {
        throw new ContentError(
            `Content validation failed with ${errors.length} problem${errors.length === 1 ? '' : 's'}:`,
            errors,
        );
    }

    const posts = includeDrafts
        ? allPosts
        : allPosts.filter((post) => !post.meta.draft);
    const pages = includeDrafts
        ? allPages
        : allPages.filter((page) => !page.meta.draft);

    const bodies = new Map<string, string>();
    for (const post of posts) {
        bodies.set(post.meta.slug, post.plainText);
    }

    for (const post of posts) {
        if (post.meta.description.length > 200) {
            warnings.push(
                `${post.meta.filePath} → description is ${post.meta.description.length} characters; search engines usually truncate around 160.`,
            );
        }
        if (post.meta.cover && !post.meta.coverAlt) {
            warnings.push(
                `${post.meta.filePath} → cover without coverAlt (falls back to the title).`,
            );
        }
    }

    const tagNames = new Set(posts.flatMap((post) => post.meta.tags));

    const stats: ContentStats = {
        posts: allPosts.length,
        publishedPosts: posts.filter((post) => !post.meta.draft).length,
        drafts: allPosts.filter((post) => post.meta.draft).length,
        pages: pages.length,
        words: posts.reduce((total, post) => total + post.meta.wordCount, 0),
        tags: tagNames.size,
        includeDrafts,
        durationMs: Date.now() - startedAt,
    };

    return {
        posts,
        pages,
        site,
        portfolio,
        friends,
        searchIndex: buildSearchIndex(
            posts.map((post) => post.meta),
            bodies,
        ),
        stats,
        warnings,
    };
}
