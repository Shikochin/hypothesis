// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import {
    buildOffsetIndex,
    collectTextSegments,
    describeSelection,
    getClientRects,
    getRangeBoundingBox,
    getScopeText,
    getTextOffset,
    isRangeInsideScope,
    rangeFromOffsets,
    rectsToLines,
    textOffsetAtPoint,
    toBox,
    unionBox,
} from '@/features/annotations/lib/range-utils';
import type { Box } from '@/features/annotations/lib/range-utils';

const EXPECTED_TEXT = 'Before  after.Second paragraph  end.cell one最后一段';

function text(value: string): Text {
    return document.createTextNode(value);
}

function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attributes: Record<string, string> = {},
    ...children: Node[]
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes))
        node.setAttribute(key, value);
    for (const child of children) node.appendChild(child);
    return node;
}

type ScopeFixture = {
    scope: HTMLElement;
    beforeText: Text;
    afterText: Text;
    codeText: Text;
    ignoredText: Text;
    lastParagraphText: Text;
};

function buildScope(): ScopeFixture {
    const beforeText = text('Before ');
    const codeText = text('CODE');
    const afterText = text(' after.');

    const ignoredText = text('secret');
    const lastParagraphText = text('最后一段');

    const scope = element(
        'div',
        { 'data-annotation-scope': '' },
        element('p', {}, beforeText, element('code', {}, codeText), afterText),
        element(
            'p',
            {},
            text('Second paragraph '),
            element('span', { 'data-annotation-ignore': '' }, ignoredText),
            text(' end.'),
        ),
        element('pre', {}, element('code', {}, text('const x = 1;'))),
        element(
            'table',
            {},
            element(
                'tbody',
                {},
                element('tr', {}, element('td', {}, text('cell one'))),
            ),
        ),
        element('p', {}, lastParagraphText),
    );

    document.body.appendChild(scope);
    return {
        scope,
        beforeText,
        afterText,
        codeText,
        ignoredText,
        lastParagraphText,
    };
}

describe('collectTextSegments / getScopeText', () => {
    let fixture: ScopeFixture;

    beforeEach(() => {
        document.body.innerHTML = '';
        fixture = buildScope();
    });

    it('flattens the article text and skips code, pre and ignored subtrees', () => {
        expect(getScopeText(fixture.scope)).toBe(EXPECTED_TEXT);
        expect(getScopeText(fixture.scope)).not.toContain('CODE');
        expect(getScopeText(fixture.scope)).not.toContain('secret');
        expect(getScopeText(fixture.scope)).not.toContain('const x');
    });

    it('keeps table text annotatable', () => {
        expect(getScopeText(fixture.scope)).toContain('cell one');
    });

    it('produces contiguous segment offsets', () => {
        const segments = collectTextSegments(fixture.scope);
        expect(segments.length).toBeGreaterThan(0);
        let cursor = 0;
        for (const segment of segments) {
            expect(segment.start).toBe(cursor);
            cursor = segment.end;
            expect(segment.node.nodeValue).toBeTruthy();
        }
        expect(cursor).toBe(EXPECTED_TEXT.length);
    });

    it('exposes the full index through buildOffsetIndex', () => {
        const index = buildOffsetIndex(fixture.scope);
        expect(index.text).toBe(EXPECTED_TEXT);
        expect(index.segments).toHaveLength(
            collectTextSegments(fixture.scope).length,
        );
    });
});

