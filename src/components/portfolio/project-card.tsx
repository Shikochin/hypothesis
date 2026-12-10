"use client";

import { ArrowUpRightIcon, ScaleIcon, StarIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { GitHubIcon } from "@/components/icons/brand";
import { Skeleton } from "@/components/ui/skeleton";
import type { PortfolioConfig } from "@/content/types";
import {
  fetchRepoStats,
  parseGitHubRepo,
  readCachedRepoStats,
  writeCachedRepoStats,
  type RepoStats,
} from "@/lib/github-repo";
import { formatNumber } from "@/lib/format";

type Project = PortfolioConfig["projects"][number];

/**
 * One project, as tall as its own content: the home page lays the cards out in
 * a masonry, so neighbouring cards do not stretch each other.
 *
 * License and star count are public GitHub data, so the card asks GitHub itself
 * once it is on the client (see `lib/github-repo.ts`). The server HTML carries
 * only a placeholder for them: the real row replaces it when the answer
 * arrives, and the card stays without it when the answer never does.
 */
export function ProjectCard({ project }: { project: Project }) {
  return (
    // `break-inside-avoid` keeps a card whole inside a multi-column layout.
    <article className="surface-card mb-4 break-inside-avoid flex flex-col overflow-hidden transition-colors hover:border-line-strong">
      {project.image ? (
        <div className="aspect-[16/10] shrink-0 overflow-hidden border-b border-line bg-surface-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={project.image}
            alt={project.imageAlt ?? project.title}
            className="size-full object-cover"
          />
        </div>
      ) : null}

      <div className="flex flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[1rem] font-semibold text-fg">{project.title}</h3>
          {project.status ? (
            <span className="shrink-0 font-mono text-[0.68rem] tracking-[0.14em] text-fg-subtle uppercase">
              {project.status}
            </span>
          ) : null}
        </div>

        <p className="mt-2 text-[0.85rem] leading-relaxed text-fg-muted">{project.description}</p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {project.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-line px-2.5 py-0.5 text-[0.7rem] text-fg-subtle"
              >
                {tag}
              </span>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {project.repo ? (
              <a
                href={project.repo}
                aria-label={`${project.title} 源码`}
                rel="noreferrer"
                className="text-fg-subtle transition-colors hover:text-fg"
              >
                <GitHubIcon className="size-4" />
              </a>
            ) : null}
            {project.live ? (
              <a
                href={project.live}
                aria-label={`${project.title} 线上地址`}
                rel="noreferrer"
                className="text-fg-subtle transition-colors hover:text-fg"
              >
                <ArrowUpRightIcon className="size-4" />
              </a>
            ) : null}
          </div>
        </div>

        {project.repo ? <RepoFacts repo={project.repo} /> : null}
      </div>
    </article>
  );
}

/**
 * License and star count of a GitHub repository, loaded on the client.
 *
 * The server HTML and the loading state carry only a placeholder. The real row
 * replaces it when GitHub answers, and a failed request leaves the card without
 * the row at all — never a number the page did not receive, and never a
 * placeholder that keeps pulsing.
 */
function RepoFacts({ repo }: { repo: string }) {
  const ref = parseGitHubRepo(repo);
  const [result, setResult] = useState<{ status: "loading" | "ready" | "failed"; stats: RepoStats | null }>({
    status: "loading",
    stats: null,
  });

  useEffect(() => {
    if (ref === null) return undefined;
    const cached = readCachedRepoStats(ref);
    if (cached !== null) {
      setResult({ status: "ready", stats: cached });
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    fetchRepoStats(ref, controller.signal)
      .then((stats) => {
        if (!active) return;
        writeCachedRepoStats(ref, stats);
        setResult({ status: "ready", stats });
      })
      .catch(() => {
        // Rate limited, offline, private or renamed: the card stays without the row.
        if (active) setResult({ status: "failed", stats: null });
      });
    return () => {
      active = false;
      controller.abort();
    };
    // `ref` is derived from a string prop; the repo of a card does not change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo]);

  if (ref === null || result.status === "failed") return null;
  if (result.stats === null) return <RepoFactsSkeleton />;
  const stats = result.stats;

  return (
    <dl className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-[0.72rem] text-fg-subtle">
      {stats.license ? (
        <div className="flex items-center gap-1">
          <dt className="sr-only">许可证</dt>
          <ScaleIcon className="size-3.5" aria-hidden="true" />
          <dd>{stats.license}</dd>
        </div>
      ) : null}
      <div className="flex items-center gap-1">
        <dt className="sr-only">GitHub 星标数</dt>
        <StarIcon className="size-3.5" aria-hidden="true" />
        <dd className="tabular-nums">{formatNumber(stats.stars)}</dd>
      </div>
    </dl>
  );
}

/** Holds the row's place until GitHub answers, so the card does not jump. */
function RepoFactsSkeleton() {
  return (
    <div className="mt-4 flex items-center gap-4 border-t border-line pt-3" aria-hidden="true">
      <Skeleton className="h-3.5 w-14" />
      <Skeleton className="h-3.5 w-8" />
    </div>
  );
}
