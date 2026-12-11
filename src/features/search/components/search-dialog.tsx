'use client';

import { ArrowRightIcon, CornerDownLeftIcon, SearchIcon } from 'lucide-react';
import Link from '@/components/layout/link';
import { useRouter } from 'next/navigation';
import {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { searchIndex } from '@/content/search';
import {
    highlightSegments,
    prepareEntries,
    search,
} from '@/features/search/lib/tokenize';
import { cn } from '@/lib/utils';

/** How many hits the list shows at once. */
const VISIBLE_RESULTS = 8;

function Highlighted({ text, query }: { text: string; query: string }) {
    const segments = highlightSegments(text, query);
    return (
        <>
            {segments.map((segment, at) =>
                segment.hit ? (
                    <mark
                        key={`${at}-${segment.text}`}
                        className="rounded-[3px] bg-warning-soft px-0.5 text-fg"
                    >
                        {segment.text}
                    </mark>
                ) : (
                    <span key={`${at}-${segment.text}`}>{segment.text}</span>
                ),
            )}
        </>
    );
}

/**
 * Search as a dialog over the current page instead of a page of its own.
 *
 * The index is the build-time one, so everything stays in the browser: no
 * request, no route change while typing. ⌘K / Ctrl+K opens it, ↑/↓ move the
 * highlight, Enter opens the highlighted article, Esc closes.
 */
export function SearchDialog({
    open,
    onOpenChange,
    onCloseAutoFocus,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onCloseAutoFocus?: (event: Event) => void;
}) {
    const router = useRouter();
    const inputRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState('');
    const [highlighted, setHighlighted] = useState(0);
    const deferredQuery = useDeferredValue(query);

    const prepared = useMemo(() => prepareEntries(searchIndex.entries), []);
    const results = useMemo(
        () => search(prepared, deferredQuery).slice(0, VISIBLE_RESULTS),
        [prepared, deferredQuery],
    );
    const hasQuery = deferredQuery.trim().length > 0;

    // A new query starts at the best hit again.
    useEffect(() => {
        setHighlighted(0);
    }, [deferredQuery]);

    // Radix moves focus into the dialog; put it in the field instead.
    useEffect(() => {
        if (open) inputRef.current?.focus();
    }, [open]);

    const close = useCallback(() => onOpenChange(false), [onOpenChange]);

    function openResult(position: number) {
        const result = results[position];
        if (!result) return;
        close();
        router.push(`/posts/${result.entry.slug}`);
    }

    function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setHighlighted((current) =>
                results.length === 0 ? 0 : (current + 1) % results.length,
            );
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setHighlighted((current) =>
                results.length === 0
                    ? 0
                    : (current - 1 + results.length) % results.length,
            );
        } else if (event.key === 'Enter') {
            event.preventDefault();
            openResult(highlighted);
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                showCloseButton={false}
                onCloseAutoFocus={onCloseAutoFocus}
                className="top-[12dvh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0"
            >
                <DialogTitle className="sr-only">搜索文章</DialogTitle>
                <DialogDescription className="sr-only">
                    输入标题、正文或标签，方向键选择，回车打开。
                </DialogDescription>

                <div className="flex items-center gap-2.5 border-b border-line px-4">
                    <SearchIcon
                        className="size-4 shrink-0 text-fg-subtle"
                        aria-hidden="true"
                    />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={onKeyDown}
                        placeholder="搜索文章…"
                        aria-label="搜索文章"
                        role="combobox"
                        aria-expanded={hasQuery && results.length > 0}
                        aria-controls="search-results"
                        aria-autocomplete="list"
                        aria-activedescendant={
                            hasQuery && results.length > 0
                                ? `search-result-${highlighted}`
                                : undefined
                        }
                        autoComplete="off"
                        spellCheck={false}
                        className="h-12 w-full min-w-0 bg-transparent text-[0.95rem] text-fg outline-none placeholder:text-fg-subtle"
                    />
                </div>

                {/*
          The list stays mounted so `aria-controls` always resolves, but it is
          empty and unpadded until there is a query: an idle dialog is the field
          and the key hints, nothing else.
        */}
                <div
                    id="search-results"
                    role="listbox"
                    aria-label="搜索结果"
                    className={cn(
                        'max-h-[60dvh] overflow-y-auto',
                        hasQuery && 'p-2',
                    )}
                >
                    {!hasQuery ? null : results.length === 0 ? (
                        <p className="px-2 py-6 text-center text-[0.8rem] text-fg-subtle">
                            没有找到与「{deferredQuery}」相关的文章。
                        </p>
                    ) : (
                        results.map((result, position) => (
                            <Link
                                key={result.entry.slug}
                                id={`search-result-${position}`}
                                role="option"
                                aria-selected={position === highlighted}
                                href={`/posts/${result.entry.slug}`}
                                onClick={close}
                                onMouseEnter={() => setHighlighted(position)}
                                className={cn(
                                    'flex flex-col gap-1 rounded-md px-3 py-2.5 transition-colors',
                                    position === highlighted
                                        ? 'bg-surface-muted'
                                        : 'hover:bg-surface-muted/60',
                                )}
                            >
                                <span className="text-[0.9rem] font-medium text-fg">
                                    <Highlighted
                                        text={result.entry.title}
                                        query={deferredQuery}
                                    />
                                </span>
                                <span className="line-clamp-1 text-[0.8rem] leading-relaxed text-fg-muted">
                                    <Highlighted
                                        text={result.snippet}
                                        query={deferredQuery}
                                    />
                                </span>
                            </Link>
                        ))
                    )}
                </div>

                <div className="flex items-center gap-4 border-t border-line px-4 py-2 text-[0.72rem] text-fg-subtle">
                    <span className="inline-flex items-center gap-1">
                        <CornerDownLeftIcon
                            className="size-3"
                            aria-hidden="true"
                        />{' '}
                        打开
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <ArrowRightIcon
                            className="size-3 rotate-90"
                            aria-hidden="true"
                        />
                        <ArrowRightIcon
                            className="-ml-2 size-3 -rotate-90"
                            aria-hidden="true"
                        />{' '}
                        选择
                    </span>
                    <span>Esc 关闭</span>
                    {hasQuery && results.length > 0 ? (
                        <span className="ml-auto" aria-live="polite">
                            {results.length} 条结果
                        </span>
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
    );
}
