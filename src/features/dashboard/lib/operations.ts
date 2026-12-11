/**
 * Content-index counters for the dashboard overview.
 */

/** Content index counters shown next to the D1 numbers. */
export type ContentOverview = {
    published: number;
    drafts: number;
    pages: number;
    tags: number;
    latestPublished: string | null;
};

export function contentOverview(input: {
    publishedPosts: ReadonlyArray<{ date: string }>;
    draftCount: number;
    pageCount: number;
    tagCount: number;
}): ContentOverview {
    const latest = input.publishedPosts.reduce<string | null>(
        (current, post) => {
            if (post.date === '') return current;
            if (current === null) return post.date;
            return post.date > current ? post.date : current;
        },
        null,
    );
    return {
        published: input.publishedPosts.length,
        drafts: input.draftCount,
        pages: input.pageCount,
        tags: input.tagCount,
        latestPublished: latest,
    };
}
