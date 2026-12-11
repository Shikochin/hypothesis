import { describe, expect, it } from 'vitest';

import {
    activityMetaSummary,
    activityTargetHref,
    annotationHref,
    postHref,
    reportTargetHref,
} from '@/features/dashboard/lib/links';
import { isSafeId } from '@/features/dashboard/lib/query';

const ANNOTATION_ID = '0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b';
const COMMENT_ID = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

describe('annotationHref / postHref', () => {
    it('builds detail links for any stored id and refuses anything else', () => {
        expect(annotationHref(ANNOTATION_ID)).toBe(
            `/admin/annotations/${ANNOTATION_ID}`,
        );
        // D1 primary keys are opaque TEXT; seeded/imported rows may not be UUIDs.
        expect(annotationHref('seed_ann_1')).toBe(
            '/admin/annotations/seed_ann_1',
        );
        for (const raw of [
            '',
            '  ',
            '../etc/passwd',
            'a b',
            '-leading-dash',
            '1'.repeat(80),
        ]) {
            expect(annotationHref(raw)).toBeNull();
        }
        // `null` never reaches the helper: callers guard before building the link.
        expect(isSafeId(null)).toBe(false);
    });

    it('encodes the article slug and refuses an empty slug', () => {
        expect(postHref('hello-world')).toBe('/posts/hello-world');
        expect(postHref('你好')).toBe('/posts/%E4%BD%A0%E5%A5%BD');
        expect(postHref('   ')).toBeNull();
    });
});

describe('reportTargetHref', () => {
    it('links an annotation report to its own detail page', () => {
        expect(
            reportTargetHref({
                targetType: 'annotation',
                targetId: ANNOTATION_ID,
            }),
        ).toBe(`/admin/annotations/${ANNOTATION_ID}`);
    });

    it('links a comment report to the parent annotation', () => {
        expect(
            reportTargetHref({
                targetType: 'comment',
                targetId: COMMENT_ID,
                annotationId: ANNOTATION_ID,
            }),
        ).toBe(`/admin/annotations/${ANNOTATION_ID}`);
    });

    it('renders no link when a comment report has no known parent', () => {
        expect(
            reportTargetHref({
                targetType: 'comment',
                targetId: COMMENT_ID,
                annotationId: null,
            }),
        ).toBeNull();
        expect(
            reportTargetHref({ targetType: 'comment', targetId: COMMENT_ID }),
        ).toBeNull();
    });
});

describe('activityTargetHref', () => {
    it('links to the page that can inspect the target', () => {
        expect(activityTargetHref('annotation', ANNOTATION_ID)).toBe(
            `/admin/annotations/${ANNOTATION_ID}`,
        );
        expect(activityTargetHref('report', ANNOTATION_ID)).toBe(
            '/admin/reports',
        );
        expect(activityTargetHref('user', ANNOTATION_ID)).toBeNull();
        expect(activityTargetHref('comment', COMMENT_ID)).toBeNull();
        expect(activityTargetHref(null, null)).toBeNull();
    });
});

describe('activityMetaSummary', () => {
    it('surfaces only the known, short metadata keys', () => {
        expect(activityMetaSummary(null)).toBeNull();
        expect(activityMetaSummary({})).toBeNull();
        expect(activityMetaSummary({ reason: '垃圾链接' })).toBe(
            '理由：垃圾链接',
        );
        expect(activityMetaSummary({ from: 'hidden', to: 'active' })).toBe(
            '原状态：hidden · 新状态：active',
        );
        expect(activityMetaSummary({ slug: 'liquid-glass' })).toBe(
            '文章：liquid-glass',
        );
    });

    it('ignores unknown keys and non-string values', () => {
        expect(
            activityMetaSummary({ secret: 'token', nested: { a: 1 } }),
        ).toBeNull();
        expect(
            activityMetaSummary({ reason: 'spam', token: 'abc', attempts: 3 }),
        ).toBe('理由：spam');
    });

    it('caps long values and keeps at most three parts', () => {
        const summary = activityMetaSummary({
            reason: 'x'.repeat(200),
            from: 'active',
            to: 'banned',
            slug: 'liquid-glass',
        });
        expect(summary).not.toBeNull();
        expect(summary ?? '').toContain('…');
        expect((summary ?? '').split(' · ')).toHaveLength(3);
    });
});
