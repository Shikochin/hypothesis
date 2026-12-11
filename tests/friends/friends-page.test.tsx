// @vitest-environment jsdom
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import FriendsPage from '@/app/(site)/friends/page';

/**
 * `/friends` explains how to apply and hosts the same comment section as an
 * article, keyed by the `page:friends` slug.
 */
describe('friends page', () => {
    const html = renderToString(<FriendsPage />);

    it('shows the application prompt with the JSON template', () => {
        expect(html).toContain('申请友链');
        expect(html).toContain('Your Name');
        expect(html).toContain('https://your-site.com/avatar.png');
        expect(html).toContain('desc');
        expect(html).toContain('mailto:i@shikoch.in');
        // Same code-block chrome as the article pipeline: dots, language, copy.
        expect(html).toContain('code-block__header');
        expect(html).toContain('code-block__lang');
        expect(html).toContain('data-copy-code');
        expect(html).toContain(
            'class="shiki shiki-themes github-light github-dark"',
        );
    });

    it('renders the comment section for the page slug', () => {
        expect(html).toContain('id="comments"');
        expect(html).toContain('评论');
    });
});
