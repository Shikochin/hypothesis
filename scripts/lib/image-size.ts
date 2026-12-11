/**
 * Intrinsic image dimensions read straight from file headers.
 *
 * The home banner is rendered at its own aspect ratio, so the content build has
 * to know how tall the box is before the browser decodes the file: an image
 * without `width`/`height` reserves no space, and engines (Safari in
 * particular) size the frame from placeholder heuristics until the bytes land.
 * Reading the header here keeps those attributes accurate while `sharp` stays a
 * dev-only dependency of `scripts/generate-assets.ts`.
 *
 * Only the formats a site asset is likely to use are recognised (PNG, JPEG,
 * WebP, GIF). Anything else — AVIF, SVG, a remote URL — is left unsized and
 * falls back to the plain `width: 100%; height: auto` rendering.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export type ImageDimensions = { width: number; height: number };

export type ImageMeta = ImageDimensions & {
    /** Short content hash, used to bust caches when the file is replaced. */
    version: string;
};

const PNG_SIGNATURE = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

/** JPEG start-of-frame markers carry the frame size; the others do not. */
function isJpegStartOfFrame(marker: number): boolean {
    return (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
    );
}

function jpegDimensions(buffer: Buffer): ImageDimensions | undefined {
    let offset = 2;
    while (offset + 4 <= buffer.length) {
        if (buffer[offset] !== 0xff) {
            offset += 1;
            continue;
        }
        const marker = buffer[offset + 1];
        if (marker === undefined) return undefined;
        // Fill bytes and standalone markers carry no payload.
        if (marker === 0xff) {
            offset += 1;
            continue;
        }
        if (
            marker === 0x01 ||
            marker === 0xd8 ||
            marker === 0xd9 ||
            (marker >= 0xd0 && marker <= 0xd7)
        ) {
            offset += 2;
            continue;
        }
        const length = buffer.readUInt16BE(offset + 2);
        if (length < 2) return undefined;
        if (isJpegStartOfFrame(marker)) {
            if (offset + 9 > buffer.length) return undefined;
            return {
                width: buffer.readUInt16BE(offset + 7),
                height: buffer.readUInt16BE(offset + 5),
            };
        }
        offset += 2 + length;
    }
    return undefined;
}

function webpDimensions(buffer: Buffer): ImageDimensions | undefined {
    if (buffer.length < 30 || buffer.toString('latin1', 8, 12) !== 'WEBP')
        return undefined;
    const chunk = buffer.toString('latin1', 12, 16);

    // Extended format: canvas size as 24-bit little-endian minus one.
    if (chunk === 'VP8X') {
        return {
            width: buffer.readUIntLE(24, 3) + 1,
            height: buffer.readUIntLE(27, 3) + 1,
        };
    }

    // Lossless: 14 bits each, after the 0x2f signature byte.
    if (chunk === 'VP8L' && buffer[20] === 0x2f) {
        const bits = buffer.readUInt32LE(21);
        return {
            width: (bits & 0x3fff) + 1,
            height: ((bits >> 14) & 0x3fff) + 1,
        };
    }

    // Lossy: three-byte start code, then 14-bit width and height.
    if (
        chunk === 'VP8 ' &&
        buffer[23] === 0x9d &&
        buffer[24] === 0x01 &&
        buffer[25] === 0x2a
    ) {
        return {
            width: buffer.readUInt16LE(26) & 0x3fff,
            height: buffer.readUInt16LE(28) & 0x3fff,
        };
    }

    return undefined;
}

/**
 * Dimensions from an image buffer, or `undefined` when the format is not one we
 * parse. Pure and synchronous so it can be unit tested with header fixtures.
 */
export function readImageDimensions(
    buffer: Buffer,
): ImageDimensions | undefined {
    if (buffer.length >= 24 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
        // IHDR is always the first chunk: signature, 4-byte length, then the type.
        if (buffer.toString('latin1', 12, 16) !== 'IHDR') return undefined;
        const width = buffer.readUInt32BE(16);
        const height = buffer.readUInt32BE(20);
        return width > 0 && height > 0 ? { width, height } : undefined;
    }

    if (buffer.length >= 10 && buffer.toString('latin1', 0, 3) === 'GIF') {
        const width = buffer.readUInt16LE(6);
        const height = buffer.readUInt16LE(8);
        return width > 0 && height > 0 ? { width, height } : undefined;
    }

    if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
        return jpegDimensions(buffer);
    }

    if (buffer.length >= 16 && buffer.toString('latin1', 0, 4) === 'RIFF') {
        return webpDimensions(buffer);
    }

    return undefined;
}

/** Dimensions plus a short content hash for one image file. */
export async function inspectImageFile(
    file: string,
): Promise<ImageMeta | undefined> {
    const buffer = await readFile(file);
    const dimensions = readImageDimensions(buffer);
    if (!dimensions) return undefined;
    return {
        ...dimensions,
        version: createHash('sha256').update(buffer).digest('hex').slice(0, 10),
    };
}
