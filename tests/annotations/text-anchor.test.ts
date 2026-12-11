import { describe, expect, it } from 'vitest';

import {
    FUZZY_SIMILARITY_THRESHOLD,
    MAX_SELECTED_TEXT,
    canAnnotateSelection,
    contextScore,
    createTextQuoteSelector,
    findAllOccurrences,
    resolveAnchor,
    similarity,
} from '@/features/annotations/lib/text-anchor';
import type { AnnotationSelector } from '@/features/annotations/types';

const ARTICLE = [
    '写作工具应该消失在写作过程里。',
    '大多数博客系统都做不到这一点：想改一个错别字，就得回到编辑器。',
    '批注挂在某一段文字上面，而不是挂在整篇文章下面。',
].join('\n\n');

function occurrencesOf(text: string, needle: string): number[] {
    return findAllOccurrences(text, needle);
}

describe('createTextQuoteSelector', () => {
    it('stores the exact quote plus 40 characters of context on each side', () => {
        const text = `${'a'.repeat(60)}TARGET${'b'.repeat(60)}`;
        const selector = createTextQuoteSelector(text, 60, 66);

        expect(selector.exact).toBe('TARGET');
        expect(selector.start).toBe(60);
        expect(selector.end).toBe(66);
        expect(selector.prefix).toBe('a'.repeat(40));
        expect(selector.suffix).toBe('b'.repeat(40));
    });

    it('uses empty context at the document boundaries', () => {
        const text = '开头就选中的文字结尾';
        const atStart = createTextQuoteSelector(text, 0, 3);
        expect(atStart.prefix).toBe('');
        expect(atStart.exact).toBe('开头就');

        const atEnd = createTextQuoteSelector(
            text,
            text.length - 2,
            text.length,
        );
        expect(atEnd.suffix).toBe('');
        expect(atEnd.exact).toBe('结尾');
    });

    it('caps the stored quote at the shared maximum length', () => {
        const text = '字'.repeat(900);
        const selector = createTextQuoteSelector(text, 10, 800);

        expect(selector.exact.length).toBe(MAX_SELECTED_TEXT);
        expect((selector.end ?? 0) - (selector.start ?? 0)).toBe(
            MAX_SELECTED_TEXT,
        );
    });

    it('normalises reversed and out-of-range offsets', () => {
        const text = '0123456789';
        const reversed = createTextQuoteSelector(text, 8, 2);
        expect(reversed.exact).toBe('234567');
        expect(reversed.start).toBe(2);

        const clamped = createTextQuoteSelector(text, -20, 999);
        expect(clamped.start).toBe(0);
        expect(clamped.end).toBe(10);
        expect(clamped.exact).toBe(text);
    });
});

describe('canAnnotateSelection', () => {
    it('rejects empty and whitespace-only selections', () => {
        expect(canAnnotateSelection('')).toEqual({
            ok: false,
            reason: 'empty',
        });
        expect(canAnnotateSelection('   \n ')).toEqual({
            ok: false,
            reason: 'empty',
        });
    });

    it('rejects a single character', () => {
        expect(canAnnotateSelection('字')).toEqual({
            ok: false,
            reason: 'too_short',
        });
    });

    it('accepts two characters and the exact maximum', () => {
        expect(canAnnotateSelection('批注').ok).toBe(true);
        expect(canAnnotateSelection('字'.repeat(MAX_SELECTED_TEXT)).ok).toBe(
            true,
        );
    });

    it('rejects selections longer than the maximum', () => {
        expect(
            canAnnotateSelection('字'.repeat(MAX_SELECTED_TEXT + 1)),
        ).toEqual({
            ok: false,
            reason: 'too_long',
        });
    });
});

describe('findAllOccurrences', () => {
    it('finds every occurrence including overlapping ones', () => {
        expect(findAllOccurrences('aaaa', 'aa')).toEqual([0, 1, 2]);
        expect(findAllOccurrences('我们很喜欢我们', '我们')).toEqual([0, 5]);
        expect(findAllOccurrences('不存在', 'xyz')).toEqual([]);
    });
});

