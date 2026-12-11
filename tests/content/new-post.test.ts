import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import matter from 'gray-matter';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { postFrontmatterSchema } from '@/content/schema';

import {
    DEFAULT_DESCRIPTION,
    DEFAULT_TITLE,
    dateSlug,
    renderPost,
    todayStamp,
    uniqueSlug,
} from '../../scripts/lib/new-post';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'hypothesis-new-post-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
});

describe('pnpm new scaffold', () => {
    it('formats the local date as YYYY-MM-DD', () => {
        expect(todayStamp(new Date(2026, 11, 10, 23, 30))).toBe('2026-12-10');
        expect(todayStamp(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
    });

    it('turns the frontmatter date into a compact file name', () => {
        expect(dateSlug('2026-12-10')).toBe('20261210');
        expect(dateSlug('2026-01-05')).toBe('20260105');
    });

    it('renders frontmatter that passes the real post schema', () => {
        const source = renderPost({
            title: DEFAULT_TITLE,
            description: DEFAULT_DESCRIPTION,
            date: '2026-12-10',
            draft: true,
        });
        const parsed = matter(source);

        const result = postFrontmatterSchema.safeParse(parsed.data);
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.title).toBe(DEFAULT_TITLE);
            expect(result.data.date).toBe('2026-12-10');
            expect(result.data.tags).toEqual([]);
            expect(result.data.draft).toBe(true);
        }
        expect(parsed.content.trim()).toBe('在这里开始写正文。');
    });

    it('suffixes a date slug that is already taken', async () => {
        await writeFile(path.join(root, '20261210.mdx'), 'taken', 'utf8');
        expect(await uniqueSlug(root, '20261210')).toBe('20261210-2');

        await writeFile(path.join(root, '20261210-2.mdx'), 'taken', 'utf8');
        expect(await uniqueSlug(root, '20261210')).toBe('20261210-3');
    });
});
