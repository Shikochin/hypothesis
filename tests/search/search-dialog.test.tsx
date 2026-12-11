// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Search is a dialog over the current page: typing filters the build-time index
 * in the browser, the arrow keys move the highlight, Enter opens the highlighted
 * article and Esc closes. The index is replaced with a small fixture so the test
 * does not depend on the generated file.
 */

const push = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push }),
}));

// The mock factory is hoisted above the fixture, so it carries its own copy.
vi.mock('@/content/generated/search-index.json', () => ({
    default: {
        generatedAt: '2026-01-01',
        entries: [
            {
                slug: 'annotations',
                title: '文本批注系统设计',
                description: '用选择器描述一段文字',
                excerpt: '文章会改，偏移量会漂移。',
                date: '2026-01-01',
                tags: ['批注'],
                headings: [],
                text: 'TextQuoteSelector 用上下文定位。',
            },
            {
                slug: 'git',
                title: '用 Git 写博客',
                description: '内容存放在仓库里',
                excerpt: 'git push 触发构建。',
                date: '2026-02-01',
                tags: ['Git'],
                headings: [],
                text: '',
            },
        ],
    },
}));

import { SearchDialog } from '@/features/search/components/search-dialog';

describe('SearchDialog', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    async function mount(open: boolean): Promise<void> {
        await act(async () => {
            root = createRoot(container);
            root.render(<SearchDialog open={open} onOpenChange={() => {}} />);
        });
    }

    function input(): HTMLInputElement {
        const found = document.querySelector<HTMLInputElement>(
            'input[role="combobox"]',
        );
        if (found === null) throw new Error('search input not rendered');
        return found;
    }

    function options(): HTMLElement[] {
        return [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    }

    async function type(value: string): Promise<void> {
        await act(async () => {
            const setter = Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                'value',
            )?.set;
            setter?.call(input(), value);
            input().dispatchEvent(new Event('input', { bubbles: true }));
        });
    }

    async function press(key: string): Promise<void> {
        await act(async () => {
            input().dispatchEvent(
                new KeyboardEvent('keydown', {
                    key,
                    bubbles: true,
                    cancelable: true,
                }),
            );
        });
    }

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        push.mockClear();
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
        document.body.innerHTML = '';
    });

    it('renders nothing while closed', async () => {
        await mount(false);
        expect(document.querySelector('[role="dialog"]')).toBeNull();
    });

    it('focuses the field and shows nothing else until there is a query', async () => {
        await mount(true);
        expect(document.activeElement).toBe(input());
        expect(options()).toHaveLength(0);
        expect(document.querySelector('[role="listbox"]')?.textContent).toBe(
            '',
        );
        expect(document.body.textContent).not.toContain('索引在构建时生成');
    });

    it('lists matching articles as links, best hit first', async () => {
        await mount(true);
        await type('git');

        const found = options();
        expect(found).toHaveLength(1);
        expect(found[0]?.getAttribute('href')).toBe('/posts/git');
        expect(found[0]?.getAttribute('aria-selected')).toBe('true');
        expect(found[0]?.textContent).toContain('用 Git 写博客');
    });

    it('matches a single-letter prefix', async () => {
        await mount(true);
        await type('g');

        const found = options();
        expect(found).toHaveLength(1);
        expect(found[0]?.getAttribute('href')).toBe('/posts/git');
    });

    it('says so when nothing matches', async () => {
        await mount(true);
        await type('不存在的关键词组合');
        expect(options()).toHaveLength(0);
        expect(document.body.textContent).toContain('没有找到');
    });

    it('moves the highlight with the arrow keys, wrapping at both ends', async () => {
        await mount(true);
        await type('用'); // appears in both fixture entries
        expect(options().length).toBeGreaterThan(1);

        await press('ArrowDown');
        expect(options()[1]?.getAttribute('aria-selected')).toBe('true');
        expect(options()[0]?.getAttribute('aria-selected')).toBe('false');
        expect(input().getAttribute('aria-activedescendant')).toBe(
            'search-result-1',
        );

        await press('ArrowUp');
        await press('ArrowUp');
        const last = options().length - 1;
        expect(options()[last]?.getAttribute('aria-selected')).toBe('true');
    });

    it('opens the highlighted article on Enter', async () => {
        await mount(true);
        await type('git');
        await press('Enter');
        expect(push).toHaveBeenCalledWith('/posts/git');
    });

    it('does nothing on Enter when there is no result', async () => {
        await mount(true);
        await type('不存在的关键词组合');
        await press('Enter');
        expect(push).not.toHaveBeenCalled();
    });
});
