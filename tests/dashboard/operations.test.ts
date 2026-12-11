import { describe, expect, it } from 'vitest';

import { contentOverview } from '@/features/dashboard/lib/operations';

describe('contentOverview', () => {
    it('counts the content index and finds the newest published date', () => {
        const overview = contentOverview({
            publishedPosts: [
                { date: '2026-01-02' },
                { date: '2026-12-01' },
                { date: '2026-05-09' },
            ],
            draftCount: 2,
            pageCount: 1,
            tagCount: 7,
        });
        expect(overview).toEqual({
            published: 3,
            drafts: 2,
            pages: 1,
            tags: 7,
            latestPublished: '2026-12-01',
        });
    });

    it('reports null when nothing is published', () => {
        const overview = contentOverview({
            publishedPosts: [],
            draftCount: 0,
            pageCount: 0,
            tagCount: 0,
        });
        expect(overview.latestPublished).toBeNull();
        expect(overview.published).toBe(0);
    });
});
