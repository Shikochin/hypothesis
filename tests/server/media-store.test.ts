import { describe, expect, it } from 'vitest';

import {
    buildMediaKey,
    isImageContentType,
    isMediaKey,
    mediaUrl,
    putImage,
} from '@/server/media/store';
import type { MediaBucket, MediaObject } from '@/server/media/types';

function fakeBucket(): MediaBucket & {
    stored: Map<string, { bytes: ArrayBuffer; type: string }>;
} {
    const stored = new Map<string, { bytes: ArrayBuffer; type: string }>();
    return {
        stored,
        async put(key, value, options) {
            stored.set(key, {
                bytes:
                    value instanceof ArrayBuffer ? value : new ArrayBuffer(0),
                type: options?.httpMetadata?.contentType ?? '',
            });
        },
        async get(key): Promise<MediaObject | null> {
            const entry = stored.get(key);
            if (!entry) return null;
            return {
                body: new Blob([entry.bytes]).stream(),
                size: entry.bytes.byteLength,
                httpMetadata: { contentType: entry.type },
            };
        },
        async delete(key) {
            stored.delete(key);
        },
    };
}

describe('media store', () => {
    it('accepts only the supported image types', () => {
        expect(isImageContentType('image/png')).toBe(true);
        expect(isImageContentType('image/webp')).toBe(true);
        expect(isImageContentType('image/svg+xml')).toBe(false);
        expect(isImageContentType('text/html')).toBe(false);
    });

    it('builds keys with a server-generated id and a date prefix', () => {
        const key = buildMediaKey(
            'image/png',
            new Date('2026-12-10T00:00:00.000Z'),
        );
        expect(key).toMatch(/^comments\/2026\/12\/[0-9a-f-]{36}\.png$/);
        expect(isMediaKey(key)).toBe(true);
    });

    it('rejects keys the upload route would never produce', () => {
        expect(isMediaKey('comments/2026/12/../../etc/passwd')).toBe(false);
        expect(isMediaKey('avatars/2026/12/abc.png')).toBe(false);
        expect(isMediaKey('comments/2026/12/abc.svg')).toBe(false);
    });

    it('stores the content type and returns the media url', async () => {
        const bucket = fakeBucket();
        const { key, url } = await putImage(bucket, {
            bytes: new ArrayBuffer(8),
            contentType: 'image/jpeg',
        });
        expect(url).toBe(mediaUrl(key));
        expect(bucket.stored.get(key)?.type).toBe('image/jpeg');
    });
});
