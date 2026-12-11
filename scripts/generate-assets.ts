#!/usr/bin/env tsx
/**
 * Regenerate derived raster assets from their SVG sources.
 *
 *   pnpm assets:build
 *
 * Only needed when a source under `public/images/` changes; the generated
 * PNG/WebP/ICO files are committed so the build does not depend on sharp.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

const root = process.cwd();

type Job = {
    source: string;
    target: string;
    width: number;
    format: 'png' | 'webp';
};

const jobs: Job[] = [
    // Social preview images must be raster: most platforms ignore SVG.
    {
        source: 'public/images/og-default.svg',
        target: 'public/images/og-default.png',
        width: 1200,
        format: 'png',
    },
];

// Favicons are cut from one photograph so every size stays in sync.
const ICON_SOURCE = 'public/images/favicon-source.png';

const iconJobs: Job[] = [
    {
        source: ICON_SOURCE,
        target: 'public/icons/icon-192.png',
        width: 192,
        format: 'png',
    },
    {
        source: ICON_SOURCE,
        target: 'public/icons/icon-512.png',
        width: 512,
        format: 'png',
    },
    {
        source: ICON_SOURCE,
        target: 'public/icons/apple-touch-icon.png',
        width: 180,
        format: 'png',
    },
];

/** Pack PNGs into an ICO container; every browser in use accepts PNG entries. */
function packIco(images: { size: number; data: Buffer }[]): Buffer {
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0); // reserved
    header.writeUInt16LE(1, 2); // 1 = icon
    header.writeUInt16LE(images.length, 4);

    let offset = 6 + images.length * 16;
    const entries = images.map(({ size, data }) => {
        const entry = Buffer.alloc(16);
        entry.writeUInt8(size >= 256 ? 0 : size, 0); // width, 0 means 256
        entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
        entry.writeUInt8(0, 2); // palette size
        entry.writeUInt8(0, 3); // reserved
        entry.writeUInt16LE(1, 4); // color planes
        entry.writeUInt16LE(32, 6); // bits per pixel
        entry.writeUInt32LE(data.byteLength, 8);
        entry.writeUInt32LE(offset, 12);
        offset += data.byteLength;
        return entry;
    });

    return Buffer.concat([
        header,
        ...entries,
        ...images.map((image) => image.data),
    ]);
}

for (const job of jobs) {
    const input = await readFile(path.join(root, job.source));
    const pipeline = sharp(input, { density: 192 }).resize({
        width: job.width,
    });
    const output =
        job.format === 'png'
            ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
            : await pipeline.webp({ quality: 84 }).toBuffer();
    await sharp(output).toFile(path.join(root, job.target));
    console.log(`✓ ${job.target} (${Math.round(output.byteLength / 1024)} kB)`);
}

for (const job of iconJobs) {
    const input = await readFile(path.join(root, job.source));
    const output = await sharp(input)
        .resize({
            width: job.width,
            height: job.width,
            fit: 'cover',
            withoutEnlargement: true,
        })
        // The source is a grainy photograph; a 256-colour palette keeps icons small
        // with no visible banding at these sizes.
        .png({ compressionLevel: 9, palette: true, quality: 92, effort: 8 })
        .toBuffer();
    await writeFile(path.join(root, job.target), output);
    console.log(`✓ ${job.target} (${Math.round(output.byteLength / 1024)} kB)`);
}

const iconPngs = await Promise.all(
    [16, 32, 48].map(async (size) => ({
        size,
        data: await sharp(path.join(root, ICON_SOURCE))
            .resize({ width: size, height: size })
            .png()
            .toBuffer(),
    })),
);
const ico = packIco(iconPngs);
await writeFile(path.join(root, 'public/favicon.ico'), ico);
console.log(`✓ public/favicon.ico (${Math.round(ico.byteLength / 1024)} kB)`);
