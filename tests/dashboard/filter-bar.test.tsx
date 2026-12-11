// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    FilterBar,
    type FilterField,
} from '@/features/dashboard/components/filter-bar';

/**
 * The filter bar has no submit button: a select applies at once, a search field
 * applies once typing has paused for the debounce, and a burst of keystrokes
 * collapses into a single navigation.
 */

const replace = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace }),
}));

const FIELDS: FilterField[] = [
    {
        kind: 'select',
        name: 'status',
        label: '状态',
        value: '',
        placeholder: '全部状态',
        options: [
            { value: 'active', label: '正常' },
            { value: 'hidden', label: '已隐藏' },
        ],
    },
    {
        kind: 'search',
        name: 'query',
        label: '搜索',
        value: '',
        placeholder: '选中文本',
    },
];

function setNativeValue(
    element: HTMLInputElement | HTMLSelectElement,
    value: string,
): void {
    const prototype =
        element instanceof HTMLSelectElement
            ? HTMLSelectElement.prototype
            : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    setter?.call(element, value);
    element.dispatchEvent(
        new Event(element instanceof HTMLSelectElement ? 'change' : 'input', {
            bubbles: true,
        }),
    );
}

describe('FilterBar', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    async function mount(
        fields: FilterField[] = FIELDS,
        props: { resetLabel?: string | null } = {},
    ): Promise<void> {
        await act(async () => {
            root = createRoot(container);
            root.render(
                <FilterBar
                    basePath="/admin/annotations"
                    fields={fields}
                    {...props}
                />,
            );
        });
    }

    function input(): HTMLInputElement {
        const found = container.querySelector<HTMLInputElement>(
            'input[type="search"]',
        );
        if (found === null) throw new Error('search input not rendered');
        return found;
    }

    function select(): HTMLSelectElement {
        const found = container.querySelector<HTMLSelectElement>('select');
        if (found === null) throw new Error('select not rendered');
        return found;
    }

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        replace.mockClear();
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

    it('renders no submit button', async () => {
        await mount();
        expect(container.querySelector('button[type="submit"]')).toBeNull();
        expect(container.querySelector('form')?.getAttribute('method')).toBe(
            'get',
        );
    });

    it('applies a select as soon as it changes, keeping the search text', async () => {
        await mount();
        await act(async () => {
            setNativeValue(input(), '夜猫');
            await new Promise((resolve) => setTimeout(resolve, 80));
        });
        replace.mockClear();

        await act(async () => {
            setNativeValue(select(), 'hidden');
        });

        expect(replace).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenCalledWith(
            '/admin/annotations?status=hidden&query=%E5%A4%9C%E7%8C%AB',
            {
                scroll: false,
            },
        );
    });

    it('navigates once for a burst of keystrokes, after the debounce', async () => {
        await mount();

        await act(async () => {
            setNativeValue(input(), '夜');
            await new Promise((resolve) => setTimeout(resolve, 20));
            setNativeValue(input(), '夜猫');
            await new Promise((resolve) => setTimeout(resolve, 20));
            expect(replace).not.toHaveBeenCalled();
            setNativeValue(input(), '夜猫子');
            await new Promise((resolve) => setTimeout(resolve, 80));
        });

        expect(replace).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenCalledWith(
            '/admin/annotations?query=%E5%A4%9C%E7%8C%AB%E5%AD%90',
            {
                scroll: false,
            },
        );
    });

    it('returns to the bare route when the search is emptied', async () => {
        await mount(
            [{ kind: 'search', name: 'query', label: '搜索', value: 'owl' }],
            {
                resetLabel: null,
            },
        );

        await act(async () => {
            setNativeValue(input(), '   ');
            await new Promise((resolve) => setTimeout(resolve, 80));
        });

        expect(replace).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenCalledWith('/admin/annotations', {
            scroll: false,
        });
    });

    it('waits for an IME composition to end before searching', async () => {
        await mount();

        await act(async () => {
            input().dispatchEvent(
                new Event('compositionstart', { bubbles: true }),
            );
            setNativeValue(input(), 'yemaozi');
            await new Promise((resolve) => setTimeout(resolve, 120));
        });
        expect(replace).not.toHaveBeenCalled();

        await act(async () => {
            input().dispatchEvent(
                new Event('compositionend', { bubbles: true }),
            );
            await new Promise((resolve) => setTimeout(resolve, 80));
        });
        expect(replace).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenCalledWith(
            '/admin/annotations?query=yemaozi',
            { scroll: false },
        );
    });

    it('keeps what the user is typing when a stale response arrives', async () => {
        await mount();
        input().focus();

        await act(async () => {
            setNativeValue(input(), '夜猫');
            await new Promise((resolve) => setTimeout(resolve, 80));
        });
        // The server answered the first request with the (still empty) URL value.
        await act(async () => {
            root?.render(
                <FilterBar basePath="/admin/annotations" fields={FIELDS} />,
            );
        });
        expect(input().value).toBe('夜猫');

        // Leaving the field lets the next server render win again.
        input().blur();
        await act(async () => {
            root?.render(
                <FilterBar
                    basePath="/admin/annotations"
                    fields={[
                        FIELDS[0]!,
                        {
                            kind: 'search',
                            name: 'query',
                            label: '搜索',
                            value: '林读',
                        },
                    ]}
                />,
            );
        });
        expect(input().value).toBe('林读');
    });

    it('clears every field from the reset control', async () => {
        await mount([
            { ...FIELDS[0]!, value: 'hidden' },
            { ...FIELDS[1]!, value: 'owl' },
        ]);

        const reset = container.querySelector('button');
        expect(reset?.textContent).toBe('重置');
        await act(async () => {
            reset?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });

        expect(replace).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenCalledWith('/admin/annotations', {
            scroll: false,
        });
        expect(select().value).toBe('');
        expect(input().value).toBe('');
    });

    it('omits the reset control when the bar is only a search field', async () => {
        await mount([FIELDS[1]!], { resetLabel: null });
        expect(container.querySelector('button')).toBeNull();
    });
});
