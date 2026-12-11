/**
 * Image storage for comments.
 *
 * Keys are generated server-side (never taken from the request), and the media
 * route only serves keys that match the same shape, so a comment can never turn
 * into a proxy for arbitrary objects in the bucket.
 */

import { newId } from '@/server/api/http';
import type { MediaBucket } from '@/server/media/types';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const IMAGE_TYPES = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
} as const;

export type ImageContentType = keyof typeof IMAGE_TYPES;

export function isImageContentType(value: string): value is ImageContentType {
    return value in IMAGE_TYPES;
}

const KEY_PATTERN =
    /^comments\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(png|jpg|webp|gif|avif)$/;

export function isMediaKey(key: string): boolean {
    return KEY_PATTERN.test(key);
}

export function buildMediaKey(
    contentType: ImageContentType,
    now = new Date(),
): string {
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    return `comments/${year}/${month}/${newId()}.${IMAGE_TYPES[contentType]}`;
}

export async function putImage(
    bucket: MediaBucket,
    input: { bytes: ArrayBuffer; contentType: ImageContentType; now?: Date },
): Promise<{ key: string; url: string }> {
    const key = buildMediaKey(input.contentType, input.now);
    await bucket.put(key, input.bytes, {
        httpMetadata: { contentType: input.contentType },
    });
    return { key, url: mediaUrl(key) };
}

export function mediaUrl(key: string): string {
    return `/api/media/${key}`;
}

export async function getImage(
    bucket: MediaBucket,
    key: string,
): Promise<MediaObject | null> {
    if (!isMediaKey(key)) return null;
    return bucket.get(key);
}

type MediaObject = import('@/server/media/types').MediaObject;
