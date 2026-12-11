// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ArticleComments } from '@/features/comments/article-comments';
import { invalidateSession } from '@/features/annotations/hooks/useSession';

/**
 * The article comment island owns its own fetch: the page stays static, and the
 * section only needs the heading plus a skeleton until the list arrives.
 */

function jsonResponse(payload: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => null },
        text: async () => JSON.stringify(payload),
    } as unknown as Response;
}

const ANONYMOUS = { data: { user: null, csrfToken: 'csrf-token' } };
const SIGNED_IN = {
    data: {
        user: {
            id: 'user-1',
            username: 'linyi',
            displayName: '林一',
            avatarUrl: null,
            role: 'user',
            status: 'active',
            createdAt: '2026-01-01T00:00:00.000Z',
        },
        csrfToken: 'csrf-token',
    },
};

const COMMENTS = [
    {
        id: 'comment-1',
        articleSlug: 'hello',
        parentId: null,
        content: '引用块和列表的节奏感挺舒服的。',
        status: 'active',
        depth: 1,
        createdAt: '2026-12-10T11:33:12.000Z',
        updatedAt: '2026-12-10T11:33:12.000Z',
        author: {
            id: 'user-2',
            username: 'alan',
            displayName: '阿岚',
            avatarUrl: null,
            role: 'user',
        },
        likeCount: 0,
        likedByMe: false,
        isMine: false,
        canDelete: false,
    },
    {
        id: 'comment-2',
        articleSlug: 'hello',
        parentId: 'comment-1',
        content: '同意，行内代码的底色可以再压一点。',
        status: 'active',
        depth: 2,
        createdAt: '2026-12-10T11:35:40.000Z',
        updatedAt: '2026-12-10T11:35:40.000Z',
        author: {
            id: 'user-3',
            username: 'mia',
            displayName: 'Mia',
            avatarUrl: null,
            role: 'user',
        },
        likeCount: 0,
        likedByMe: false,
        isMine: false,
        canDelete: false,
    },
    {
        id: 'comment-4',
        articleSlug: 'hello',
        parentId: null,
        content: '最新的这条应该排在最前面。',
        status: 'active',
        depth: 1,
        createdAt: '2026-12-10T11:44:00.000Z',
        updatedAt: '2026-12-10T11:44:00.000Z',
        author: {
            id: 'user-4',
            username: 'laozhou',
            displayName: '老周',
            avatarUrl: null,
            role: 'user',
        },
        likeCount: 0,
        likedByMe: false,
        isMine: false,
        canDelete: false,
    },
    {
        id: 'comment-3',
        articleSlug: 'hello',
        parentId: 'comment-2',
        content: '那我把 `--surface-muted` 再压一档。',
        status: 'active',
        depth: 3,
        createdAt: '2026-12-10T11:38:05.000Z',
        updatedAt: '2026-12-10T11:38:05.000Z',
        author: {
            id: 'user-1',
            username: 'hypothesis-admin',
            displayName: '本地管理员',
            avatarUrl: null,
            role: 'admin',
        },
        likeCount: 0,
        likedByMe: false,
        isMine: false,
        canDelete: false,
    },
];

function stubFetch(session: unknown, comments: unknown): void {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url.includes('/api/auth/session')) return jsonResponse(session);
            if (url.includes('/like')) {
                return jsonResponse({
                    data: { likeCount: 2, likedByMe: true },
                });
            }
            if (
                url.includes('/api/posts/') &&
                url.includes('/comments') &&
                !url.includes('/like')
            ) {
                return jsonResponse({ data: { comments } });
            }
            return jsonResponse({ data: null });
        }),
    );
}

