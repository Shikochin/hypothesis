// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ArticleGallery } from '@/components/article/article-gallery';

/**
 * Article images stay server-rendered; the gallery delegates clicks on the
 * article container, so clicking any image opens the whole set as a slideshow.
 */

describe('ArticleGallery', () => {
    let root: Root | null = null;
    let container: HTMLElement;

    async function mount(): Promise<void> {
        await act(async () => {
            root = createRoot(container);
            root.render(
                <ArticleGallery>
                    <div className="article-prose">
                        <figure>
                            <img src="/images/one.png" alt="第一张" />
                            <figcaption>图一</figcaption>
                        </figure>
                        <figure>
                            <img src="/images/two.png" alt="第二张" />
                            <figcaption>图二</figcaption>
                        </figure>
                    </div>
                </ArticleGallery>,
            );
        });
    }

    function articleImage(index: number): HTMLImageElement {
        const image =
            container.querySelectorAll<HTMLImageElement>('img')[index];
        if (!image) throw new Error('article image not rendered');
        return image;
    }

    function dialog(): HTMLElement | null {
        return document.querySelector<HTMLElement>('[role="dialog"]');
    }

    function dialogImage(): HTMLImageElement | null {
        return dialog()?.querySelector<HTMLImageElement>('img') ?? null;
    }

    function dialogImageSrc(): string {
        return dialogImage()?.getAttribute('src') ?? '';
    }

    async function click(element: Element): Promise<void> {
        await act(async () => {
            element.dispatchEvent(
                new MouseEvent('click', { bubbles: true, cancelable: true }),
            );
        });
    }

    async function openFirstImage(): Promise<void> {
        expect(dialog()).toBeNull();
        await click(articleImage(0));
        await vi.waitFor(() => expect(dialog()).not.toBeNull());
    }

    beforeEach(() => {
        Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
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

    it('opens the clicked image and pages through the rest', async () => {
        await mount();
        await openFirstImage();

        const content = dialog();
        expect(content).not.toBeNull();
        expect(dialogImageSrc()).toMatch(/\/images\/one\.png$/);
        expect(content?.textContent).toContain('图一');
        expect(content?.textContent).toContain('1 / 2');

        const next = content?.querySelector<HTMLButtonElement>(
            'button[aria-label="下一张"]',
        );
        expect(next).not.toBeNull();
        await click(next!);

        expect(dialogImageSrc()).toMatch(/\/images\/two\.png$/);
        expect(content?.textContent).toContain('图二');
        expect(content?.textContent).toContain('2 / 2');
    });

    it('steps with the arrow keys and wraps around', async () => {
        await mount();
        await openFirstImage();
        const content = dialog();
        expect(content).not.toBeNull();

        await act(async () => {
            content!.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'ArrowLeft',
                    bubbles: true,
                    cancelable: true,
                }),
            );
        });
        expect(dialogImageSrc()).toMatch(/\/images\/two\.png$/);

        await act(async () => {
            content!.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'ArrowRight',
                    bubbles: true,
                    cancelable: true,
                }),
            );
        });
        expect(dialogImageSrc()).toMatch(/\/images\/one\.png$/);
    });

    it('closes from the close button', async () => {
        await mount();
        await openFirstImage();

        const close = dialog()?.querySelector<HTMLButtonElement>(
            'button[aria-label="关闭图片预览"]',
        );
        expect(close).not.toBeNull();
        await click(close!);

        expect(dialog()).toBeNull();
    });
});
