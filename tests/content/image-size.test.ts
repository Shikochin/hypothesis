import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadPortfolioConfig } from '../../scripts/lib/content';
import { readImageDimensions } from '../../scripts/lib/image-size';

/** PNG header carrying only what the reader inspects (signature + IHDR). */
function pngHeader(width: number, height: number): Buffer {
    const buffer = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(
        buffer,
        0,
    );
    buffer.writeUInt32BE(13, 8);
    buffer.write('IHDR', 12, 'latin1');
    buffer.writeUInt32BE(width, 16);
    buffer.writeUInt32BE(height, 20);
    return buffer;
}

/** Minimal WebP container with a VP8L (lossless) chunk. */
function webpLosslessHeader(width: number, height: number): Buffer {
    const buffer = Buffer.alloc(30);
    buffer.write('RIFF', 0, 'latin1');
    buffer.writeUInt32LE(22, 4);
    buffer.write('WEBP', 8, 'latin1');
    buffer.write('VP8L', 12, 'latin1');
    buffer.writeUInt32LE(10, 16);
    buffer[20] = 0x2f;
    buffer.writeUInt32LE(((height - 1) << 14) | (width - 1), 21);
    return buffer;
}

/** Minimal WebP container with a VP8X (extended) chunk. */
function webpExtendedHeader(width: number, height: number): Buffer {
    const buffer = Buffer.alloc(30);
    buffer.write('RIFF', 0, 'latin1');
    buffer.write('WEBP', 8, 'latin1');
    buffer.write('VP8X', 12, 'latin1');
    buffer.writeUInt32LE(10, 16);
    buffer.writeUIntLE(width - 1, 24, 3);
    buffer.writeUIntLE(height - 1, 27, 3);
    return buffer;
}

/** SOI, an APP0 segment, then an SOF0 frame header. */
function jpegHeader(width: number, height: number): Buffer {
    const app0 = Buffer.from([
        0xff,
        0xe0,
        0x00,
        0x10,
        ...Array<number>(14).fill(0),
    ]);
    const sof0 = Buffer.alloc(19);
    sof0.writeUInt16BE(0xffc0, 0);
    sof0.writeUInt16BE(17, 2);
    sof0[4] = 8;
    sof0.writeUInt16BE(height, 5);
    sof0.writeUInt16BE(width, 7);
    return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof0]);
}

describe('image header parsing', () => {
    it('reads PNG, GIF, JPEG and WebP dimensions', () => {
        expect(readImageDimensions(pngHeader(2023, 777))).toEqual({
            width: 2023,
            height: 777,
        });

        const gif = Buffer.alloc(13);
        gif.write('GIF89a', 0, 'latin1');
        gif.writeUInt16LE(640, 6);
        gif.writeUInt16LE(480, 8);
        expect(readImageDimensions(gif)).toEqual({ width: 640, height: 480 });

        expect(readImageDimensions(jpegHeader(800, 600))).toEqual({
            width: 800,
            height: 600,
        });
        expect(readImageDimensions(webpLosslessHeader(320, 200))).toEqual({
            width: 320,
            height: 200,
        });
        expect(readImageDimensions(webpExtendedHeader(1280, 720))).toEqual({
            width: 1280,
            height: 720,
        });
    });

    it('returns undefined for formats it cannot size', () => {
        expect(
            readImageDimensions(Buffer.from("<svg viewBox='0 0 10 10'></svg>")),
        ).toBeUndefined();
        expect(readImageDimensions(Buffer.from([0x00, 0x01]))).toBeUndefined();
        expect(readImageDimensions(Buffer.alloc(0))).toBeUndefined();
    });
});

describe('portfolio banner decoration', () => {
    let root: string;

    beforeEach(async () => {
        root = await mkdtemp(path.join(tmpdir(), 'hypothesis-banner-'));
        await mkdir(path.join(root, 'content', 'config'), { recursive: true });
        await mkdir(path.join(root, 'public', 'images'), { recursive: true });
    });

    afterEach(async () => {
        await rm(root, { recursive: true, force: true });
    });

    async function writePortfolio(banner: string) {
        await writeFile(
            path.join(root, 'content', 'config', 'portfolio.yaml'),
            `hero:\n  banner: "${banner}"\nstack: []\nprojects: []\n`,
            'utf8',
        );
    }

    it('adds the intrinsic size and a content hash for a site-local banner', async () => {
        await writeFile(
            path.join(root, 'public', 'images', 'banner.png'),
            pngHeader(2023, 777),
        );
        await writePortfolio('/images/banner.png');

        const portfolio = await loadPortfolioConfig(root);
        expect(portfolio.hero.bannerSize).toEqual({ width: 2023, height: 777 });
        expect(portfolio.hero.banner).toMatch(
            /^\/images\/banner\.png\?v=[0-9a-f]{10}$/,
        );
    });

    it('keeps the same version while the file is unchanged and changes it after a rewrite', async () => {
        await writeFile(
            path.join(root, 'public', 'images', 'banner.png'),
            pngHeader(2023, 777),
        );
        await writePortfolio('/images/banner.png');
        const first = (await loadPortfolioConfig(root)).hero.banner;

        expect((await loadPortfolioConfig(root)).hero.banner).toBe(first);

        await writeFile(
            path.join(root, 'public', 'images', 'banner.png'),
            pngHeader(1600, 900),
        );
        const second = (await loadPortfolioConfig(root)).hero.banner;
        expect(second).not.toBe(first);
    });

    it('leaves remote and unsupported banners untouched', async () => {
        await writePortfolio('https://cdn.example.com/banner.avif');
        const remote = await loadPortfolioConfig(root);
        expect(remote.hero.banner).toBe('https://cdn.example.com/banner.avif');
        expect(remote.hero.bannerSize).toBeUndefined();

        await writeFile(
            path.join(root, 'public', 'images', 'banner.avif'),
            Buffer.from('not an avif'),
        );
        await writePortfolio('/images/banner.avif');
        const unsupported = await loadPortfolioConfig(root);
        expect(unsupported.hero.banner).toBe('/images/banner.avif');
        expect(unsupported.hero.bannerSize).toBeUndefined();
    });

    it('warns instead of failing when the banner file is missing', async () => {
        await writePortfolio('/images/missing.png');
        const warnings: string[] = [];

        const portfolio = await loadPortfolioConfig(root, warnings);
        expect(portfolio.hero.banner).toBe('/images/missing.png');
        expect(portfolio.hero.bannerSize).toBeUndefined();
        expect(warnings.join('\n')).toContain(
            'hero.banner points at a missing file',
        );
    });

    it('does not read outside public/ when the banner escapes the directory', async () => {
        await writeFile(path.join(root, 'secret.png'), pngHeader(10, 10));
        await writePortfolio('/../secret.png');

        const portfolio = await loadPortfolioConfig(root);
        expect(portfolio.hero.bannerSize).toBeUndefined();
    });
});
