import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    buildContentTree,
    ContentError,
    countReading,
    excerptOf,
    hashBody,
    toPlainText,
    toTermSlug,
} from '../../scripts/lib/content';

let root: string;

const SITE_YAML = `title: "Test Blog"
description: "A description for the test blog."
url: "https://example.com"
author:
  name: "Tester"
`;

const POST_TEMPLATE = (options: {
    title: string;
    description?: string;
    date?: string;
    extra?: string;
    body?: string;
    preamble?: string;
}) =>
    `---
title: "${options.title}"
description: "${options.description ?? 'An article used by the content tests.'}"
date: "${options.date ?? '2026-01-05'}"
${options.extra ? `${options.extra.trimEnd()}\n` : ''}---

${options.preamble ? `${options.preamble}\n\n` : ''}${options.body ?? 'Hello world.\n\n## A heading\n\nSome body text.'}
`;

async function writePost(name: string, contents: string) {
    await writeFile(
        path.join(root, 'content', 'posts', name),
        contents,
        'utf8',
    );
}

async function writePage(name: string, contents: string) {
    await writeFile(
        path.join(root, 'content', 'pages', name),
        contents,
        'utf8',
    );
}

async function writeFriends(value: unknown) {
    await writeFile(
        path.join(root, 'content', 'config', 'friends.json'),
        JSON.stringify(value),
        'utf8',
    );
}

beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'hypothesis-content-'));
    await mkdir(path.join(root, 'content', 'posts'), { recursive: true });
    await mkdir(path.join(root, 'content', 'pages'), { recursive: true });
    await mkdir(path.join(root, 'content', 'config'), { recursive: true });
    await writeFile(
        path.join(root, 'content', 'config', 'site.yaml'),
        SITE_YAML,
        'utf8',
    );
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('INCLUDE_DRAFTS', '');
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
    vi.unstubAllEnvs();
});

describe('frontmatter validation', () => {
    it('derives the slug from the file name and collects headings', async () => {
        await writePost(
            'hello-world.mdx',
            POST_TEMPLATE({ title: 'Hello World' }),
        );

        const build = await buildContentTree(root);
        expect(build.posts).toHaveLength(1);

        const post = build.posts[0]!.meta;
        expect(post.slug).toBe('hello-world');
        expect(post.title).toBe('Hello World');
        expect(post.author).toBe('Tester');
        expect(post.tags).toEqual([]);
        expect(post.draft).toBe(false);
        expect(post.contentHash).toMatch(/^[0-9a-f]{16}$/);
        expect(post.headings).toEqual([
            { id: 'a-heading', text: 'A heading', depth: 2 },
        ]);
        expect(post.readingTime).toBeGreaterThanOrEqual(1);
    });

    it('uses an explicit slug and lets the slug win over the file name', async () => {
        await writePost(
            'file-name.mdx',
            POST_TEMPLATE({ title: 'Custom', extra: 'slug: "custom-slug"' }),
        );
        const build = await buildContentTree(root);
        expect(build.posts[0]!.meta.slug).toBe('custom-slug');
    });

    it('rejects unknown frontmatter keys instead of ignoring typos', async () => {
        await writePost(
            'typo.mdx',
            POST_TEMPLATE({ title: 'Typo', extra: 'tag: [oops]\n' }),
        );
        await expect(buildContentTree(root)).rejects.toThrow(
            /Unrecognized key|tag/,
        );
    });

    it('rejects the removed categories field, leaving tags as the only taxonomy', async () => {
        await writePost(
            'categorized.mdx',
            POST_TEMPLATE({
                title: 'Categorized',
                extra: 'categories: [Engineering]\n',
            }),
        );
        await expect(buildContentTree(root)).rejects.toThrow(/categories/);
    });

    it('reports the missing required field with its file path', async () => {
        await writePost(
            'broken.mdx',
            `---\ntitle: "No description"\ndate: "2026-01-01"\n---\n\nBody.\n`,
        );

        await expect(buildContentTree(root)).rejects.toMatchObject({
            name: 'ContentError',
        });

        try {
            await buildContentTree(root);
        } catch (error) {
            const details = (error as ContentError).details.join('\n');
            expect(details).toContain('content/posts/broken.mdx');
            expect(details).toContain('description');
        }
    });

    it('rejects invalid dates', async () => {
        await writePost(
            'bad-date.mdx',
            POST_TEMPLATE({ title: 'Bad date', date: '2026-02-31' }),
        );
        await expect(buildContentTree(root)).rejects.toThrow(
            /not a real calendar date/,
        );
    });

    it('rejects slugs that are not URL safe', async () => {
        await writePost(
            'unsafe.mdx',
            POST_TEMPLATE({ title: 'Unsafe', extra: 'slug: "Not Safe"\n' }),
        );
        await expect(buildContentTree(root)).rejects.toThrow(
            /not URL safe|lowercase letters/,
        );
    });
});

