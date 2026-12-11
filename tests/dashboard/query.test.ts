import { describe, expect, it } from 'vitest';

import {
    annotationFilterParams,
    buildHref,
    firstParam,
    isUuid,
    MAX_QUERY_LENGTH,
    parseActivityFilters,
    parseAnnotationFilters,
    parsePageNumber,
    parseQueryText,
    parseReportFilters,
    parseSlug,
    parseStatus,
    parseUserFilters,
    REPORT_STATUS_VALUES,
} from '@/features/dashboard/lib/query';

const VALID_UUID = '0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b';

describe('firstParam', () => {
    it('unwraps repeated query parameters to the first value', () => {
        expect(firstParam(['active', 'hidden'])).toBe('active');
        expect(firstParam([])).toBeNull();
        expect(firstParam('active')).toBe('active');
        expect(firstParam(undefined)).toBeNull();
    });
});

describe('parsePageNumber', () => {
    it('defaults to page 1 for anything that is not a positive integer', () => {
        for (const raw of [
            null,
            '',
            '0',
            '-3',
            'abc',
            '1.5',
            '1e3',
            ' 12abc',
        ]) {
            expect(parsePageNumber(raw)).toBe(1);
        }
    });

    it('accepts plain positive integers and caps absurd values', () => {
        expect(parsePageNumber('1')).toBe(1);
        expect(parsePageNumber('42')).toBe(42);
        expect(parsePageNumber('999999')).toBe(100_000);
    });
});

describe('parseStatus', () => {
    it('only accepts values from the allowed set', () => {
        expect(parseStatus('OPEN', REPORT_STATUS_VALUES)).toBe('open');
        expect(parseStatus(' resolved ', REPORT_STATUS_VALUES)).toBe(
            'resolved',
        );
        expect(parseStatus('deleted', REPORT_STATUS_VALUES)).toBeNull();
        expect(parseStatus(null, REPORT_STATUS_VALUES)).toBeNull();
    });
});

describe('parseSlug', () => {
    it('keeps content-index slugs and rejects URL-ish input', () => {
        expect(parseSlug('hello-world')).toBe('hello-world');
        expect(parseSlug('/posts/hello-world')).toBeNull();
        expect(parseSlug('hello world')).toBeNull();
        expect(parseSlug('hello?status=active')).toBeNull();
        expect(parseSlug('')).toBeNull();
        expect(parseSlug(null)).toBeNull();
    });
});

describe('parseQueryText', () => {
    it('collapses whitespace, trims, caps length and treats blank input as no filter', () => {
        expect(parseQueryText('  spam   link ')).toBe('spam link');
        expect(parseQueryText('   ')).toBeNull();
        expect(parseQueryText(null)).toBeNull();
        expect(parseQueryText('x'.repeat(500))).toHaveLength(MAX_QUERY_LENGTH);
    });
});

describe('isUuid', () => {
    it('accepts a generated v4 id and rejects everything else', () => {
        expect(isUuid(VALID_UUID)).toBe(true);
        expect(isUuid(VALID_UUID.toUpperCase())).toBe(true);
        expect(isUuid('1')).toBe(false);
        expect(isUuid('0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5')).toBe(false);
        expect(isUuid(null)).toBe(false);
    });
});

describe('filter parsing', () => {
    it('falls back to safe defaults for a hostile query string', () => {
        const filters = parseAnnotationFilters({
            slug: ['../../etc/passwd'],
            status: 'nope',
            query: '  ',
            page: '-10',
        });
        expect(filters).toEqual({
            slug: null,
            status: null,
            query: null,
            page: 1,
        });
    });

    it('keeps valid annotation filters and round-trips them into links', () => {
        const filters = parseAnnotationFilters({
            slug: 'liquid-glass',
            status: 'hidden',
            query: '透明度',
            page: '3',
        });
        expect(filters).toEqual({
            slug: 'liquid-glass',
            status: 'hidden',
            query: '透明度',
            page: 3,
        });
        expect(
            buildHref('/admin/annotations', {
                ...annotationFilterParams(filters),
                page: 3,
            }),
        ).toBe(
            '/admin/annotations?slug=liquid-glass&status=hidden&query=%E9%80%8F%E6%98%8E%E5%BA%A6&page=3',
        );
    });

    it('parses user, report and activity filters', () => {
        expect(parseUserFilters({ query: ' shiko ', page: '2' })).toEqual({
            query: 'shiko',
            page: 2,
        });
        expect(parseReportFilters({ status: 'open' })).toEqual({
            status: 'open',
            page: 1,
        });
        expect(parseActivityFilters({ page: '7' })).toEqual({ page: 7 });
    });
});

describe('buildHref', () => {
    it('drops empty params and the first page so list URLs stay canonical', () => {
        expect(buildHref('/admin/users')).toBe('/admin/users');
        expect(buildHref('/admin/users', { query: null, page: 1 })).toBe(
            '/admin/users',
        );
        expect(buildHref('/admin/users', { query: 'shiko', page: 2 })).toBe(
            '/admin/users?query=shiko&page=2',
        );
    });
});
