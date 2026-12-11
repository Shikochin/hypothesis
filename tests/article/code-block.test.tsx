// @vitest-environment jsdom
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CodeBlock, tokenizeJson } from '@/components/article/code-block';

const TEMPLATE = `{
  "name": "Your Name",
  "url": "https://your-site.com",
  "desc": "A short description of your site."
}`;

describe('CodeBlock', () => {
    it('uses the same chrome as the article code blocks', () => {
        const html = renderToString(
            <CodeBlock code={TEMPLATE} language="json" />,
        );
        expect(html).toContain('class="code-block"');
        expect(html).toContain('data-language="json"');
        expect(html).toContain('code-block__dots');
        expect(html).toContain('code-block__lang');
        expect(html).toContain('data-copy-code=""');
        expect(html).toContain(
            'class="shiki shiki-themes github-light github-dark"',
        );
    });

    it('colours keys, strings and punctuation with the article palette', () => {
        const html = renderToString(
            <CodeBlock code={TEMPLATE} language="json" />,
        );
        // Property name -> github-light blue.
        expect(html).toContain('--shiki-light:#005CC5');
        // String value -> github-light navy.
        expect(html).toContain('--shiki-light:#032F62');
        expect(html).toContain('--shiki-dark:#79B8FF');
    });

    it('tokenises without losing text', () => {
        const tokens = tokenizeJson(TEMPLATE);
        expect(tokens.map((token) => token.text).join('')).toBe(TEMPLATE);
        expect(tokens.find((token) => token.text === '"name"')?.kind).toBe(
            'key',
        );
        expect(tokens.find((token) => token.text === '"Your Name"')?.kind).toBe(
            'string',
        );
        expect(tokens.some((token) => token.kind === 'number')).toBe(false);
    });

    it('falls back to plain text for other languages', () => {
        const html = renderToString(
            <CodeBlock code="const a = 1;" language="ts" />,
        );
        expect(html).toContain('const a = 1;');
        expect(html).not.toContain('--shiki-light:#005CC5');
    });
});
