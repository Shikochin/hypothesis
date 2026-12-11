import { describe, expect, it } from 'vitest';

import {
    clampPage,
    pageOffset,
    pageRange,
    totalPages,
    visiblePageNumbers,
} from '@/features/dashboard/lib/pagination';

describe('totalPages', () => {
    it('always reports at least one page, even for an empty list', () => {
        expect(totalPages(0, 20)).toBe(1);
        expect(totalPages(1, 20)).toBe(1);
        expect(totalPages(20, 20)).toBe(1);
        expect(totalPages(21, 20)).toBe(2);
        expect(totalPages(100, 25)).toBe(4);
    });

    it('guards against a zero page size', () => {
        expect(totalPages(10, 0)).toBe(1);
    });
});

describe('pageOffset', () => {
    it('maps a 1-based page to a non-negative OFFSET', () => {
        expect(pageOffset(1, 20)).toBe(0);
        expect(pageOffset(3, 20)).toBe(40);
        expect(pageOffset(0, 20)).toBe(0);
        expect(pageOffset(-5, 20)).toBe(0);
    });
});

describe('clampPage', () => {
    it('keeps an out-of-range page inside the list', () => {
        expect(clampPage(99, 45, 20)).toBe(3);
        expect(clampPage(2, 45, 20)).toBe(2);
        expect(clampPage(0, 45, 20)).toBe(1);
        expect(clampPage(Number.NaN, 45, 20)).toBe(1);
    });
});

describe('pageRange', () => {
    it('reports the visible 1-based bounds of the current page', () => {
        expect(pageRange(1, 45, 20)).toEqual({ from: 1, to: 20 });
        expect(pageRange(3, 45, 20)).toEqual({ from: 41, to: 45 });
        expect(pageRange(1, 0, 20)).toEqual({ from: 0, to: 0 });
    });
});

describe('visiblePageNumbers', () => {
    it('always exposes the first and last page', () => {
        expect(visiblePageNumbers(1, 200, 20)).toEqual([1, 2, 10]);
        expect(visiblePageNumbers(10, 200, 20)).toEqual([1, 9, 10]);
    });

    it('does not repeat pages near the edges', () => {
        expect(visiblePageNumbers(2, 60, 20)).toEqual([1, 2, 3]);
        expect(visiblePageNumbers(1, 20, 20)).toEqual([1]);
    });
});
