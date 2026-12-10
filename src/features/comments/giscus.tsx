"use client";

import Giscus from "@giscus/react";
import { MessageSquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type ResolvedTheme = "light" | "dark";

const config = {
  repo: process.env.NEXT_PUBLIC_GISCUS_REPO ?? "",
  repoId: process.env.NEXT_PUBLIC_GISCUS_REPO_ID ?? "",
  category: process.env.NEXT_PUBLIC_GISCUS_CATEGORY ?? "",
  categoryId: process.env.NEXT_PUBLIC_GISCUS_CATEGORY_ID ?? "",
  mapping: (process.env.NEXT_PUBLIC_GISCUS_MAPPING ?? "pathname") as "pathname" | "url" | "title",
};

export const isGiscusConfigured = Boolean(config.repo && config.repoId && config.categoryId);

function useDocumentTheme(): ResolvedTheme {
  const [theme, setTheme] = useState<ResolvedTheme>("light");

  useEffect(() => {
    const read = () =>
      document.documentElement.classList.contains("dark") ? "dark" : "light";
    setTheme(read());
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return theme;
}

/**
 * Article comments, backed by GitHub Discussions through Giscus.
 *
 * The iframe is only mounted once the placeholder scrolls into view, so article
 * pages stay cheap for readers who never reach the bottom. Giscus renders its own
 * iframe UI — the parent page cannot style its internals, only pick a theme.
 */
export function GiscusComments({ term }: { term: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const theme = useDocumentTheme();

  useEffect(() => {
    const node = containerRef.current;
    if (!node || visible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  if (!isGiscusConfigured) {
    if (process.env.NODE_ENV === "production") return null;
    return (
      <section id="comments" className="article-shell mt-16">
        <div className="rounded-lg border border-dashed border-line-strong bg-surface-muted/50 p-5 text-[0.82rem] leading-relaxed text-fg-muted">
          <p className="font-medium text-fg">评论尚未配置</p>
          <p className="mt-1">
            在 <code className="font-mono text-[0.9em]">.dev.vars</code> 中填写{" "}
            <code className="font-mono text-[0.9em]">NEXT_PUBLIC_GISCUS_REPO</code>、
            <code className="font-mono text-[0.9em]">NEXT_PUBLIC_GISCUS_REPO_ID</code>、
            <code className="font-mono text-[0.9em]">NEXT_PUBLIC_GISCUS_CATEGORY_ID</code>{" "}
            后，这里会显示基于 GitHub Discussions 的评论区。
          </p>
        </div>
      </section>
    );
  }

  return (
    <section id="comments" className="article-shell mt-16" aria-labelledby="comments-heading">
      <div className="mb-5 flex items-center gap-2">
        <MessageSquareIcon className="size-4 text-fg-subtle" />
        <h2 id="comments-heading" className="text-[0.95rem] font-semibold text-fg">
          评论
        </h2>
        <span className="text-[0.72rem] text-fg-subtle">由 GitHub Discussions 提供</span>
      </div>

      <div ref={containerRef} className="min-h-24">
        {visible ? (
          <Giscus
            key={`${term}-${theme}`}
            repo={config.repo as `${string}/${string}`}
            repoId={config.repoId}
            category={config.category}
            categoryId={config.categoryId}
            mapping={config.mapping}
            term={config.mapping === "pathname" ? undefined : term}
            strict="1"
            reactionsEnabled="1"
            emitMetadata="0"
            inputPosition="top"
            lang="zh-CN"
            theme={theme === "dark" ? "dark" : "light"}
            loading="lazy"
          />
        ) : (
          <div className="h-40 animate-pulse rounded-lg border border-line bg-surface-muted/60" />
        )}
      </div>
    </section>
  );
}
