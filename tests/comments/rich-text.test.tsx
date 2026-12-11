// @vitest-environment jsdom
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { RichText } from '@/features/comments/lib/rich-text';

/**
 * Comments render as React elements, never as HTML: the tests pin both the
 * supported syntax and the fact that anything else stays literal text.
 */

describe('RichText', () => {
    it('renders inline markdown', () => {
        const html = renderToString(
            <RichText text={'**加粗** 和 *斜体* 以及 `代码` 和 ~~删除~~'} />,
        );
        expect(html).toContain('<strong');
        expect(html).toContain('<em');
        expect(html).toContain('<code');
        expect(html).toContain('<s>');
    });

    it('renders links with safe hrefs and keeps unsafe ones as text', () => {
        const safe = renderToString(
            <RichText text={'[示例](https://example.com/a)'} />,
        );
        expect(safe).toContain('href="https://example.com/a"');
        expect(safe).toContain('rel="nofollow noopener noreferrer"');

        const unsafe = renderToString(
            <RichText text={'[点我](javascript:alert(1))'} />,
        );
        expect(unsafe).not.toContain('<a ');
        expect(unsafe).toContain('javascript:alert(1)');
    });

    it('renders images from the media route and site assets only', () => {
        const media = renderToString(
            <RichText text={'![图](/api/media/comments/2026/12/abc.png)'} />,
        );
        expect(media).toContain('<img');
        expect(media).toContain('src="/api/media/comments/2026/12/abc.png"');

        const asset = renderToString(
            <RichText text={'![横幅](/images/banner.png)'} />,
        );
        expect(asset).toContain('src="/images/banner.png"');

        const external = renderToString(
            <RichText text={'![x](http://evil.test/a.png)'} />,
        );
        expect(external).not.toContain('<img');
        expect(external).toContain('evil.test');
    });

    it('renders quotes and lists as blocks', () => {
        const html = renderToString(
            <RichText text={'> 引用一句\n\n- 第一项\n- 第二项'} />,
        );
        expect(html).toContain('<blockquote');
        expect(html).toContain('<ul');
        expect(html).toContain('<li>第一项</li>');
    });

    it('never emits raw html from the comment body', () => {
        const html = renderToString(
            <RichText text={'<script>alert(1)</script>'} />,
        );
        expect(html).not.toContain('<script>');
        expect(html).toContain('&lt;script&gt;');
    });
});
