#!/usr/bin/env tsx
/**
 * Content validation report.
 *
 *   pnpm content:check
 *
 * Validates frontmatter, slug uniqueness, internal links and local media
 * references without touching `src/content/generated`. Exits non-zero when a
 * problem would break the build or produce a broken link.
 */
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

import matter from 'gray-matter';

import { buildContentTree, ContentError, toTermSlug } from './lib/content';

const root = process.cwd();

type Problem = { file: string; message: string };

async function exists(relativePath: string): Promise<boolean> {
    try {
        await access(path.join(root, relativePath));
        return true;
    } catch {
        return false;
    }
}

function extractLocalLinks(body: string): { links: string[]; media: string[] } {
    const links = new Set<string>();
    const media = new Set<string>();

    // Markdown links: [label](/path)
    for (const match of body.matchAll(
        /\[[^\]]*\]\((\/[^)\s#?]+)(?:[?#][^)]*)?\)/g,
    )) {
        const target = match[1];
        if (target) links.add(target);
    }

    // JSX href props: href="/path"
    for (const match of body.matchAll(/href=["'](\/[^"'#?]+)["']/g)) {
        const target = match[1];
        if (target) links.add(target);
    }

    // Images from markdown and JSX, plus explicit media paths.
    for (const match of body.matchAll(/!\[[^\]]*\]\((\/[^)\s]+)\)/g)) {
        const target = match[1];
        if (target) media.add(target);
    }
    for (const match of body.matchAll(
        /(?:src|poster)=["'](\/(?:images|files|icons)\/[^"']+)["']/g,
    )) {
        const target = match[1];
        if (target) media.add(target);
    }
    for (const match of body.matchAll(
        /[(=]["'](\/(?:images|files|icons)\/[^"')]+)["')]/g,
    )) {
        const target = match[1];
        if (target) media.add(target);
    }

    return { links: [...links], media: [...media] };
}

async function main() {
    const problems: Problem[] = [];
    const warnings: string[] = [];

    let build;
    try {
        build = await buildContentTree(root);
    } catch (error) {
        if (error instanceof ContentError) {
            console.error(`\n✗ ${error.format()}\n`);
            process.exit(1);
        }
        throw error;
    }

    const slugs = new Set(build.posts.map((post) => post.meta.slug));
    const pageSlugs = new Set(build.pages.map((page) => page.meta.slug));
    const tagSlugs = new Map<string, string>();
    for (const post of build.posts) {
        for (const tag of post.meta.tags) {
            const slug = toTermSlug(tag);
            const existing = tagSlugs.get(slug);
            if (existing && existing !== tag) {
                problems.push({
                    file: post.meta.filePath,
                    message: `tag "${tag}" and "${existing}" both normalise to the URL slug "${slug}"`,
                });
            }
            tagSlugs.set(slug, tag);
        }
    }

    for (const post of [...build.posts, ...build.pages]) {
        const raw = await readFile(path.join(root, post.meta.filePath), 'utf8');
        const body = matter(raw).content;
        const { links, media } = extractLocalLinks(body);

        for (const link of links) {
            const segments = link.split('/').filter(Boolean);
            const [first, second] = segments;
            if (first === 'posts' && second) {
                if (!slugs.has(second)) {
                    problems.push({
                        file: post.meta.filePath,
                        message: `internal link "${link}" points at a post that does not exist`,
                    });
                }
                continue;
            }
            if (first === 'pages' && second) {
                if (!pageSlugs.has(second)) {
                    problems.push({
                        file: post.meta.filePath,
                        message: `internal link "${link}" points at a page that does not exist`,
                    });
                }
                continue;
            }
            // Static asset links, e.g. /images/foo.webp or /files/doc.pdf
            if (
                /\.(png|jpe?g|webp|avif|svg|gif|pdf|mp4|webm|zip)$/i.test(link)
            ) {
                if (!(await exists(`public${link}`))) {
                    problems.push({
                        file: post.meta.filePath,
                        message: `linked asset "${link}" is missing from public/`,
                    });
                }
            }
        }

        for (const asset of media) {
            if (!(await exists(`public${asset}`))) {
                problems.push({
                    file: post.meta.filePath,
                    message: `referenced media "${asset}" is missing from public/`,
                });
            }
        }

        const cover = 'cover' in post.meta ? post.meta.cover : undefined;
        if (cover && !(await exists(`public${cover}`))) {
            problems.push({
                file: post.meta.filePath,
                message: `cover image "${cover}" is missing from public/`,
            });
        }
    }

    const { stats } = build;
    console.log('');
    console.log('Content report');
    console.log('──────────────');
    console.log(
        `  posts          ${stats.publishedPosts} published, ${stats.drafts} draft`,
    );
    console.log(`  pages          ${stats.pages}`);
    console.log(`  words          ${stats.words.toLocaleString('en-US')}`);
    console.log(`  tags           ${stats.tags}`);
    console.log(
        `  drafts included ${stats.includeDrafts ? 'yes (INCLUDE_DRAFTS / development)' : 'no'}`,
    );

    if (build.posts.length > 0) {
        console.log('');
        console.log(
            '  slug                             date        time  tags',
        );
        for (const post of build.posts) {
            const flags = [
                post.meta.draft ? 'draft' : '',
                post.meta.featured ? 'featured' : '',
            ]
                .filter(Boolean)
                .join(',');
            console.log(
                `  ${post.meta.slug.padEnd(32)} ${post.meta.date}  ${String(post.meta.readingTime).padStart(2)}m  ` +
                    `${post.meta.tags.join(', ') || '—'}${flags ? `  [${flags}]` : ''}`,
            );
        }
    }

    for (const warning of [...build.warnings, ...warnings]) {
        console.log(`\n  ! ${warning}`);
    }

    if (problems.length > 0) {
        console.log('');
        for (const problem of problems) {
            console.error(`  ✗ ${problem.file}: ${problem.message}`);
        }
        console.error(
            `\n${problems.length} problem${problems.length === 1 ? '' : 's'} found.\n`,
        );
        process.exit(1);
    }

    console.log('\n✓ Content is valid.\n');
}

await main();
