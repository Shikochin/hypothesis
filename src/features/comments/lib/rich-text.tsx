/**
 * Tiny Markdown subset for user-written comments.
 *
 * Rendered as React elements, never as HTML: no `dangerouslySetInnerHTML`, no
 * HTML passthrough, so `<script>` in a comment is just text. Supported:
 *
 *   **bold** · *italic* · `code` · ~~strike~~ · [link](https://…)
 *   ![alt](/api/media/…) · > quote · - list
 *
 * Links must be http(s) or same-origin paths; images must be same-origin media
 * routes or https URLs. Anything else renders as literal text.
 */

import { Fragment } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { cn } from '@/lib/utils';

const MEDIA_PREFIX = '/api/media/';

function safeLink(href: string): string | null {
    if (href.startsWith('/') && !href.startsWith('//')) return href;
    if (/^https?:\/\//i.test(href)) return href;
    return null;
}

function safeImageSource(src: string): string | null {
    if (src.startsWith(MEDIA_PREFIX)) return src;
    // Bundled site images, e.g. /images/banner.png.
    if (src.startsWith('/images/')) return src;
    if (/^https:\/\//i.test(src)) return src;
    return null;
}

const INLINE =
    /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|~~([^~]+)~~|\*([^*]+)\*/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
    const nodes: ReactNode[] = [];
    let last = 0;
    let index = 0;
    let match: RegExpExecArray | null;

    INLINE.lastIndex = 0;
    while ((match = INLINE.exec(text)) !== null) {
        if (match.index > last) nodes.push(text.slice(last, match.index));
        const [raw, alt, src, label, href, bold, code, strike, italic] = match;
        const key = `${keyPrefix}-${index}`;
        index += 1;

        if (src !== undefined) {
            const safe = safeImageSource(src);
            nodes.push(
                safe === null ? (
                    <Fragment key={key}>{raw}</Fragment>
                ) : (
                    <img
                        key={key}
                        src={safe}
                        alt={alt ?? ''}
                        loading="lazy"
                        decoding="async"
                        className="my-1 block max-h-80 w-auto max-w-full rounded-lg border border-line"
                    />
                ),
            );
        } else if (href !== undefined) {
            const safe = safeLink(href);
            nodes.push(
                safe === null ? (
                    <Fragment key={key}>{raw}</Fragment>
                ) : (
                    <a
                        key={key}
                        href={safe}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        className="text-accent underline underline-offset-2"
                    >
                        {label}
                    </a>
                ),
            );
        } else if (bold !== undefined) {
            nodes.push(
                <strong key={key} className="font-semibold text-fg">
                    {bold}
                </strong>,
            );
        } else if (code !== undefined) {
            nodes.push(
                <code
                    key={key}
                    className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.85em]"
                >
                    {code}
                </code>,
            );
        } else if (strike !== undefined) {
            nodes.push(<s key={key}>{strike}</s>);
        } else if (italic !== undefined) {
            nodes.push(<em key={key}>{italic}</em>);
        }

        last = match.index + raw.length;
    }

    if (last < text.length) nodes.push(text.slice(last));
    return nodes;
}

type Block =
    | { kind: 'paragraph'; lines: string[] }
    | { kind: 'quote'; lines: string[] }
    | { kind: 'list'; lines: string[] };

function parseBlocks(text: string): Block[] {
    const blocks: Block[] = [];
    let paragraph: string[] = [];
    let quote: string[] = [];
    let list: string[] = [];

    const flush = () => {
        if (paragraph.length > 0)
            blocks.push({ kind: 'paragraph', lines: paragraph });
        if (quote.length > 0) blocks.push({ kind: 'quote', lines: quote });
        if (list.length > 0) blocks.push({ kind: 'list', lines: list });
        paragraph = [];
        quote = [];
        list = [];
    };

    for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
        const trimmed = line.trim();
        if (trimmed === '') {
            flush();
            continue;
        }
        const quoted = /^>\s?(.*)$/.exec(trimmed);
        const item = /^[-*]\s+(.*)$/.exec(trimmed);
        if (quoted !== null) {
            if (paragraph.length > 0 || list.length > 0) flush();
            quote.push(quoted[1] ?? '');
        } else if (item !== null) {
            if (paragraph.length > 0 || quote.length > 0) flush();
            list.push(item[1] ?? '');
        } else {
            if (quote.length > 0 || list.length > 0) flush();
            paragraph.push(trimmed);
        }
    }
    flush();

    return blocks;
}

export type RichTextProps = {
    text: string;
    className?: string;
    title?: string;
};

/** Render a comment body. Plain text keeps its line breaks. */
export function RichText({
    text,
    className,
    title,
}: RichTextProps): ReactElement {
    const blocks = parseBlocks(text);

    return (
        <div
            className={cn('break-words text-sm leading-relaxed', className)}
            title={title}
        >
            {blocks.map((block, blockIndex) => {
                const key = `block-${blockIndex}`;
                if (block.kind === 'quote') {
                    return (
                        <blockquote
                            key={key}
                            className="my-2 border-l-2 border-accent/60 bg-accent-soft/20 px-3 py-1.5 text-fg-muted"
                        >
                            {renderInline(block.lines.join(' '), key)}
                        </blockquote>
                    );
                }
                if (block.kind === 'list') {
                    return (
                        <ul key={key} className="my-2 list-disc space-y-1 pl-5">
                            {block.lines.map((line, lineIndex) => (
                                <li key={`${key}-${lineIndex}`}>
                                    {renderInline(line, `${key}-${lineIndex}`)}
                                </li>
                            ))}
                        </ul>
                    );
                }
                return (
                    <p key={key} className="mt-1">
                        {renderInline(block.lines.join(' '), key)}
                    </p>
                );
            })}
        </div>
    );
}
