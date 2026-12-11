import { describe, expect, it } from 'vitest';

import { friendsSchema } from '@/content/schema';

/** The JSON shown in the `/friends` application prompt must validate as-is. */
describe('friends schema', () => {
    it('accepts the application template with `desc`', () => {
        const parsed = friendsSchema.safeParse([
            {
                name: 'Your Name',
                url: 'https://your-site.com',
                avatar: 'https://your-site.com/avatar.png',
                desc: 'A short description of your site.',
            },
        ]);
        expect(parsed.success).toBe(true);
        if (!parsed.success) return;
        expect(parsed.data[0]).toMatchObject({
            name: 'Your Name',
            description: 'A short description of your site.',
            url: 'https://your-site.com',
        });
    });

    it('prefers description when both keys are present', () => {
        const parsed = friendsSchema.safeParse([
            {
                name: 'A',
                url: 'https://a.dev',
                description: 'long form',
                desc: 'short',
            },
        ]);
        expect(parsed.success).toBe(true);
        if (parsed.success)
            expect(parsed.data[0]?.description).toBe('long form');
    });

    it('defaults a missing description to an empty string', () => {
        const parsed = friendsSchema.safeParse([
            { name: 'A', url: 'https://a.dev' },
        ]);
        expect(parsed.success).toBe(true);
        if (parsed.success) expect(parsed.data[0]?.description).toBe('');
    });

    it('still rejects unknown keys, bad urls and duplicate urls', () => {
        expect(
            friendsSchema.safeParse([
                { name: 'A', url: 'https://a.dev', promo: 'spam' },
            ]).success,
        ).toBe(false);
        expect(
            friendsSchema.safeParse([{ name: 'A', url: 'ftp://a.dev' }])
                .success,
        ).toBe(false);
        expect(
            friendsSchema.safeParse([
                { name: 'A', url: 'https://a.dev' },
                { name: 'B', url: 'https://a.dev' },
            ]).success,
        ).toBe(false);
    });
});
