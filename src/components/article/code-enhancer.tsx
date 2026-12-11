'use client';

import { useEffect } from 'react';

/**
 * Adds behaviour to the build-time rendered code blocks without hydrating each
 * one: a single delegated listener handles every copy button Shiki produced.
 */
export function CodeEnhancer() {
    useEffect(() => {
        const scope = document;

        let resetTimer: number | undefined;

        async function onClick(event: Event) {
            const target = event.target as HTMLElement | null;
            const button =
                target?.closest<HTMLButtonElement>('[data-copy-code]');
            if (!button) return;

            const pre = button.closest('figure')?.querySelector('pre');
            const code = pre?.textContent ?? '';
            if (!code) return;

            try {
                if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(code);
                } else {
                    const textarea = document.createElement('textarea');
                    textarea.value = code;
                    textarea.style.position = 'fixed';
                    textarea.style.opacity = '0';
                    document.body.appendChild(textarea);
                    textarea.select();
                    document.execCommand('copy');
                    document.body.removeChild(textarea);
                }
                button.textContent = '已复制';
                button.dataset.copied = '';
                window.clearTimeout(resetTimer);
                resetTimer = window.setTimeout(() => {
                    button.textContent = '复制';
                    delete button.dataset.copied;
                }, 1600);
            } catch {
                button.textContent = '复制失败';
                window.clearTimeout(resetTimer);
                resetTimer = window.setTimeout(() => {
                    button.textContent = '复制';
                }, 1600);
            }
        }

        scope.addEventListener('click', onClick);
        return () => scope.removeEventListener('click', onClick);
    }, []);

    return null;
}