describe('getTextOffset', () => {
    let fixture: ScopeFixture;

    beforeEach(() => {
        document.body.innerHTML = '';
        fixture = buildScope();
    });

    it('maps a text node offset to the flattened offset', () => {
        expect(getTextOffset(fixture.scope, fixture.beforeText, 0)).toBe(0);
        expect(getTextOffset(fixture.scope, fixture.beforeText, 3)).toBe(3);
        expect(getTextOffset(fixture.scope, fixture.afterText, 1)).toBe(8);
    });

    it('returns null inside excluded subtrees', () => {
        expect(getTextOffset(fixture.scope, fixture.codeText, 2)).toBeNull();
        expect(getTextOffset(fixture.scope, fixture.ignoredText, 2)).toBeNull();
    });

    it('clamps offsets to the node length', () => {
        expect(getTextOffset(fixture.scope, fixture.beforeText, 999)).toBe(7);
        expect(getTextOffset(fixture.scope, fixture.beforeText, -5)).toBe(0);
    });

    it('resolves element boundary offsets', () => {
        expect(getTextOffset(fixture.scope, fixture.scope, 0)).toBe(0);
        const paragraphs = fixture.scope.children;
        const lastParagraph = paragraphs[paragraphs.length - 1] as HTMLElement;
        const lastStart = EXPECTED_TEXT.indexOf('最后一段');
        expect(getTextOffset(fixture.scope, lastParagraph, 0)).toBe(lastStart);
    });

    it('returns null for nodes outside the scope', () => {
        const outside = element('p', {}, text('outside'));
        document.body.appendChild(outside);
        expect(
            getTextOffset(fixture.scope, outside.firstChild as Node, 0),
        ).toBeNull();
    });
});

describe('rangeFromOffsets', () => {
    let fixture: ScopeFixture;

    beforeEach(() => {
        document.body.innerHTML = '';
        fixture = buildScope();
    });

    it('builds a range whose toString matches the flattened slice', () => {
        const range = rangeFromOffsets(fixture.scope, 0, 6);
        expect(range).not.toBeNull();
        expect(range?.toString()).toBe('Before');

        const second = rangeFromOffsets(fixture.scope, 7, 14);
        expect(second?.toString()).toBe(' after.');

        const acrossParagraphs = rangeFromOffsets(fixture.scope, 0, 20);
        expect(acrossParagraphs?.toString().startsWith('Before ')).toBe(true);
    });

    it('resolves offsets at the very end of the text', () => {
        const total = EXPECTED_TEXT.length;
        const range = rangeFromOffsets(fixture.scope, total - 4, total);
        expect(range?.toString()).toBe('最后一段');
    });

    it('returns null for empty, reversed or out-of-bounds ranges', () => {
        expect(rangeFromOffsets(fixture.scope, 10, 10)).toBeNull();
        expect(rangeFromOffsets(fixture.scope, 20, 10)).toBeNull();
        expect(
            rangeFromOffsets(
                fixture.scope,
                EXPECTED_TEXT.length,
                EXPECTED_TEXT.length + 10,
            ),
        ).toBeNull();
        expect(rangeFromOffsets(fixture.scope, Number.NaN, 5)).toBeNull();
    });

    it('clamps a start before zero', () => {
        const range = rangeFromOffsets(fixture.scope, -10, 6);
        expect(range?.toString()).toBe('Before');
    });
});

describe('describeSelection', () => {
    let fixture: ScopeFixture;

    beforeEach(() => {
        document.body.innerHTML = '';
        fixture = buildScope();
    });

    it('describes a plain text selection', () => {
        const range = document.createRange();
        range.setStart(fixture.beforeText, 0);
        range.setEnd(fixture.beforeText, 6);

        expect(describeSelection(fixture.scope, range)).toEqual({
            text: 'Before',
            start: 0,
            end: 6,
        });
    });

    it('describes a selection across paragraphs', () => {
        document.body.innerHTML = '';
        const first = element('p', {}, text('First paragraph '));
        const second = element('p', {}, text('Second paragraph'));
        const scope = element(
            'div',
            { 'data-annotation-scope': '' },
            first,
            second,
        );
        document.body.appendChild(scope);

        const range = document.createRange();
        range.setStart(first.firstChild as Node, 0);
        range.setEnd(second.firstChild as Node, 6);

        expect(describeSelection(scope, range)).toEqual({
            text: 'First paragraph Second',
            start: 0,
            end: 22,
        });
    });

    it('rejects a selection that spans a code block', () => {
        const range = document.createRange();
        range.setStart(fixture.beforeText, 0);
        range.setEnd(fixture.afterText, 6);

        // The DOM range includes "CODE"; the flattened text does not — the mismatch
        // is what makes an annotation over a code block impossible.
        expect(range.toString()).toContain('CODE');
        expect(describeSelection(fixture.scope, range)).toBeNull();
    });

    it('rejects a selection that starts or ends in an ignored subtree', () => {
        const insideIgnored = document.createRange();
        insideIgnored.setStart(fixture.ignoredText, 1);
        insideIgnored.setEnd(fixture.ignoredText, 4);
        expect(describeSelection(fixture.scope, insideIgnored)).toBeNull();

        const startsInCode = document.createRange();
        startsInCode.setStart(fixture.codeText, 0);
        startsInCode.setEnd(fixture.afterText, 3);
        expect(describeSelection(fixture.scope, startsInCode)).toBeNull();
    });

    it('rejects a selection whose end leaves the scope', () => {
        const outside = element('p', {}, text('outside text'));
        document.body.appendChild(outside);
        const range = document.createRange();
        range.setStart(fixture.beforeText, 0);
        range.setEnd(outside.firstChild as Node, 3);

        expect(isRangeInsideScope(range, fixture.scope)).toBe(false);
        expect(describeSelection(fixture.scope, range)).toBeNull();
    });
});

