#!/usr/bin/env tsx
/**
 * Build-time content pipeline.
 *
 *   pnpm content:build          compile content/** and write src/content/generated
 *   pnpm content:watch          same, then watch for changes (used by `pnpm dev`)
 *
 * Exits with code 1 when any MDX file is invalid, so a broken article fails the
 * build instead of shipping an empty page.
 */
import path from 'node:path';
import { existsSync, watch } from 'node:fs';
import { performance } from 'node:perf_hooks';

import { buildContentTree, ContentError } from './lib/content';
import { emitContent } from './lib/emit';

const root = process.cwd();
const watchMode = process.argv.includes('--watch');
const quiet = process.argv.includes('--quiet');

// Local secrets follow the Cloudflare convention (`.dev.vars`); CI passes real
// environment variables instead.
const devVars = path.join(root, '.dev.vars');
if (existsSync(devVars)) process.loadEnvFile(devVars);

function log(message: string) {
    if (!quiet) process.stdout.write(`${message}\n`);
}

function report(
    build: Awaited<ReturnType<typeof buildContentTree>>,
    files: string[],
    elapsed: number,
) {
    const { stats } = build;
    const draftsNote =
        stats.drafts > 0
            ? `, ${stats.drafts} draft${stats.drafts === 1 ? '' : 's'} hidden`
            : '';
    log(
        `[content] ${stats.publishedPosts} post${stats.publishedPosts === 1 ? '' : 's'}${draftsNote} · ` +
            `${stats.pages} page${stats.pages === 1 ? '' : 's'} · ` +
            `${stats.words.toLocaleString('en-US')} words · ${files.length} files · ${elapsed.toFixed(0)}ms`,
    );
    if (stats.includeDrafts) {
        log(
            '[content] drafts are included in this build (INCLUDE_DRAFTS / development mode)',
        );
    }
    for (const warning of build.warnings) {
        log(`[content] warning: ${warning}`);
    }
}

async function run(): Promise<boolean> {
    const startedAt = performance.now();
    try {
        const build = await buildContentTree(root);
        const { files } = await emitContent(root, build);
        report(build, files, performance.now() - startedAt);
        return true;
    } catch (error) {
        if (error instanceof ContentError) {
            process.stderr.write(`\n[content] ${error.format()}\n\n`);
        } else {
            process.stderr.write(
                `\n[content] unexpected failure\n${String(error)}\n\n`,
            );
        }
        return false;
    }
}

if (!watchMode) {
    const ok = await run();
    process.exit(ok ? 0 : 1);
}

let timer: NodeJS.Timeout | undefined;
let running = false;
let queued = false;

async function rebuild(reason: string) {
    if (running) {
        queued = true;
        return;
    }
    running = true;
    log(`[content] change detected (${reason})`);
    await run();
    running = false;
    if (queued) {
        queued = false;
        void rebuild('queued change');
    }
}

void run();

const watcher = watch(
    path.join(root, 'content'),
    { recursive: true },
    (_event, filename) => {
        if (!filename) return;
        if (!/\.(mdx|ya?ml|json)$/.test(filename)) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => void rebuild(filename), 120);
    },
);

log('[content] watching content/ for changes');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
        watcher.close();
        process.exit(0);
    });
}