describe('ArticleComments', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        invalidateSession();
        document.body.innerHTML = '';
        container = document.createElement('div');
        document.body.appendChild(container);
    });

    afterEach(async () => {
        if (root) {
            await act(async () => {
                root?.unmount();
            });
            root = null;
        }
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    async function mount(articleSlug = 'hello'): Promise<void> {
        await act(async () => {
            root = createRoot(container);
            root.render(<ArticleComments articleSlug={articleSlug} />);
        });
    }

    it('waits near the viewport before requesting comments', async () => {
        let approach = () => {};
        class Observer {
            constructor(notify: IntersectionObserverCallback) {
                approach = () =>
                    notify(
                        [{ isIntersecting: true } as IntersectionObserverEntry],
                        this as unknown as IntersectionObserver,
                    );
            }
            observe() {}
            disconnect() {}
        }
        vi.stubGlobal('IntersectionObserver', Observer);
        stubFetch(ANONYMOUS, []);

        await mount();
        expect(container.querySelector('section#comments')).not.toBeNull();
        expect(fetch).not.toHaveBeenCalled();

        await act(async () => approach());
        await vi.waitFor(() => {
            expect(fetch).toHaveBeenCalledWith(
                '/api/posts/hello/comments',
                expect.anything(),
            );
        });
    });

    it('renders the thread with its replies', async () => {
        stubFetch(ANONYMOUS, COMMENTS);
        await mount();

        await vi.waitFor(() => {
            expect(container.textContent).toContain(
                '引用块和列表的节奏感挺舒服的。',
            );
        });
        expect(container.textContent).toContain(
            '同意，行内代码的底色可以再压一点。',
        );
        // Third level: nested reply with its target named in the header.
        expect(container.textContent).toContain(
            '那我把 --surface-muted 再压一档。',
        );
        expect(container.textContent).toContain('回复 @Mia');
        expect(container.querySelector('section#comments')).not.toBeNull();
        // Newest root first, replies keep their reading order underneath.
        const text = container.textContent ?? '';
        expect(text.indexOf('最新的这条应该排在最前面。')).toBeLessThan(
            text.indexOf('引用块和列表的节奏感挺舒服的。'),
        );
        expect(text.indexOf('引用块和列表的节奏感挺舒服的。')).toBeLessThan(
            text.indexOf('同意，行内代码的底色可以再压一点。'),
        );
    });

    it('lets a signed-in reader like a comment', async () => {
        stubFetch(SIGNED_IN, [
            {
                ...COMMENTS[0],
                likeCount: 1,
                likedByMe: false,
            },
        ]);
        await mount();

        await vi.waitFor(() => {
            expect(container.textContent).toContain(
                '引用块和列表的节奏感挺舒服的。',
            );
        });

        const like = container.querySelector<HTMLButtonElement>(
            'button[aria-label="点赞"]',
        );
        expect(like).not.toBeNull();
        expect(like?.textContent).toContain('1');

        await act(async () => {
            like?.click();
        });

        await vi.waitFor(() => {
            expect(container.textContent).toContain('2');
        });
        expect(
            container.querySelector('button[aria-label="取消点赞"]'),
        ).not.toBeNull();
    });

    it('asks anonymous readers to sign in instead of showing a composer', async () => {
        stubFetch(ANONYMOUS, []);
        await mount();

        await vi.waitFor(() => {
            expect(container.textContent).toContain('登录后即可参与评论。');
        });
        const link = container.querySelector<HTMLAnchorElement>(
            'a[href*="/api/auth/github"]',
        );
        expect(link?.href).toContain('returnTo=%2Fposts%2Fhello');
        expect(container.querySelector('textarea')).toBeNull();
    });

    it('gives signed-in readers the composer', async () => {
        stubFetch(SIGNED_IN, []);
        await mount();

        await vi.waitFor(() => {
            expect(
                container.querySelector(
                    'textarea[placeholder="写下你的评论…"]',
                ),
            ).not.toBeNull();
        });
        expect(container.textContent).toContain('还没有评论，来说点什么。');
    });

    it('returns page comments to their own page after sign-in', async () => {
        stubFetch(ANONYMOUS, []);
        await mount('page:friends');

        await vi.waitFor(() => {
            const link = container.querySelector<HTMLAnchorElement>(
                'a[href*="/api/auth/github"]',
            );
            expect(link).not.toBeNull();
            expect(link?.getAttribute('href')).toContain('returnTo=%2Ffriends');
        });
    });

    it('confirms a delete in a dialog instead of window.confirm', async () => {
        const confirm = vi.spyOn(window, 'confirm');
        stubFetch(SIGNED_IN, [
            { ...COMMENTS[0], isMine: true, canDelete: true },
        ]);
        await mount();

        await vi.waitFor(() => {
            expect(container.textContent).toContain(
                '引用块和列表的节奏感挺舒服的。',
            );
        });

        await act(async () => {
            container
                .querySelector<HTMLElement>('button[aria-label="删除评论"]')
                ?.click();
        });

        await vi.waitFor(() => {
            expect(
                document.querySelector('[role="alertdialog"]'),
            ).not.toBeNull();
        });
        expect(confirm).not.toHaveBeenCalled();

        await act(async () => {
            document
                .querySelector<HTMLElement>('[role="alertdialog"] button')
                ?.click();
        });
        await vi.waitFor(() => {
            expect(document.querySelector('[role="alertdialog"]')).toBeNull();
        });
        confirm.mockRestore();
    });

    it('explains a failed load and offers a retry', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: RequestInfo | URL) => {
                const url = String(input);
                if (url.includes('/api/auth/session'))
                    return jsonResponse(ANONYMOUS);
                return jsonResponse(
                    {
                        error: {
                            code: 'server_error',
                            message: '评论服务出错',
                        },
                    },
                    500,
                );
            }),
        );
        await mount();

        await vi.waitFor(() => {
            expect(container.textContent).toContain('评论加载失败');
        });
        expect(container.textContent).toContain('重试');
    });
});
