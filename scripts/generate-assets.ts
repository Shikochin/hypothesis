#!/usr/bin/env tsx
/**
 * Regenerate derived raster assets from their SVG sources.
 *
 *   pnpm assets:build
 *
 * Only needed when an SVG source under `public/images/` changes; the generated
 * PNG/WebP files are committed so the build does not depend on sharp.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

const root = process.cwd();

type Job = {
  source: string;
  target: string;
  width: number;
  format: "png" | "webp";
};

const jobs: Job[] = [
  // Social preview images must be raster: most platforms ignore SVG.
  { source: "public/images/og-default.svg", target: "public/images/og-default.png", width: 1200, format: "png" },
  { source: "public/images/video-poster.svg", target: "public/images/video-poster.webp", width: 960, format: "webp" },
  // Home screen / PWA icons.
  { source: "public/images/avatar.svg", target: "public/icons/icon-192.png", width: 192, format: "png" },
  { source: "public/images/avatar.svg", target: "public/icons/icon-512.png", width: 512, format: "png" },
];

for (const job of jobs) {
  const input = await readFile(path.join(root, job.source));
  const pipeline = sharp(input, { density: 192 }).resize({ width: job.width });
  const output =
    job.format === "png"
      ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
      : await pipeline.webp({ quality: 84 }).toBuffer();
  await sharp(output).toFile(path.join(root, job.target));
  console.log(`✓ ${job.target} (${Math.round(output.byteLength / 1024)} kB)`);
}
