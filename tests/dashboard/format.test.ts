import { describe, expect, it } from 'vitest';

import {
    ageLabel,
    excerpt,
    formatNumber,
    formatTimestamp,
    fractionLabel,
    sharePercent,
    shortId,
} from '@/features/dashboard/lib/format';

describe('excerpt', () => {
    it('collapses whitespace so a multi-line quote cannot break a table row', () => {
        expect(excerpt('  第一行\n\n第二行\t第三行  ')).toBe(
            '第一行 第二行 第三行',
        );
    });

    it('returns an empty string for missing or blank content', () => {
        expect(excerpt(null)).toBe('');
        expect(excerpt(undefined)).toBe('');
        expect(excerpt('   ')).toBe('');
    });

    it('truncates long text with an ellipsis and respects the limit', () => {
        const long = '透明玻璃表面'.repeat(40);
        const result = excerpt(long, 20);
        expect(result.endsWith('…')).toBe(true);
        expect(result.length).toBeLessThanOrEqual(21);
    });

    it('keeps short text untouched', () => {
        expect(excerpt('短句', 120)).toBe('短句');
    });
});

describe('sharePercent / fractionLabel', () => {
    it('formats a percentage and guards a zero denominator', () => {
        expect(sharePercent(1, 4)).toBe('25%');
        expect(sharePercent(3, 3)).toBe('100%');
        expect(sharePercent(0, 5)).toBe('0%');
        expect(sharePercent(2, 0)).toBe('0%');
    });

    it('formats a queue fraction with locale grouping', () => {
        expect(fractionLabel(1200, 3400)).toBe('1,200 / 3,400');
    });
});

describe('shortId', () => {
    it('truncates ids for dense tables and leaves short values alone', () => {
        expect(shortId('0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b')).toBe(
            '0b6f8e5a',
        );
        expect(shortId('abc')).toBe('abc');
    });
});

describe('timestamp helpers', () => {
    it('reuses the site formatter for absolute timestamps', () => {
        expect(formatTimestamp('2026-12-01T08:30:00.000Z')).toContain('2026');
        expect(formatTimestamp('2026-12-01 08:30:00')).toContain('2026');
    });

    it('never renders a raw value when the date is unparsable', () => {
        expect(formatTimestamp('not-a-date')).toBe('not-a-date');
    });

    it('describes age relative to the given clock', () => {
        const now = Date.parse('2026-12-04T00:00:00.000Z');
        const label = ageLabel('2026-12-01T00:00:00.000Z', now);
        expect(label).not.toBe('2026-12-01T00:00:00.000Z');
        expect(label).toContain('3');
    });

    it('formats counts with grouping', () => {
        expect(formatNumber(1234)).toBe('1,234');
    });
});
