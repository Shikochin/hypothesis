// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeToggle } from '@/components/layout/theme-toggle';

/**
 * The theme switch cycles light → dark → system. When the resolved colour
 * scheme flips it starts a View Transition and reveals the new snapshot with a
 * circle expanding from the button; browsers without the API, and users who
 * prefer reduced motion, switch instantly.
 */

type AnimationMock = ReturnType<typeof vi.fn>;

describe('ThemeToggle', () => {
    let root: Root | null = null;
    let container: HTMLElement;
    let animate: AnimationMock;
    let startViewTransition: ReturnType<typeof vi.fn>;
    let darkScheme = false;
    let reducedMotion = false;

    function media(query: string) {
        const matches = query.includes('prefers-color-scheme')
            ? darkScheme
            : query.includes('prefers-reduced-motion')
              ? reducedMotion
              : false;
        return {
            matches,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        };
    }

    async function mount(): Promise<void> {
        await act(async () => {
            root = createRoot(container);
            root.render(<ThemeToggle />);
        });
    }

    function button(): HTMLButtonElement {
        const found = container.querySelector('button');
        if (found === null) throw new Error('theme button not rendered');
        return found;
    }

    async function click(): Promise<void> {
        await act(async () => {
            button().click();
        });
    }

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
        darkScheme = false;
        reducedMotion = false;
        vi.stubGlobal('matchMedia', vi.fn(media));
        localStorage.setItem('theme', 'light');
        document.documentElement.classList.remove('dark');
        document.documentElement.style.colorScheme = '';

        animate = vi.fn(() => ({ finished: Promise.resolve() }));
        Object.defineProperty(document.documentElement, 'animate', {
            configurable: true,
            value: animate,
        });
        startViewTransition = vi.fn((callback: () => void) => {
            callback();
            return { ready: Promise.resolve(), finished: Promise.resolve() };
        });
        Object.defineProperty(document, 'startViewTransition', {
            configurable: true,
            value: startViewTransition,
        });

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
        localStorage.clear();
        Reflect.deleteProperty(document, 'startViewTransition');
        Reflect.deleteProperty(document.documentElement, 'animate');
        vi.unstubAllGlobals();
        document.body.innerHTML = '';
    });

    it('reveals the new theme with a circle expanding from the button', async () => {
        await mount();
        await click();

        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(startViewTransition).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(1));

        expect(animate).toHaveBeenCalledWith(
            {
                clipPath: [
                    expect.stringContaining('circle(0px at'),
                    expect.stringContaining('circle('),
                ],
            },
            expect.objectContaining({
                duration: 520,
                pseudoElement: '::view-transition-new(root)',
            }),
        );
    });

    it('switches instantly when the browser has no View Transitions', async () => {
        Reflect.deleteProperty(document, 'startViewTransition');

        await mount();
        await click();

        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(startViewTransition).not.toHaveBeenCalled();
        expect(animate).not.toHaveBeenCalled();
    });

    it('switches instantly when reduced motion is requested', async () => {
        reducedMotion = true;

        await mount();
        await click();

        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(startViewTransition).not.toHaveBeenCalled();
        expect(animate).not.toHaveBeenCalled();
    });

    it('does not animate when the resolved scheme does not change', async () => {
        // Dark system preference, cycling from dark to "system" keeps dark.
        darkScheme = true;
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');

        await mount();
        await click();

        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(startViewTransition).not.toHaveBeenCalled();
    });
});