describe('slug uniqueness', () => {
    it('fails when two files declare the same slug', async () => {
        await writePost(
            'first.mdx',
            POST_TEMPLATE({ title: 'First', extra: 'slug: "shared"\n' }),
        );
        await writePost(
            'second.mdx',
            POST_TEMPLATE({ title: 'Second', extra: 'slug: "shared"\n' }),
        );

        let message = '';
        try {
            await buildContentTree(root);
        } catch (error) {
            message = (error as ContentError).format();
        }

        expect(message).toContain('already used by');
        expect(message).toContain('content/posts/first.mdx');
        expect(message).toContain('content/posts/second.mdx');
    });

    it('rejects reserved page slugs', async () => {
        await writePage('archive.mdx', `---\ntitle: "Archive"\n---\n\nBody.\n`);
        await expect(buildContentTree(root)).rejects.toThrow(/reserved route/);
    });
});

describe('draft handling', () => {
    beforeEach(async () => {
        await writePost('published.mdx', POST_TEMPLATE({ title: 'Published' }));
        await writePost(
            'hidden.mdx',
            POST_TEMPLATE({
                title: 'Hidden',
                date: '2026-02-01',
                extra: 'draft: true\n',
            }),
        );
    });

    it('excludes drafts from production builds', async () => {
        const build = await buildContentTree(root);
        expect(build.posts.map((post) => post.meta.slug)).toEqual([
            'published',
        ]);
        expect(build.stats.drafts).toBe(1);
        expect(build.stats.includeDrafts).toBe(false);
    });

    it('includes drafts when INCLUDE_DRAFTS=true', async () => {
        vi.stubEnv('INCLUDE_DRAFTS', 'true');
        const build = await buildContentTree(root);
        expect(build.posts.map((post) => post.meta.slug).sort()).toEqual([
            'hidden',
            'published',
        ]);
        expect(build.stats.includeDrafts).toBe(true);
    });

    it('keeps drafts out of the search index', async () => {
        const build = await buildContentTree(root);
        expect(build.searchIndex.entries.map((entry) => entry.slug)).toEqual([
            'published',
        ]);
    });
});

describe('friend links', () => {
    it('loads entries from content/config/friends.json', async () => {
        const friends = [
            {
                name: 'Example',
                description: 'A blog about building things.',
                url: 'https://example.com',
                avatar: 'https://example.com/avatar.png',
            },
            { name: 'Minimal', description: '', url: 'http://example.org' },
        ];
        await writeFriends(friends);

        const build = await buildContentTree(root);
        expect(build.friends).toEqual(friends);
    });

    it('treats a missing friends file as an empty list', async () => {
        const build = await buildContentTree(root);
        expect(build.friends).toEqual([]);
    });

    it('rejects links that are not http(s)', async () => {
        await writeFriends([
            { name: 'Bad', description: '', url: 'ftp://example.com' },
        ]);
        await expect(buildContentTree(root)).rejects.toThrow(/http/);
    });

    it('rejects duplicate urls', async () => {
        await writeFriends([
            { name: 'One', description: '', url: 'https://example.com' },
            { name: 'Two', description: '', url: 'https://example.com' },
        ]);
        await expect(buildContentTree(root)).rejects.toThrow(/duplicate/);
    });

    it('reports invalid JSON with the file name', async () => {
        await writeFile(
            path.join(root, 'content', 'config', 'friends.json'),
            '{',
            'utf8',
        );
        await expect(buildContentTree(root)).rejects.toThrow(
            /Invalid JSON: content\/config\/friends.json/,
        );
    });
});

describe('search index', () => {
    it('contains plain text, tags and headings for each published post', async () => {
        await writePost(
            'searchable.mdx',
            POST_TEMPLATE({
                title: 'Searchable Post',
                extra: 'tags:\n  - Testing\n',
                body: 'Intro paragraph about annotations.\n\n## Deep section\n\nMore text with 批注 in it.',
            }),
        );

        const build = await buildContentTree(root);
        const entry = build.searchIndex.entries[0]!;

        expect(entry.title).toBe('Searchable Post');
        expect(entry.tags).toEqual(['Testing']);
        expect(entry.headings).toEqual(['Deep section']);
        expect(entry.text).toContain('annotations');
        expect(entry.text).toContain('批注');
        expect(entry.text.length).toBeLessThanOrEqual(4000);
    });

    it('sorts posts newest first', async () => {
        await writePost(
            'older.mdx',
            POST_TEMPLATE({ title: 'Older', date: '2025-01-01' }),
        );
        await writePost(
            'newer.mdx',
            POST_TEMPLATE({ title: 'Newer', date: '2026-01-01' }),
        );

        const build = await buildContentTree(root);
        expect(build.posts.map((post) => post.meta.slug)).toEqual([
            'newer',
            'older',
        ]);
    });
});

