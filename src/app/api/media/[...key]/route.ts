/**
 * `GET /api/media/<key>` — serve an uploaded comment image from the media bucket.
 *
 * Keys are immutable, so the response is cached for a year. Only keys shaped
 * like the ones `POST /api/uploads` generates are served; anything else is a 404
 * and never reaches the bucket.
 */

import { getEnv } from '@/server/database/client';
import { getImage } from '@/server/media/store';
import type { MediaObject } from '@/server/media/types';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ key: string[] }> };

export async function GET(
    _request: Request,
    ctx: RouteContext,
): Promise<Response> {
    const { key } = await ctx.params;
    const object = await load(key.join('/'));
    if (object === null) return new Response('Not found', { status: 404 });

    const headers = new Headers({
        'Content-Type':
            object.httpMetadata?.contentType ?? 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
    });
    if (object.size > 0) headers.set('Content-Length', String(object.size));

    return new Response(object.body, { status: 200, headers });
}

async function load(key: string): Promise<MediaObject | null> {
    try {
        const env = await getEnv();
        if (!env.MEDIA) return null;
        return await getImage(env.MEDIA, key);
    } catch {
        return null;
    }
}
