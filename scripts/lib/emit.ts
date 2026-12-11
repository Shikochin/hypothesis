import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { GENERATED_DIR } from './content';
import type { CompiledContent, ContentBuild } from './content';
import type { PageMeta, PostMeta } from '@/content/types';

export const HEADER = `// AUTO-GENERATED FILE — do not edit by hand.
// Source of truth: content/**
// Regenerate with \`pnpm content:build\`.
`;

function jsonLiteral(value: unknown): string {
    return JSON.stringify(value, null, 2);
}

function mdxModuleFile(compiled: CompiledContent<unknown>): string {
    return compiled.source;
}

function indexFile<TMeta extends { slug: string }>(options: {
    metas: TMeta[];
    dir: 'posts' | 'pages';
    loadersName: string;
    dataName: string;
    typeName: string;
}): string {
    const { metas, dir, loadersName, dataName, typeName } = options;
    const loaderLines = metas
        .map(
            (meta) =>
                `  ${JSON.stringify(meta.slug)}: () => import("./${dir}/${meta.slug}"),`,
        )
        .join('\n');

    return `${HEADER}
import type { MdxModule, ${typeName} } from "@/content/types";

export const ${dataName}: ${typeName}[] = ${jsonLiteral(metas)};

export const ${loadersName}: Record<string, () => Promise<MdxModule>> = {
${loaderLines}
};

export const ${dataName}BySlug: Record<string, ${typeName}> = Object.fromEntries(
  ${dataName}.map((item) => [item.slug, item]),
);
`;
}

function siteFile(site: ContentBuild['site']): string {
    return `${HEADER}
import type { SiteConfig } from "@/content/types";

export const siteConfig: SiteConfig = ${jsonLiteral(site)};
`;
}

function portfolioFile(portfolio: ContentBuild['portfolio']): string {
    return `${HEADER}
import type { PortfolioConfig } from "@/content/types";

export const portfolioConfig: PortfolioConfig = ${jsonLiteral(portfolio)};
`;
}

function friendsFile(friends: ContentBuild['friends']): string {
    return `${HEADER}
import type { Friend } from "@/content/types";

export const friends: Friend[] = ${jsonLiteral(friends)};
`;
}

export type EmitResult = {
    files: string[];
};

/**
 * Write every generated artifact. The directory is recreated from scratch on
 * each run so removed articles cannot leave stale modules behind.
 */
export async function emitContent(
    root: string,
    build: ContentBuild,
): Promise<EmitResult> {
    const outDir = path.join(root, GENERATED_DIR);
    const files: string[] = [];

    await rm(outDir, { recursive: true, force: true });
    await mkdir(path.join(outDir, 'posts'), { recursive: true });
    await mkdir(path.join(outDir, 'pages'), { recursive: true });

    const write = async (relativePath: string, contents: string) => {
        const target = path.join(outDir, relativePath);
        await writeFile(target, contents, 'utf8');
        files.push(path.join(GENERATED_DIR, relativePath));
    };

    for (const post of build.posts) {
        await write(
            path.join('posts', `${post.meta.slug}.ts`),
            mdxModuleFile(post),
        );
    }
    for (const page of build.pages) {
        await write(
            path.join('pages', `${page.meta.slug}.ts`),
            mdxModuleFile(page),
        );
    }

    await write(
        'posts.ts',
        indexFile<PostMeta>({
            metas: build.posts.map((post) => post.meta),
            dir: 'posts',
            loadersName: 'postLoaders',
            dataName: 'posts',
            typeName: 'PostMeta',
        }),
    );

    await write(
        'pages.ts',
        indexFile<PageMeta>({
            metas: build.pages.map((page) => page.meta),
            dir: 'pages',
            loadersName: 'pageLoaders',
            dataName: 'pages',
            typeName: 'PageMeta',
        }),
    );

    await write('site.ts', siteFile(build.site));
    await write('portfolio.ts', portfolioFile(build.portfolio));
    await write('friends.ts', friendsFile(build.friends));
    await write('search-index.json', `${jsonLiteral(build.searchIndex)}\n`);

    // A machine readable summary used by docs, CI and the content check script.
    await write(
        'manifest.json',
        `${jsonLiteral({
            generatedAt: new Date().toISOString(),
            stats: build.stats,
            posts: build.posts.map((post) => ({
                slug: post.meta.slug,
                title: post.meta.title,
                date: post.meta.date,
                draft: post.meta.draft,
                contentHash: post.meta.contentHash,
                source: post.meta.filePath,
            })),
            pages: build.pages.map((page) => ({
                slug: page.meta.slug,
                title: page.meta.title,
                draft: page.meta.draft,
                contentHash: page.meta.contentHash,
                source: page.meta.filePath,
            })),
            warnings: build.warnings,
        })}\n`,
    );

    return { files };
}