describe('isRangeInsideScope', () => {
    it('accepts a range fully inside and rejects one that is not', () => {
        document.body.innerHTML = '';
        const fixture = buildScope();
        const outside = element('p', {}, text('outside text'));
        document.body.appendChild(outside);

        const inside = document.createRange();
        inside.setStart(fixture.beforeText, 0);
        inside.setEnd(fixture.afterText, 2);
        expect(isRangeInsideScope(inside, fixture.scope)).toBe(true);

        const crossing = document.createRange();
        crossing.setStart(fixture.beforeText, 0);
        crossing.setEnd(outside.firstChild as Node, 2);
        expect(isRangeInsideScope(crossing, fixture.scope)).toBe(false);
    });
});

describe('rectsToLines', () => {
    function box(
        top: number,
        left: number,
        width: number,
        height: number,
    ): Box {
        return {
            top,
            left,
            width,
            height,
            right: left + width,
            bottom: top + height,
        };
    }

    it('merges rectangles that share a visual line', () => {
        const lines = rectsToLines([
            box(100, 0, 50, 20),
            box(100, 50, 80, 20),
            box(140, 0, 120, 20),
        ]);

        expect(lines).toHaveLength(2);
        expect(lines[0]).toMatchObject({
            top: 100,
            left: 0,
            width: 130,
            height: 20,
        });
        expect(lines[1]).toMatchObject({ top: 140, left: 0, width: 120 });
    });

    it('keeps slightly offset rectangles on separate lines', () => {
        const lines = rectsToLines([box(100, 0, 50, 18), box(112, 50, 50, 18)]);
        expect(lines).toHaveLength(2);
    });

    it('drops degenerate rectangles', () => {
        expect(rectsToLines([box(0, 0, 0, 20), box(0, 0, 20, 0)])).toEqual([]);
    });
});

describe('box helpers', () => {
    it('unions boxes', () => {
        const merged = unionBox([
            { top: 10, left: 5, right: 25, bottom: 20, width: 20, height: 10 },
            { top: 30, left: 0, right: 40, bottom: 50, width: 40, height: 20 },
        ]);
        expect(merged).toEqual({
            top: 10,
            left: 0,
            right: 40,
            bottom: 50,
            width: 40,
            height: 40,
        });
        expect(unionBox([])).toBeNull();
    });

    it('converts DOMRect-like values', () => {
        expect(
            toBox({
                top: 1,
                left: 2,
                right: 12,
                bottom: 9,
                width: 10,
                height: 8,
            }),
        ).toEqual({
            top: 1,
            left: 2,
            right: 12,
            bottom: 9,
            width: 10,
            height: 8,
        });
    });

    it('returns null when there is no rectangle', () => {
        expect(getRangeBoundingBox(null)).toBeNull();
    });
});

describe('jsdom-safe fallbacks', () => {
    let fixture: ScopeFixture;

    beforeEach(() => {
        document.body.innerHTML = '';
        fixture = buildScope();
    });

    it('getClientRects returns an array rather than throwing', () => {
        const range = rangeFromOffsets(fixture.scope, 0, 6);
        expect(Array.isArray(getClientRects(range))).toBe(true);
        expect(getClientRects(null)).toEqual([]);
    });

    it('textOffsetAtPoint returns null when the browser has no caret API', () => {
        expect(textOffsetAtPoint(fixture.scope, 10, 10)).toBeNull();
    });
});
