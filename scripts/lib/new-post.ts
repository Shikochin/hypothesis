import { access } from 'node:fs/promises';
import path from 'node:path';

import { slugSchema } from '@/content/schema';

export const DEFAULT_TITLE = '无标题文章';
export const DEFAULT_DESCRIPTION = '在这里写一句话摘要。';

/** Local calendar date in the format frontmatter expects (`YYYY-MM-DD`). */
export function todayStamp(now: Date = new Date()): string {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/** File-name slug for a frontmatter date: `2026-12-10` → `20261210`. */
export function dateSlug(date: string): string {
    return date.replace(/-/g, '');
}

export function isValidSlug(value: string): boolean {
    return slugSchema.safeParse(value).success;
}

/** Frontmatter and body of a new article, ready to write to disk. */
export function renderPost(options: {
    title: string;
    description: string;
    date: string;
    draft: boolean;
}): string {
    return `---
title: ${JSON.stringify(options.title)}
description: ${JSON.stringify(options.description)}
date: "${options.date}"
tags: []
draft: ${options.draft}
---

在这里开始写正文。
`;
}

async function fileExists(file: string): Promise<boolean> {
    try {
        await access(file);
        return true;
    } catch {
        return false;
    }
}

/** `20261210`, then `20261210-2`, … when the date slug is taken. */
export async function uniqueSlug(dir: string, base: string): Promise<string> {
    let candidate = base;
    let suffix = 2;
    while (await fileExists(path.join(dir, `${candidate}.mdx`))) {
        candidate = `${base}-${suffix}`;
        suffix += 1;
    }
    return candidate;
}