describe('similarity', () => {
    it('is 1 for identical strings and empty strings', () => {
        expect(similarity('写作工具', '写作工具')).toBe(1);
        expect(similarity('', '')).toBe(1);
    });

    it('is 0 when nothing is shared', () => {
        expect(similarity('abc', 'xyz')).toBe(0);
    });

    it('reports a partial match between 0 and 1', () => {
        const score = similarity('写作工具应该消失', '写作工具应该消隐');
        expect(score).toBeGreaterThan(0.8);
        expect(score).toBeLessThan(1);
    });
});

describe('contextScore', () => {
    it('scores a duplicate by the text around it', () => {
        const selector: AnnotationSelector = {
            exact: '我们',
            prefix: '第一段的开头。',
            suffix: '今天要写作。',
        };
        const matching = '第一段的开头。我们今天要写作。';
        const wrong = '毫不相干的句子。我们正在散步。';

        const matchingScore = contextScore(matching, 7, selector);
        const wrongScore = contextScore(wrong, 8, selector);

        expect(matchingScore).toBeGreaterThan(wrongScore);
        expect(matchingScore).toBe(1);
    });
});

describe('resolveAnchor — unique exact match', () => {
    it('returns the only occurrence with strategy exact and full confidence', () => {
        const exact = '批注挂在某一段文字上面';
        const start = ARTICLE.indexOf(exact);
        const selector = createTextQuoteSelector(
            ARTICLE,
            start,
            start + exact.length,
        );

        const resolved = resolveAnchor(ARTICLE, selector);
        expect(resolved).not.toBeNull();
        expect(resolved?.strategy).toBe('exact');
        expect(resolved?.score).toBe(1);
        expect(resolved?.start).toBe(start);
        expect(resolved?.end).toBe(start + exact.length);
    });
});

describe('resolveAnchor — duplicate text', () => {
    const sentence = '我们喜欢写作。我们讨厌拖延。我们记录灵感。';
    const secondIndex = sentence.indexOf('我们', 1);

    it('picks the occurrence whose prefix and suffix match', () => {
        const selector = createTextQuoteSelector(
            sentence,
            secondIndex,
            secondIndex + 2,
        );
        expect(occurrencesOf(sentence, selector.exact)).toHaveLength(3);

        const resolved = resolveAnchor(sentence, selector);
        expect(resolved?.start).toBe(secondIndex);
        expect(resolved?.strategy).toBe('context');
    });

    it('falls back to the nearest recorded offset when context ties', () => {
        const text = '。XY。XY。XY。';
        const selector: AnnotationSelector = {
            exact: 'XY',
            prefix: '。',
            suffix: '。',
            start: 8,
            end: 10,
        };
        const resolved = resolveAnchor(text, selector);
        expect(resolved?.start).toBe(7);
        expect(resolved?.strategy).toBe('offset');
    });

    it('chooses the first candidate when no offset is available', () => {
        const text = '。XY。XY。';
        const selector: AnnotationSelector = {
            exact: 'XY',
            prefix: '。',
            suffix: '。',
        };
        const resolved = resolveAnchor(text, selector);
        expect(resolved?.start).toBe(1);
        expect(resolved?.strategy).toBe('context');
    });

    it('uses the context when surrounding text was also edited', () => {
        const original = '开头段落。中间我们继续写。后面还有我们。结尾。';
        const secondIndex = original.indexOf('我们', 3);
        const selector = createTextQuoteSelector(
            original,
            secondIndex,
            secondIndex + 2,
        );

        const edited = `新增的导语。${original}`;
        const resolved = resolveAnchor(edited, selector);
        expect(resolved?.start).toBe(edited.indexOf('我们', 6));
    });
});

describe('resolveAnchor — article edited earlier', () => {
    it('re-locates the quote although its offsets drifted', () => {
        const original = '第一段介绍。这是一段重要的结论。结尾。';
        const quote = '这是一段重要的结论';
        const start = original.indexOf(quote);
        const selector = createTextQuoteSelector(
            original,
            start,
            start + quote.length,
        );

        const edited = `新增的开头段落，多了一些字数。${original}`;
        const resolved = resolveAnchor(edited, selector);

        expect(resolved).not.toBeNull();
        expect(resolved?.strategy).toBe('exact');
        expect(resolved?.start).toBe(edited.indexOf(quote));
        expect(resolved?.start).not.toBe(start);
    });
});

