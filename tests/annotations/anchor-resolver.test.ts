import { describe, expect, it } from 'vitest';

import {
    findOverlaps,
    groupOverlaps,
    pickAnnotationAt,
    resolveAnnotationMatch,
    resolveAnnotations,
} from '@/features/annotations/lib/anchor-resolver';
import { createTextQuoteSelector } from '@/features/annotations/lib/text-anchor';
import type {
    AnnotationDto,
    AnnotationStatus,
} from '@/features/annotations/types';

const TEXT = [
    '第一段：写作工具应该消失在写作过程里。',
    '第二段：大多数博客系统都做不到这一点，我们只能自己动手。',
    '第三段：批注挂在某一段文字上面，我们也这样实现。',
].join('\n\n');

let annotationCounter = 0;

function makeAnnotation(
    quote: string,
    options: {
        status?: AnnotationStatus;
        occurrence?: number;
        id?: string;
        createdAt?: string;
        authoredText?: string;
        isOrphaned?: boolean;
    } = {},
): AnnotationDto {
    annotationCounter += 1;
    let start = -1;
    let from = 0;
    for (let index = 0; index <= (options.occurrence ?? 0); index += 1) {
        start = TEXT.indexOf(quote, from);
        if (start === -1) break;
        from = start + 1;
    }
    const selector =
        start === -1
            ? {
                  exact: quote,
                  prefix: '',
                  suffix: '',
                  start: 0,
                  end: quote.length,
              }
            : createTextQuoteSelector(TEXT, start, start + quote.length);

    return {
        id: options.id ?? `annotation-${annotationCounter}`,
        articleSlug: 'text-anchoring',
        articleRevision: 'rev-1',
        contentHash: 'hash-1',
        selector,
        selectedText: quote,
        status: options.status ?? 'active',
        createdAt:
            options.createdAt ??
            new Date(2026, 0, annotationCounter).toISOString(),
        updatedAt:
            options.createdAt ??
            new Date(2026, 0, annotationCounter).toISOString(),
        author: {
            id: 'user-1',
            username: 'reader',
            displayName: '读者',
            avatarUrl: null,
            role: 'user',
        },
        commentCount: 1,
        isMine: false,
        canDelete: false,
        canModerate: false,
        isOrphaned: options.isOrphaned ?? false,
        reportCount: 0,
    };
}

describe('resolveAnnotations', () => {
    it('resolves active annotations in reading order', () => {
        const later = makeAnnotation('批注挂在某一段文字上面', { id: 'later' });
        const earlier = makeAnnotation('写作工具应该消失在写作过程里', {
            id: 'earlier',
        });

        const result = resolveAnnotations(TEXT, [later, earlier]);

        expect(result.resolved.map((item) => item.annotation.id)).toEqual([
            'earlier',
            'later',
        ]);
        expect(result.orphaned).toEqual([]);
        expect(result.resolved[0]?.start).toBeLessThan(
            result.resolved[1]?.start ?? Number.MAX_SAFE_INTEGER,
        );
    });

    it('keeps unresolvable annotations as orphaned instead of guessing', () => {
        const gone = makeAnnotation('这段文字已经被删除', { id: 'gone' });
        const alive = makeAnnotation('我们也这样实现', { id: 'alive' });

        const result = resolveAnnotations(TEXT, [gone, alive]);

        expect(result.resolved.map((item) => item.annotation.id)).toEqual([
            'alive',
        ]);
        expect(result.orphaned.map((item) => item.id)).toEqual(['gone']);
    });

    it('drops hidden and deleted annotations from both the text and the orphan list', () => {
        const hidden = makeAnnotation('写作工具', {
            id: 'hidden',
            status: 'hidden',
        });
        const deleted = makeAnnotation('大多数博客系统', {
            id: 'deleted',
            status: 'deleted',
        });
        const active = makeAnnotation('批注挂在某一段文字上面', {
            id: 'active',
        });

        const result = resolveAnnotations(TEXT, [hidden, deleted, active]);

        expect(result.resolved.map((item) => item.annotation.id)).toEqual([
            'active',
        ]);
        expect(result.orphaned).toEqual([]);
    });

    it('groups overlapping annotations and keeps singletons separate', () => {
        const outer = makeAnnotation('大多数博客系统都做不到这一点', {
            id: 'outer',
        });
        const inner = makeAnnotation('做不到这一点', { id: 'inner' });
        const separate = makeAnnotation('批注挂在某一段文字上面', {
            id: 'separate',
        });

        const result = resolveAnnotations(TEXT, [separate, outer, inner]);

        expect(result.overlapping).toHaveLength(2);
        const [firstGroup, secondGroup] = result.overlapping;
        expect(new Set(firstGroup?.ids)).toEqual(new Set(['outer', 'inner']));
        expect(secondGroup?.ids).toEqual(['separate']);
        expect(firstGroup?.start).toBe(outer.selector.start);
    });

    it('re-resolves an annotation the server marked orphaned when the text returns', () => {
        const restored = makeAnnotation('我们也这样实现', {
            id: 'restored',
            isOrphaned: true,
        });
        const result = resolveAnnotations(TEXT, [restored]);
        expect(result.resolved.map((item) => item.annotation.id)).toEqual([
            'restored',
        ]);
        expect(result.orphaned).toEqual([]);
    });
});

