import { describe, expect, it } from 'vitest';

import type { SearchIndexEntry } from '@/content/types';
import {
    highlightSegments,
    prepareEntries,
    search,
    tokenize,
} from '@/features/search/lib/tokenize';

function entry(
    overrides: Partial<SearchIndexEntry> & { slug: string },
): SearchIndexEntry {
    return {
        title: 'Untitled',
        description: '',
        excerpt: '',
        date: '2026-01-01',
        tags: [],
        headings: [],
        text: '',
        ...overrides,
    };
}

const entries: SearchIndexEntry[] = [
    entry({
        slug: 'annotations',
        title: '文本批注系统设计',
        description: '用选择器描述一段文字',
        tags: ['批注'],
        headings: ['匹配策略'],
        text: '文章会改，偏移量会漂移。TextQuoteSelector 用上下文定位。',
    }),
    entry({
        slug: 'git',
        title: '用 Git 写博客',
        description: '内容存放在仓库里',
        tags: ['Git', '工作流'],
        text: 'git push 触发构建。',
        date: '2026-02-01',
    }),
    entry({
        slug: 'glass',
        title: 'Liquid Glass 不是模糊背景',
        description: '半透明材质的可读性',
        tags: ['设计'],
        text: '对比度是底线。',
    }),
];

describe('tokenize', () => {
    it('splits latin text into lowercase words', () => {
        expect(tokenize('Git Push')).toEqual(
            expect.arrayContaining(['git', 'push']),
        );
    });

    it('expands CJK runs into characters and bigrams', () => {
        const tokens = tokenize('批注系统');
        expect(tokens).toEqual(
            expect.arrayContaining(['批', '注', '批注', '注系', '系统']),
        );
    });

    it('returns no tokens for whitespace or punctuation only', () => {
        expect(tokenize('   ')).toEqual([]);
        expect(tokenize('!!!')).toEqual([]);
    });
});

describe('search', () => {
    const prepared = prepareEntries(entries);

    it('returns nothing for an empty query', () => {
        expect(search(prepared, '')).toEqual([]);
        expect(search(prepared, '   ')).toEqual([]);
    });

    it('finds CJK articles through bigrams', () => {
        const results = search(prepared, '批注');
        expect(results[0]?.entry.slug).toBe('annotations');
    });

    it('ranks title matches above body-only matches', () => {
        const results = search(prepared, 'git');
        expect(results[0]?.entry.slug).toBe('git');
    });

    it('matches latin terms inside the body', () => {
        const results = search(prepared, 'TextQuoteSelector');
        expect(results.map((result) => result.entry.slug)).toContain(
            'annotations',
        );
    });

    it('matches latin words by prefix, including a single letter', () => {
        const prefixed = prepareEntries([
            entry({
                slug: 'hello',
                title: 'Hello world',
                description: 'A short greeting',
                text: 'Say hello to the reader.',
            }),
        ]);

        expect(
            search(prefixed, 'h').map((result) => result.entry.slug),
        ).toEqual(['hello']);
        expect(
            search(prefixed, 'hel').map((result) => result.entry.slug),
        ).toEqual(['hello']);
        expect(
            search(prefixed, 'hello').map((result) => result.entry.slug),
        ).toEqual(['hello']);
    });

    it('matches tags and headings', () => {
        expect(
            search(prepared, '设计').map((result) => result.entry.slug),
        ).toContain('glass');
        expect(
            search(prepared, '匹配策略').map((result) => result.entry.slug),
        ).toContain('annotations');
    });

    it('prefers results that cover the whole query', () => {
        const results = search(prepared, '批注 文本');
        expect(results[0]?.entry.slug).toBe('annotations');
    });

    it('returns an empty list when nothing matches', () => {
        expect(search(prepared, '不存在的关键词组合')).toEqual([]);
    });

    it('respects the result limit', () => {
        expect(search(prepared, '的', 1).length).toBeLessThanOrEqual(1);
    });

    it('produces a snippet containing the hit', () => {
        const [first] = search(prepared, '偏移量');
        expect(first?.snippet.length).toBeGreaterThan(0);
    });
});

describe('highlightSegments', () => {
    it('splits text around matches', () => {
        const segments = highlightSegments('批注系统很好用', '批注');
        expect(
            segments.some((segment) => segment.hit && segment.text === '批注'),
        ).toBe(true);
        expect(segments.map((segment) => segment.text).join('')).toBe(
            '批注系统很好用',
        );
    });

    it('merges overlapping matches', () => {
        const segments = highlightSegments('abcd', 'ab bc');
        const hits = segments
            .filter((segment) => segment.hit)
            .map((segment) => segment.text);
        expect(hits).toEqual(['abc']);
    });

    it('highlights a single-letter prefix', () => {
        expect(highlightSegments('hello', 'h')).toEqual([
            { text: 'h', hit: true },
            { text: 'ello', hit: false },
        ]);
    });

    it('returns a single plain segment when the query is empty', () => {
        expect(highlightSegments('some text', '')).toEqual([
            { text: 'some text', hit: false },
        ]);
    });
});
