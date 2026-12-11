'use client';

import { Loader2Icon, XIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import type { AnnotationsStatus } from '../hooks/useAnnotations';
import { useMediaQuery } from '../hooks/useMediaQuery';
import type { AnnotationDto } from '../types';
import { AnnotationCard } from './AnnotationCard';
import { AnnotationEmptyState } from './AnnotationEmptyState';

/**
 * Length of the panel's slide/fade, in ms. Mirrors the `duration-200` classes
 * below; the panel stays laid out for this long after closing so the exit
 * animation has something to animate.
 */
const RAIL_EXIT_MS = 200;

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
    /**
     * Panel visibility. The list is closed by default: reading comes first, and
     * annotations open on demand from the floating trigger.
     */
    open: boolean;
    onOpenChange: (open: boolean) => void;
    className?: string;
};

/**
 * Wide-screen right panel + narrow-screen bottom sheet.
 *
 * Both render the same list and both stay closed until the reader asks for it.
 * The panel is a non-modal `<aside aria-label="批注">` docked to the right
 * edge: full height, flush against the viewport, so it reads as part of the
 * page chrome instead of a card floating over the article. It shares the
 * article's `lg` breakpoint with the table of contents: once the page grows a
 * left rail there is room for a right one too, and narrower screens keep the
 * sheet. Neither surface adds a banner of its own: the list header names it and
 * carries the close button, so the sheet is just the list.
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
    open,
    onOpenChange,
    className,
}: AnnotationSidebarProps): ReactElement {
    // Same threshold as the table of contents (Tailwind `lg`): the page gains a
    // rail at 1024px, and the annotation panel is the other one.
    const wide = useMediaQuery('(min-width: 1024px)');

    const close = () => onOpenChange(false);

    // The sheet closes on Escape for free; the non-modal panel has to do it.
    useEffect(() => {
        if (!open || !wide) return undefined;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            onOpenChange(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onOpenChange, open, wide]);

    const list = (onClose?: () => void) => (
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
            onClose={onClose}
        />
    );

    // Closed by default, and only a wide screen has room for the panel: below lg
    // the sheet is the single surface. The aside stays mounted either way so the
    // landmark and the empty state survive server rendering.
    const panelOpen = open && wide;

    // `display:none` would cut the slide-out off on the first frame, so the panel
    // stays laid out for the length of its exit animation and only then hides.
    const [railPresent, setRailPresent] = useState(false);
    useEffect(() => {
        if (panelOpen) {
            setRailPresent(true);
            return undefined;
        }
        if (!railPresent) return undefined;
        const timer = window.setTimeout(
            () => setRailPresent(false),
            RAIL_EXIT_MS,
        );
        return () => window.clearTimeout(timer);
    }, [panelOpen, railPresent]);

    return (
        <>
            {/*
        Dims the page and doubles as the click-away surface: while the panel is
        open the tint takes pointer events, so a click anywhere outside it closes
        the list. It stays mounted so both fades can play.
      */}
            <div
                aria-hidden="true"
                data-annotation-dim=""
                onClick={panelOpen ? close : undefined}
                className={cn(
                    'fixed inset-0 z-20 bg-black/30 transition-opacity duration-200',
                    panelOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
                )}
            />

            <aside
                aria-label="批注"
                aria-hidden={panelOpen ? undefined : true}
                data-state={panelOpen ? 'open' : 'closed'}
                className={cn(
                    // Docked, not floating: full height against the viewport edge, a
                    // hairline seam and no shadow. It keeps `flex` while sliding out and
                    // drops to `hidden` once the exit animation is over.
                    'fixed inset-y-0 right-0 z-30 w-[17rem] flex-col overflow-hidden border-l border-line bg-surface',
                    'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-right-2 data-[state=open]:duration-200',
                    'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-right-2 data-[state=closed]:duration-200',
                    railPresent ? 'flex' : 'hidden',
                    className,
                )}
            >
                {list(close)}
            </aside>

            <Sheet open={open && !wide} onOpenChange={onOpenChange}>
                <SheetContent
                    side="bottom"
                    showCloseButton={false}
                    className={cn(
                        'z-50 flex max-h-[85dvh] flex-col gap-0 p-0',
                        className,
                    )}
                >
                    {/*
            No visual header: the list's own header already names the panel and
            carries refresh + close, so the sheet is just the list. The title and
            description stay for screen readers only.
          */}
                    <SheetTitle className="sr-only">批注</SheetTitle>
                    <SheetDescription className="sr-only">
                        选中正文即可添加批注，点击列表中的条目可定位到原文。
                    </SheetDescription>
                    {list(close)}
                </SheetContent>
            </Sheet>
        </>
    );
}

type SidebarListProps = Omit<
    AnnotationSidebarProps,
    'open' | 'onOpenChange' | 'className'
> & {
    /**
     * Both surfaces close from the list header: the panel has no overlay to
     * click, and the sheet hides the primitive's floating close button so the
     * header stays the single place to look.
     */
    onClose?: () => void;
};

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
    onClose,
}: SidebarListProps): ReactElement {
    const total = annotations.length;

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line/70 px-4 py-3">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-fg">
                    批注
                    {total > 0 ? <Badge variant="soft">{total}</Badge> : null}
                </h2>
                <div className="flex items-center gap-1">
                    {status === 'loading' ? (
                        <Loader2Icon
                            className="size-3.5 animate-spin text-fg-subtle"
                            aria-hidden
                        />
                    ) : null}
                    {onClose ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="收起批注"
                            title="收起批注"
                            onClick={onClose}
                        >
                            <XIcon aria-hidden />
                        </Button>
                    ) : null}
                </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
                {status === 'error' ? (
                    <div className="mb-3 space-y-2 rounded-lg border border-danger/40 bg-danger-soft/50 px-3 py-2.5">
                        <p className="text-xs text-fg-muted" role="alert">
                            批注加载失败：{error ?? '未知错误'}
                        </p>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onRetry}
                        >
                            重试
                        </Button>
                    </div>
                ) : null}

                {status === 'loading' && total === 0 ? (
                    <ul className="space-y-2" aria-busy="true">
                        {[0, 1, 2].map((key) => (
                            <li
                                key={key}
                                className="space-y-2 rounded-lg border border-line/60 p-3"
                            >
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

                {status !== 'loading' && total === 0 && status !== 'error' ? (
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
                                replyCount={
                                    replyCounts[annotation.id] ??
                                    annotation.commentCount
                                }
                                onSelect={() => onSelect(annotation.id)}
                                onHover={(hovering) =>
                                    onHover(hovering ? annotation.id : null)
                                }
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
