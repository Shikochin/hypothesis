/**
 * Minimal structural types for the R2 subset this project uses.
 *
 * Same reasoning as `src/server/database/d1.ts`: declare only what we call, so
 * the DOM lib and the Worker globals never collide and tests can swap in a fake
 * bucket.
 */

export type MediaHttpMetadata = {
    contentType?: string;
};

export type MediaObject = {
    body: ReadableStream;
    size: number;
    httpMetadata?: MediaHttpMetadata;
};

export interface MediaBucket {
    put(
        key: string,
        value: ReadableStream | ArrayBuffer,
        options?: { httpMetadata?: MediaHttpMetadata },
    ): Promise<unknown>;
    get(key: string): Promise<MediaObject | null>;
    delete(key: string): Promise<void>;
}
