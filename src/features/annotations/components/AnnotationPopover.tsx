"use client";

import { XIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

import type { DeleteCommentResult, ReplyResult } from "../hooks/useAnnotationThreads";
import type { Box } from "../lib/range-utils";
import type { AnnotationCommentDto, AnnotationDto } from "../types";
import { RelativeTime } from "./AnnotationCard";
import { CommentComposer } from "./CommentComposer";
import { CommentThread, buildCommentTree } from "./CommentThread";
import { FloatingPanel, FloatingPanelBody, FloatingPanelFooter } from "./FloatingPanel";

export type AnnotationPopoverProps = {
  annotation: AnnotationDto;
  /** Highlight box in viewport coordinates. */
  anchor: Box;
  orphaned: boolean;
  comments: readonly AnnotationCommentDto[];
  commentsLoading: boolean;
  commentsError: string | null;
  replyCount: number;
  onClose: () => void;
  onRetry: () => void;
  onReply: (content: string, parentId: string | null) => Promise<ReplyResult>;
  onDeleteComment: (commentId: string) => Promise<DeleteCommentResult>;
};

function useIsMobile(breakpoint = 640): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [breakpoint]);

  return isMobile;
}

/**
 * Card shown when a highlight is clicked.
 *
 * Desktop: a height-capped, viewport-clamped panel anchored to the highlight
 * (quote header, scrolling thread, pinned reply composer). Mobile: the same
 * content inside a bottom sheet, because an anchored panel would be squeezed
 * off-screen.
 */
export function AnnotationPopover({
  annotation,
  anchor,
  orphaned,
  comments,
  commentsLoading,
  commentsError,
  replyCount,
  onClose,
  onRetry,
  onReply,
  onDeleteComment,
}: AnnotationPopoverProps): ReactElement {
  const isMobile = useIsMobile();
  const openingCommentId = useMemo(
    () => buildCommentTree(comments)[0]?.comment.id ?? null,
    [comments],
  );

  const threadBody = (
    <CommentThread
      comments={[...comments]}
      loading={commentsLoading}
      error={commentsError}
      onRetry={onRetry}
      onReply={onReply}
      onDeleteComment={onDeleteComment}
    />
  );

  const pinnedComposer = (
    <CommentComposer
      compact
      submitLabel="回复"
      placeholder="参与讨论…"
      onSubmit={(content) => onReply(content, openingCommentId)}
    />
  );

  const quoteHeader = (
    <header className="shrink-0 border-b border-line/70 px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.7rem] text-fg-subtle">
            <span className="truncate font-medium text-fg-muted">
              {annotation.author.displayName}
            </span>
            <span aria-hidden>·</span>
            <RelativeTime value={annotation.createdAt} />
            {annotation.isMine ? <Badge variant="accent">我</Badge> : null}
            {orphaned ? <Badge variant="warning">定位失效</Badge> : null}
            {annotation.status === "hidden" ? <Badge variant="danger">已隐藏</Badge> : null}
            <Badge variant="soft">{replyCount} 条</Badge>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="关闭批注详情"
          title="关闭"
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
      <blockquote className="mt-1.5 rounded-md border-l-2 border-accent/60 bg-accent-soft/25 px-2.5 py-1.5 text-xs leading-relaxed text-fg-muted">
        <span className="line-clamp-3 whitespace-pre-wrap">
          {annotation.status === "hidden"
            ? "【已隐藏】"
            : annotation.status === "deleted"
              ? "【已删除】"
              : annotation.selectedText}
        </span>
      </blockquote>
    </header>
  );

  if (isMobile) {
    return (
      <Sheet
        open
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <SheetContent
          side="bottom"
          className="flex max-h-[85dvh] flex-col gap-0 p-0"
          aria-label="批注详情"
        >
          <SheetHeader className="shrink-0 border-b border-line/70 px-4 py-3">
            <SheetTitle className="text-sm">批注详情</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">{threadBody}</div>
          <div className="shrink-0 border-t border-line/70 px-4 py-3">{pinnedComposer}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <FloatingPanel
      anchor={anchor}
      onClose={onClose}
      label="批注详情"
      // ~min(60vh, 30rem): the panel scrolls internally instead of growing
      // taller than the space a highlight has above or below it.
      maxHeight={480}
      widthClassName="w-[min(26rem,calc(100vw-1rem))]"
      showCloseButton={false}
    >
      {quoteHeader}
      <FloatingPanelBody className="px-4 py-3">{threadBody}</FloatingPanelBody>
      <FloatingPanelFooter className="px-4 py-3">{pinnedComposer}</FloatingPanelFooter>
    </FloatingPanel>
  );
}