describe('resolveAnnotationMatch', () => {
    it('falls back to selectedText when the stored exact no longer matches', () => {
        const annotation = makeAnnotation('写作工具应该消失在写作过程里');
        const brokenSelector = {
            ...annotation.selector,
            exact: '完全错误的引用文字',
        };

        const match = resolveAnnotationMatch(TEXT, {
            selector: brokenSelector,
            selectedText: '写作工具应该消失在写作过程里',
            isOrphaned: false,
        });

        expect(match).not.toBeNull();
        expect(match?.start).toBe(TEXT.indexOf('写作工具应该消失在写作过程里'));
    });

    it('returns null when neither the selector nor the quote can be found', () => {
        const match = resolveAnnotationMatch(TEXT, {
            selector: { exact: '不存在的引用', prefix: '', suffix: '' },
            selectedText: '也不存在的引用',
            isOrphaned: false,
        });
        expect(match).toBeNull();
    });
});

describe('pickAnnotationAt', () => {
    it('picks the smallest containing range', () => {
        const outer = makeAnnotation('大多数博客系统都做不到这一点', {
            id: 'outer',
        });
        const inner = makeAnnotation('做不到这一点', { id: 'inner' });
        const { resolved } = resolveAnnotations(TEXT, [outer, inner]);

        const innerStart = inner.selector.start ?? 0;
        expect(pickAnnotationAt(resolved, innerStart)?.annotation.id).toBe(
            'inner',
        );

        const outerOnly = (outer.selector.start ?? 0) + 1;
        expect(pickAnnotationAt(resolved, outerOnly)?.annotation.id).toBe(
            'outer',
        );
    });

    it('returns null outside every range', () => {
        const annotation = makeAnnotation('写作工具');
        const { resolved } = resolveAnnotations(TEXT, [annotation]);
        expect(pickAnnotationAt(resolved, 0)).toBeNull();
        expect(pickAnnotationAt(resolved, TEXT.length - 1)).toBeNull();
    });

    it('prefers the later range when lengths tie', () => {
        const first = makeAnnotation('写作工具', { id: 'first' });
        const second = makeAnnotation('大多数博客', { id: 'second' });
        const resolved = [
            {
                annotation: first,
                start: 10,
                end: 30,
                score: 1,
                strategy: 'exact' as const,
            },
            {
                annotation: second,
                start: 20,
                end: 40,
                score: 1,
                strategy: 'exact' as const,
            },
        ];
        expect(pickAnnotationAt(resolved, 25)?.annotation.id).toBe('second');
    });
});

describe('groupOverlaps', () => {
    it('merges chains of overlaps into one group', () => {
        const groups = groupOverlaps([
            {
                annotation: makeAnnotation('写作工具'),
                start: 0,
                end: 10,
                score: 1,
                strategy: 'exact',
            },
            {
                annotation: makeAnnotation('大多数博客'),
                start: 8,
                end: 20,
                score: 1,
                strategy: 'exact',
            },
            {
                annotation: makeAnnotation('批注挂在'),
                start: 18,
                end: 30,
                score: 1,
                strategy: 'exact',
            },
            {
                annotation: makeAnnotation('我们也'),
                start: 40,
                end: 50,
                score: 1,
                strategy: 'exact',
            },
        ]);

        expect(groups).toHaveLength(2);
        expect(groups[0]?.ids).toHaveLength(3);
        expect(groups[0]?.end).toBe(30);
        expect(groups[1]?.ids).toHaveLength(1);
    });
});

describe('findOverlaps', () => {
    it('lists the annotations sharing characters with one annotation', () => {
        const outer = makeAnnotation('大多数博客系统都做不到这一点', {
            id: 'outer',
        });
        const inner = makeAnnotation('做不到这一点', { id: 'inner' });
        const far = makeAnnotation('批注挂在某一段文字上面', { id: 'far' });
        const { resolved } = resolveAnnotations(TEXT, [outer, inner, far]);

        expect(
            findOverlaps(resolved, 'inner').map((item) => item.annotation.id),
        ).toEqual(['outer']);
        expect(findOverlaps(resolved, 'far')).toEqual([]);
        expect(findOverlaps(resolved, 'missing')).toEqual([]);
    });
});