describe('plain text utilities', () => {
    it('strips imports, JSX, code fences and markdown syntax', () => {
        const input = [
            'import { Thing } from "@/components/thing";',
            '',
            '# Title',
            '',
            'A paragraph with **bold** text and `inline code`.',
            '',
            '```ts',
            'const x = 1;',
            '```',
            '',
            '<Callout type="tip">组件里的文字</Callout>',
            '',
            '![alt](/images/x.webp)',
            '',
            '[link](/posts/foo)',
        ].join('\n');

        const text = toPlainText(input);
        expect(text).not.toContain('import');
        expect(text).not.toContain('const x');
        expect(text).not.toContain('<Callout');
        expect(text).not.toContain('**');
        expect(text).toContain('A paragraph with bold text');
        expect(text).toContain('link');
    });

    it('counts CJK characters and latin words for reading time', () => {
        const { wordCount, readingTime } = countReading(
            '中文十个字符的情况 hello world',
        );
        expect(wordCount).toBeGreaterThanOrEqual(10);
        expect(readingTime).toBe(1);
    });

    it('truncates excerpts on a boundary', () => {
        const text = 'a'.repeat(200);
        const excerpt = excerptOf(text, 80);
        expect(excerpt.length).toBeLessThanOrEqual(81);
        expect(excerpt.endsWith('…')).toBe(true);
    });

    it('produces stable content hashes that change with the body', () => {
        expect(hashBody('same')).toBe(hashBody('same'));
        expect(hashBody('same')).not.toBe(hashBody('different'));
    });

    it('normalises term slugs without destroying CJK', () => {
        expect(toTermSlug('Working Flow')).toBe('working-flow');
        expect(toTermSlug('工作流')).toBe('工作流');
        expect(toTermSlug('  C++ / Rust  ')).toBe('c++-rust');
    });
});

describe('compiled MDX modules', () => {
    it('emits a self-contained module with a ts-nocheck banner', async () => {
        await writePost('compiled.mdx', POST_TEMPLATE({ title: 'Compiled' }));
        const build = await buildContentTree(root);
        const source = build.posts[0]!.source;

        expect(source).toContain('@ts-nocheck');
        expect(source).toContain('export default');
        expect(source).not.toMatch(/\brequire\(/);
    });

    it('frames code blocks with decorative traffic lights', async () => {
        await writePost(
            'code-block.mdx',
            POST_TEMPLATE({
                title: 'Code block',
                body: '```ts\nconst x = 1;\n```',
            }),
        );

        const build = await buildContentTree(root);
        const source = build.posts[0]!.source;

        expect(source).toContain('code-block__dots');
        expect(source).toContain('code-block__dot--red');
        expect(source).toContain('code-block__dot--yellow');
        expect(source).toContain('code-block__dot--green');
        expect(source).toContain('"aria-hidden": "true"');
    });

    it('turns a standalone markdown image into a figure with a caption', async () => {
        await writePost(
            'image.mdx',
            POST_TEMPLATE({
                title: 'Image',
                body: '![替代文本](/images/banner.png "图片说明")',
            }),
        );

        const build = await buildContentTree(root);
        const source = build.posts[0]!.source;

        expect(source).toContain('article-figure');
        expect(source).toContain('figcaption');
        expect(source).toContain('图片说明');
        expect(source).toContain('data-annotation-ignore');
        // Nothing block-level is left inside a paragraph.
        expect(source).not.toContain('_jsx("figure"');
        expect(source).not.toMatch(/tagName: "p"[\s\S]{0,120}figure/);
    });

    it('keeps an image that sits inside a text paragraph inline', async () => {
        await writePost(
            'inline-image.mdx',
            POST_TEMPLATE({
                title: 'Inline image',
                body: '前面的文字 ![图标](/images/avatar.svg) 后面的文字。',
            }),
        );

        const build = await buildContentTree(root);
        const source = build.posts[0]!.source;
        expect(source).toContain('/images/avatar.svg');
        expect(source).not.toContain('figcaption');
    });

    it('keeps custom component imports from the article', async () => {
        await writePost(
            'with-import.mdx',
            POST_TEMPLATE({
                title: 'With import',
                preamble:
                    'import { RatingChart } from "@/components/article/rating-chart";',
                body: '<RatingChart data={[{ label: "a", value: 1 }]} />',
            }),
        );

        const build = await buildContentTree(root);
        expect(build.posts[0]!.source).toContain(
            '@/components/article/rating-chart',
        );
    });
});
