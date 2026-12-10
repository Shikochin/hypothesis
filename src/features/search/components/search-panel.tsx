"use client";

import { SearchIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import searchIndexJson from "@/content/generated/search-index.json";
import type { SearchIndex } from "@/content/types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { highlightSegments, prepareEntries, search } from "@/features/search/lib/tokenize";

const index = searchIndexJson as SearchIndex;
const SUGGESTIONS = ["批注", "MDX", "Git", "设计", "Cloudflare"];

function Highlighted({ text, query }: { text: string; query: string }) {
  const segments = highlightSegments(text, query);
  return (
    <>
      {segments.map((segment, index) =>
        segment.hit ? (
          <mark
            key={`${index}-${segment.text}`}
            className="rounded-[3px] bg-warning-soft px-0.5 text-fg"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={`${index}-${segment.text}`}>{segment.text}</span>
        ),
      )}
    </>
  );
}

export function SearchPanel() {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);

  const prepared = useMemo(() => prepareEntries(index.entries), []);
  const results = useMemo(() => search(prepared, deferredQuery), [prepared, deferredQuery]);
  const isSearching = deferredQuery.trim().length > 0;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="space-y-8">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
        <Input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setQuery("");
            }
          }}
          placeholder="搜索标题、正文、标签…"
          aria-label="搜索文章"
          className="h-12 rounded-full pl-11 pr-11 text-[0.95rem]"
          autoComplete="off"
          spellCheck={false}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="清空搜索"
            className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-fg-subtle transition-colors hover:bg-surface-muted hover:text-fg"
          >
            <XIcon className="size-3.5" />
          </button>
        ) : null}
      </div>

      {!isSearching ? (
        <div className="space-y-6">
          <div>
            <p className="mb-3 text-[0.72rem] uppercase tracking-[0.18em] text-fg-subtle">试试这些</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => setQuery(suggestion)}>
                  <Badge
                    variant="soft"
                    className="px-3 py-1 text-[0.78rem] transition-colors hover:border-accent/40 hover:text-accent"
                  >
                    {suggestion}
                  </Badge>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-3 text-[0.72rem] uppercase tracking-[0.18em] text-fg-subtle">
              全部文章 · {index.entries.length}
            </p>
            <ul className="divide-y divide-line rounded-lg border border-line bg-surface/50">
              {index.entries.map((entry) => (
                <li key={entry.slug}>
                  <Link
                    href={`/posts/${entry.slug}`}
                    className="flex items-baseline justify-between gap-4 px-4 py-3 transition-colors hover:bg-surface-muted/60"
                  >
                    <span className="text-[0.9rem] font-medium text-fg">{entry.title}</span>
                    <span className="shrink-0 font-mono text-[0.7rem] text-fg-subtle">
                      {formatDate(entry.date)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-strong p-10 text-center">
          <p className="text-sm text-fg-muted">没有找到与「{deferredQuery}」相关的文章。</p>
          <p className="mt-2 text-[0.78rem] text-fg-subtle">试试更短的关键词，或者用标签浏览。</p>
        </div>
      ) : (
        <div>
          <p className="mb-3 text-[0.72rem] text-fg-subtle" aria-live="polite">
            找到 {results.length} 篇相关文章
          </p>
          <ul className="space-y-2">
            {results.map((result) => (
              <li key={result.entry.slug}>
                <Link
                  href={`/posts/${result.entry.slug}`}
                  className={cn(
                    "block rounded-lg border border-line bg-surface/55 p-4 transition-colors",
                    "hover:border-line-strong hover:bg-surface/85",
                  )}
                >
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="text-[0.95rem] font-semibold text-fg">
                      <Highlighted text={result.entry.title} query={deferredQuery} />
                    </h3>
                    <time
                      dateTime={result.entry.date}
                      className="font-mono text-[0.68rem] text-fg-subtle"
                    >
                      {formatDate(result.entry.date)}
                    </time>
                  </div>
                  <p className="mt-1.5 text-[0.83rem] leading-relaxed text-fg-muted">
                    <Highlighted text={result.snippet} query={deferredQuery} />
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {result.entry.tags.slice(0, 3).map((tag) => (
                      <Badge key={tag} variant="soft" className="text-[0.65rem]">
                        #{tag}
                      </Badge>
                    ))}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
