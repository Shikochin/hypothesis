#!/usr/bin/env tsx
/**
 * Scaffold a new article.
 *
 *   pnpm new "My post"               # content/posts/20261210.mdx
 *   pnpm new "文章标题"               # content/posts/20261210.mdx
 *   pnpm new "My post" --slug custom # explicit file name
 *   pnpm new "My post" --publish     # draft: false from the start
 *
 * File names default to today's date (`YYYYMMDD`); a second post on the same
 * day gains a `-2` suffix. The file gets a placeholder description and
 * `draft: true`, so an unfinished post never reaches the production build.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
    DEFAULT_DESCRIPTION,
    DEFAULT_TITLE,
    dateSlug,
    isValidSlug,
    renderPost,
    todayStamp,
    uniqueSlug,
} from './lib/new-post';

const POSTS_DIR = path.join('content', 'posts');

const USAGE = `Usage: pnpm new [title] [options]

Create a new article in content/posts with today's date. The file name defaults
to the date in YYYYMMDD form; pass --slug to choose a different name.

Options:
  --slug <slug>   File name (lowercase letters, digits and hyphens)
  --publish       Create it with draft: false (default: draft: true)
  -h, --help      Show this help

Examples:
  pnpm new "My post"
  pnpm new "文章标题" --slug my-post
`;

function parseCli(argv: string[]) {
    try {
        return parseArgs({
            args: argv,
            allowPositionals: true,
            options: {
                slug: { type: 'string' },
                publish: { type: 'boolean', default: false },
                help: { type: 'boolean', short: 'h', default: false },
            },
        });
    } catch (error) {
        console.error(
            `\n${error instanceof Error ? error.message : String(error)}\n`,
        );
        console.error(USAGE);
        process.exit(1);
    }
}

async function main(): Promise<void> {
    const { values, positionals } = parseCli(process.argv.slice(2));
    if (values.help) {
        console.log(USAGE);
        return;
    }

    const title = positionals.join(' ').trim() || DEFAULT_TITLE;
    const date = todayStamp();
    const explicitSlug = values.slug?.trim();

    if (explicitSlug && !isValidSlug(explicitSlug)) {
        console.error(
            `\n✗ invalid slug "${explicitSlug}": use lowercase letters, digits and single hyphens (max 80).\n`,
        );
        process.exit(1);
    }

    await mkdir(POSTS_DIR, { recursive: true });

    const base = explicitSlug || dateSlug(date);
    const slug = explicitSlug || (await uniqueSlug(POSTS_DIR, base));
    const file = path.join(POSTS_DIR, `${slug}.mdx`);
    const draft = values.publish !== true;

    try {
        await writeFile(
            file,
            renderPost({
                title,
                description: DEFAULT_DESCRIPTION,
                date,
                draft,
            }),
            { encoding: 'utf8', flag: 'wx' },
        );
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
            console.error(`\n✗ ${file} already exists.\n`);
            process.exit(1);
        }
        throw error;
    }

    console.log(`\n✓ ${file}`);
    console.log(`  date  ${date}`);
    console.log(`  draft ${draft}`);
    console.log(
        '\nNext: edit the frontmatter and body, then run pnpm content:check.\n',
    );
}

await main();