describe('resolveAnchor — text changed slightly', () => {
    const original = '这篇文章的核心结论是：写作工具应该消失在写作过程里。';

    function selectorFor(text: string, quote: string): AnnotationSelector {
        const start = text.indexOf(quote);
        expect(start).toBeGreaterThanOrEqual(0);
        return createTextQuoteSelector(text, start, start + quote.length);
    }

    it('finds a quote whose characters were slightly edited', () => {
        const quote = '写作工具应该消失在写作过程里';
        const selector = selectorFor(original, quote);
        const edited = original.replace('消失', '隐身');

        const resolved = resolveAnchor(edited, selector);
        expect(resolved).not.toBeNull();
        expect(resolved?.strategy).toBe('fuzzy');
        expect(resolved?.score).toBeGreaterThanOrEqual(
            FUZZY_SIMILARITY_THRESHOLD,
        );
        expect(resolved?.start).toBe(edited.indexOf('写作工具应该隐身'));
    });

    it('tolerates an inserted character', () => {
        const quote = '写作工具应该消失在写作过程里';
        const selector = selectorFor(original, quote);
        const edited = original.replace('应该消失', '应该早日消失');

        const resolved = resolveAnchor(edited, selector);
        expect(resolved).not.toBeNull();
        expect(resolved?.strategy).toBe('fuzzy');
        expect(resolved?.score).toBeGreaterThanOrEqual(
            FUZZY_SIMILARITY_THRESHOLD,
        );
    });

    it('never guesses when the text is gone', () => {
        const quote = '写作工具应该消失在写作过程里';
        const selector = selectorFor(original, quote);
        const edited = 'http 缓存与数据库索引的取舍，是另一个话题。';

        expect(resolveAnchor(edited, selector)).toBeNull();
    });

    it('refuses quotes shorter than two characters', () => {
        const selector: AnnotationSelector = {
            exact: '字',
            prefix: '',
            suffix: '',
        };
        expect(resolveAnchor('一段包含字的文本', selector)).toBeNull();
    });
});

describe('resolveAnchor — CJK text', () => {
    it('works without word boundaries', () => {
        const text = '没有空格的中文段落里也能精确地找到一句话';
        const quote = '中文段落里也能精确地找到';
        const start = text.indexOf(quote);
        const selector = createTextQuoteSelector(
            text,
            start,
            start + quote.length,
        );

        const resolved = resolveAnchor(text, selector);
        expect(resolved?.start).toBe(start);
        expect(resolved?.strategy).toBe('exact');
    });

    it('disambiguates repeated CJK fragments by context', () => {
        const text = '流程第一步：收集。流程第二步：收集。流程第三步：整理。';
        const second = text.indexOf('收集', text.indexOf('收集') + 1);
        const selector = createTextQuoteSelector(text, second, second + 2);

        const resolved = resolveAnchor(text, selector);
        expect(resolved?.start).toBe(second);
    });
});

describe('resolveAnchor — prefix at document boundaries', () => {
    it('resolves a quote at the very start of the article', () => {
        const text = '开头的一句话。后面还有内容。';
        const selector = createTextQuoteSelector(text, 0, 6);
        expect(selector.prefix).toBe('');

        const resolved = resolveAnchor(text, selector);
        expect(resolved?.start).toBe(0);
        expect(resolved?.strategy).toBe('exact');
    });

    it('resolves a quote at the very end of the article', () => {
        const text = '前面是别的内容，最后一句在这里';
        const selector = createTextQuoteSelector(
            text,
            text.length - 8,
            text.length,
        );
        expect(selector.suffix).toBe('');

        const resolved = resolveAnchor(text, selector);
        expect(resolved?.start).toBe(text.length - 8);
    });

    it('handles an empty selector context gracefully', () => {
        const selector: AnnotationSelector = {
            exact: '内容',
            prefix: '',
            suffix: '',
        };
        const resolved = resolveAnchor('这里有内容也有其他', selector);
        expect(resolved?.strategy).toBe('exact');
        expect(resolved?.start).toBe(3);
    });
});
