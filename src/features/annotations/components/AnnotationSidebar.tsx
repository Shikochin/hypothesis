"use client";

import { Loader2Icon, PanelRightIcon, RefreshCwIcon } from "lucide-react";
import type { ReactElement } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { AnnotationsStatus } from "../hooks/useAnnotations";
import type { AnnotationDto } from "../types";
import { AnnotationCard } from "./AnnotationCard";
import { AnnotationEmptyState } from "./AnnotationEmptyState";

export type AnnotationSidebarProps = {
  annotations: readonly AnnotationDto[];
  orphanedIds: ReadonlySet<string>;
  activeId: string | null;
  replyCounts: Readonly<Record<string, number>>;
  status: AnnotationsStatus;
  error: string | null;
  onSelect: (annotationId: string) => void;
  onHover: (annotationId: string | null) => void;
  onDelete: (annotationId: string) => void;
  onRetry: () => void;
  onReported: () => void;
  /** Mobile sheet state — the desktop rail is always visible on xl screens. */
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  className?: string;
};

/**
 * Desktop right rail + mobile bottom sheet.
 *
 * Both render the same list, so a reader on a phone gets the whole discussion
 * without a separate layout. The rail is a `<aside aria-label="批注">`; the
 * sheet is a labelled dialog with the primitive's own close button.
 */
export function AnnotationSidebar({
  annotations,
  orphanedIds,
  activeId,
  replyCounts,
  status,
  error,
  onSelect,
  onHover,
  onDelete,
  onRetry,
  onReported,
  mobileOpen,
  onMobileOpenChange,
  className,
}: AnnotationSidebarProps): ReactElement {
  const content = (
    <SidebarList
      annotations={annotations}
      orphanedIds={orphanedIds}
      activeId={activeId}
      replyCounts={replyCounts}
      status={status}
      error={error}
      onSelect={onSelect}
      onHover={onHover}
      onDelete={onDelete}
      onRetry={onRetry}
      onReported={onReported}
    />
  );

  return (
    <>
      <aside
        aria-label="批注"
        className={cn(
          // At 2xl the reading column ends at viewportCenter + 468px, so a
          // 17rem rail pinned 0.5rem from the edge clears it at 1536px and
          // above. Below 2xl the rail must not exist at all: the sheet takes
          // over and the floating trigger stays visible.
          "surface-card fixed top-4 right-2 bottom-6 z-30 hidden w-[17rem] flex-col overflow-hidden shadow-card-md 2xl:flex",
          className,
        )}
      >
        {content}
      </aside>

      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent
          side="bottom"
          className={cn("z-50 flex max-h-[85dvh] flex-col gap-0 p-0", className)}
        >
          <SheetHeader className="border-b border-line/70 px-4 py-3">
            <SheetTitle className="flex items-center gap-2 text-sm">
              <PanelRightIcon className="size-4 text-fg-subtle" aria-hidden />
              批注
            </SheetTitle>
            <SheetDescription className="text-xs">
              选中正文即可添加批注，点击列表中的条目可定位到原文。
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">{content}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}

type SidebarListProps = Omit<
  AnnotationSidebarProps,
  "mobileOpen" | "onMobileOpenChange" | "className"
>;

function SidebarList({
  annotations,
  orphanedIds,
  activeId,
  replyCounts,
  status,
  error,
  onSelect,
  onHover,
  onDelete,
  onRetry,
  onReported,
}: SidebarListProps): ReactElement {
  const total = annotations.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-line/70 px-4 py-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-fg">
          批注
          {total > 0 ? <Badge variant="soft">{total}</Badge> : null}
        </h2>
        {status === "loading" ? (
          <Loader2Icon className="size-3.5 animate-spin text-fg-subtle" aria-hidden />
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="刷新批注"
            title="刷新批注"
            onClick={onRetry}
          >
            <RefreshCwIcon aria-hidden />
          </Button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {status === "error" ? (
          <div className="mb-3 space-y-2 rounded-lg border border-danger/40 bg-danger-soft/50 px-3 py-2.5">
            <p className="text-xs text-fg-muted" role="alert">
              批注加载失败：{error ?? "未知错误"}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              重试
            </Button>
          </div>
        ) : null}

        {status === "loading" && total === 0 ? (
          <ul className="space-y-2" aria-busy="true">
            {[0, 1, 2].map((key) => (
              <li key={key} className="space-y-2 rounded-lg border border-line/60 p-3">
                <div className="flex items-center gap-2">
                  <Skeleton className="size-7 rounded-full" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-3/4" />
              </li>
            ))}
            <li className="sr-only" role="status">
              正在加载批注…
            </li>
          </ul>
        ) : null}

        {status !== "loading" && total === 0 && status !== "error" ? (
          <AnnotationEmptyState />
        ) : null}

        {total > 0 ? (
          <ul className="space-y-2">
            {annotations.map((annotation) => (
              <AnnotationCard
                key={annotation.id}
                annotation={annotation}
                orphaned={orphanedIds.has(annotation.id)}
                active={annotation.id === activeId}
                replyCount={replyCounts[annotation.id] ?? annotation.commentCount}
                onSelect={() => onSelect(annotation.id)}
                onHover={(hovering) => onHover(hovering ? annotation.id : null)}
                onDelete={() => onDelete(annotation.id)}
                onReported={onReported}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
