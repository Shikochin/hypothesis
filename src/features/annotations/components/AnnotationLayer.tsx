'use client';

import { AlertTriangleIcon, MessageSquareIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
    MouseEvent as ReactMouseEvent,
    ReactElement,
    ReactNode,
} from 'react';

import { Button } from '@/components/ui/button';
import { useDeferredComponent } from '@/lib/use-deferred-component';
import { cn } from '@/lib/utils';

import { buildLoginUrl } from '../api/client';
import { pickAnnotationAt, resolveAnnotations } from '../lib/anchor-resolver';
import type { ResolvedAnnotation } from '../lib/anchor-resolver';
import {
    getClientRects,
    getRangeBoundingBox,
    getScopeText,
    rangeFromOffsets,
    textOffsetAtPoint,
    toBox,
    unionBox,
} from '../lib/range-utils';
import type { Box } from '../lib/range-utils';
import {
    canAnnotateSelection,
    createTextQuoteSelector,
    MAX_SELECTED_TEXT,
    MIN_SELECTED_TEXT,
} from '../lib/text-anchor';
import type { AnnotationCommentDto, CreateAnnotationInput } from '../types';
import { useAnnotations } from '../hooks/useAnnotations';
import {
    readThreadState,
    threadCommentCount,
    useAnnotationThreads,
} from '../hooks/useAnnotationThreads';
import { useArticleHighlights } from '../hooks/useArticleHighlights';
import {
    refreshSession,
    SessionContext,
    useSessionContextValue,
} from '../hooks/useSession';
import { useTextSelection } from '../hooks/useTextSelection';
import type { TextSelection } from '../hooks/useTextSelection';
import { AnnotationToolbar } from './AnnotationToolbar';

const loadSidebar = () =>
    import('./AnnotationSidebar').then((module) => module.AnnotationSidebar);
const loadComposer = () =>
    import('./AnnotationComposer').then((module) => module.AnnotationComposer);
const loadPopover = () =>
    import('./AnnotationPopover').then((module) => module.AnnotationPopover);

export type AnnotationLayerProps = {
    articleSlug: string;
    contentHash: string;
    /** Server-rendered article body. */
    children: ReactNode;
    className?: string;
};

type ComposerState = {
    selection: TextSelection;
};

function scheduleFrame(callback: () => void): () => void {
    if (
        typeof window === 'undefined' ||
        typeof window.requestAnimationFrame !== 'function'
    ) {
        const timer = setTimeout(callback, 16);
        return () => clearTimeout(timer);
    }
    const frame = window.requestAnimationFrame(callback);
    return () => window.cancelAnimationFrame(frame);
}

/** Drop leading/trailing whitespace from a selected range without touching the DOM. */
function trimSelectionOffsets(
    text: string,
    start: number,
    end: number,
): { start: number; end: number } {
    let from = Math.max(0, Math.min(start, end));
    let to = Math.min(text.length, Math.max(start, end));
    while (from < to && /\s/.test(text[from] ?? '')) from += 1;
    while (to > from && /\s/.test(text[to - 1] ?? '')) to -= 1;
    return { start: from, end: to };
}

/**
 * Public entry point of the annotation feature.
 *
 * Structure:
 *
 *   <div relative>            ← the layer owns the positioning context
 *     <div data-annotation-scope>{children}</div>
 *     <div data-annotation-overlay />   ← fallback highlight rectangles
 *     toolbar · sidebar · popover · composer · aria-live status
 *   </div>
 *
 * `children` is passed through by reference and never cloned, wrapped per text
 * node, or re-rendered by annotation state: React can skip it because the
 * element identity never changes, and no DOM node inside the scope is mutated.
 *
 * The annotation list itself is closed by default; the floating pill opens it.
 * Wide screens get a non-modal right-hand panel, narrow screens the bottom
 * sheet — both are owned by `AnnotationSidebar`.
 */
export function AnnotationLayer({
    articleSlug,
    contentHash,
    children,
    className,
}: AnnotationLayerProps): ReactElement {
    const session = useSessionContextValue();
    const scopeRef = useRef<HTMLDivElement | null>(null);
    const overlayRef = useRef<HTMLDivElement | null>(null);

    const annotationsApi = useAnnotations({ articleSlug, contentHash });
    const threads = useAnnotationThreads();
    const { selection, clear: clearSelection } = useTextSelection(scopeRef);

    const [rootText, setRootText] = useState('');
    const [composer, setComposer] = useState<ComposerState | null>(null);
    const [composerPending, setComposerPending] = useState(false);
    const [composerError, setComposerError] = useState<string | null>(null);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [popoverAnchor, setPopoverAnchor] = useState<Box | null>(null);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');
    const [loginHref, setLoginHref] = useState(buildLoginUrl('/'));
    const hoverFrame = useRef<(() => void) | null>(null);
    const {
        Component: AnnotationSidebar,
        failed: sidebarFailed,
        retry: retrySidebar,
    } = useDeferredComponent(loadSidebar, sidebarOpen);
    const {
        Component: AnnotationComposer,
        failed: composerFailed,
        retry: retryComposer,
    } = useDeferredComponent(loadComposer, composer !== null);
    const {
        Component: AnnotationPopover,
        failed: popoverFailed,
        retry: retryPopover,
    } = useDeferredComponent(loadPopover, popoverAnchor !== null);

    const canAnnotate =
        session.status === 'ready' &&
        session.isAuthenticated &&
        !session.isBanned;
    const banned = session.isAuthenticated && session.isBanned;

    useEffect(() => {
        void refreshSession();
    }, []);

    useEffect(() => {
        setLoginHref(buildLoginUrl());
    }, []);

    // ------------------------------------------------ flattened article text
    useEffect(() => {
        const scope = scopeRef.current;
        if (!scope) return undefined;
        const measure = () => setRootText(getScopeText(scope));
        measure();

        if (typeof MutationObserver === 'undefined') return undefined;
        const observer = new MutationObserver(() => measure());
        observer.observe(scope, {
            childList: true,
            subtree: true,
            characterData: true,
        });
        return () => observer.disconnect();
    }, [contentHash]);

    // ------------------------------------------------------- resolved anchors
    const resolution = useMemo(
        () => resolveAnnotations(rootText, annotationsApi.annotations),
        [rootText, annotationsApi.annotations],
    );

    const resolvedById = useMemo(() => {
        const map = new Map<string, ResolvedAnnotation>();
        for (const item of resolution.resolved)
            map.set(item.annotation.id, item);
        return map;
    }, [resolution.resolved]);

    const orphanedIds = useMemo(
        () => new Set(resolution.orphaned.map((annotation) => annotation.id)),
        [resolution.orphaned],
    );

    // Sidebar order follows the article, orphans last, stable by creation time.
    const sidebarAnnotations = useMemo(() => {
        const rows = annotationsApi.annotations.map((annotation) => ({
            annotation,
            resolved: resolvedById.get(annotation.id),
        }));
        rows.sort((a, b) => {
            const aStart = a.resolved?.start ?? Number.POSITIVE_INFINITY;
            const bStart = b.resolved?.start ?? Number.POSITIVE_INFINITY;
            if (aStart !== bStart) return aStart - bStart;
            return a.annotation.createdAt.localeCompare(b.annotation.createdAt);
        });
        return rows.map((row) => row.annotation);
    }, [annotationsApi.annotations, resolvedById]);

    const replyCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        for (const annotation of annotationsApi.annotations) {
            counts[annotation.id] = threadCommentCount(
                threads.threads,
                annotation.id,
                annotation.commentCount,
            );
        }
        return counts;
    }, [annotationsApi.annotations, threads.threads]);

    const updateCommentCount = annotationsApi.updateCommentCount;
    useEffect(() => {
        for (const [annotationId, state] of Object.entries(threads.threads)) {
            if (!state.thread) continue;
            updateCommentCount(annotationId, state.thread.comments.length);
        }
    }, [threads.threads, updateCommentCount]);

    // ------------------------------------------------------------ highlights
    useArticleHighlights({
        scopeRef,
        overlayRef,
        resolved: resolution.resolved,
        activeId,
        hoveredId,
    });

    const measureAnnotation = useCallback(
        (item: ResolvedAnnotation): Box | null => {
            const scope = scopeRef.current;
            if (!scope) return null;
            const range = rangeFromOffsets(scope, item.start, item.end);
            if (!range) return null;
            return (
                unionBox(getClientRects(range).map(toBox)) ??
                getRangeBoundingBox(range)
            );
        },
        [],
    );

    // Keep the popover glued to its highlight across scroll and resize.
    useEffect(() => {
        if (!activeId) {
            setPopoverAnchor(null);
            return undefined;
        }
        const item = resolvedById.get(activeId);
        if (!item) {
            setPopoverAnchor(null);
            return undefined;
        }

        const measure = () => setPopoverAnchor(measureAnnotation(item));
        measure();

        let cancel: (() => void) | null = null;
        const onMove = () => {
            cancel?.();
            cancel = scheduleFrame(() => {
                cancel = null;
                measure();
            });
        };
        window.addEventListener('resize', onMove);
        window.addEventListener('scroll', onMove, {
            passive: true,
            capture: true,
        });
        return () => {
            window.removeEventListener('resize', onMove);
            window.removeEventListener('scroll', onMove, { capture: true });
            cancel?.();
            cancel = null;
        };
    }, [activeId, resolvedById, measureAnnotation]);

    // ------------------------------------------------------------- composer
    const openComposer = useCallback(() => {
        if (!selection) return;
        if (!canAnnotate) {
            setStatusMessage(
                banned
                    ? '账号受限，暂无法批注。'
                    : '请先登录 GitHub 后再批注。',
            );
            return;
        }
        const check = canAnnotateSelection(selection.text);
        if (!check.ok) {
            setStatusMessage(
                check.reason === 'too_long'
                    ? `一次最多批注 ${MAX_SELECTED_TEXT} 个字符，请选择更短的一段。`
                    : `请选择至少 ${MIN_SELECTED_TEXT} 个字符。`,
            );
            return;
        }
        if (composerFailed) retryComposer();
        setComposerError(null);
        setComposer({ selection });
        setActiveId(null);
        setPopoverAnchor(null);
    }, [banned, canAnnotate, composerFailed, retryComposer, selection]);

    const submitAnnotation = useCallback(
        async (content: string) => {
            if (!composer || composerPending) return;
            const trimmed = trimSelectionOffsets(
                rootText,
                composer.selection.start,
                composer.selection.end,
            );
            if (trimmed.end - trimmed.start < MIN_SELECTED_TEXT) {
                setComposerError('选区已失效，请重新选择一段文字。');
                return;
            }
            if (trimmed.end - trimmed.start > MAX_SELECTED_TEXT) {
                setComposerError(`一次最多批注 ${MAX_SELECTED_TEXT} 个字符。`);
                return;
            }

            const selector = createTextQuoteSelector(
                rootText,
                trimmed.start,
                trimmed.end,
            );
            if (!selector.exact.trim()) {
                setComposerError('请不要只批注空白字符。');
                return;
            }

            const input: CreateAnnotationInput = {
                articleSlug,
                contentHash,
                selectedText: selector.exact,
                selector,
                content,
            };

            setComposerPending(true);
            setComposerError(null);
            const result = await annotationsApi.create(input);
            setComposerPending(false);

            if (!result.ok) {
                setComposerError(
                    result.code === 'unauthorized'
                        ? '登录状态已失效，请刷新页面并重新登录。'
                        : result.message,
                );
                return;
            }

            setComposer(null);
            clearSelection();
            setStatusMessage('批注已发布');
            setActiveId(result.annotation.id);
            threads.ensure(result.annotation.id);
        },
        [
            annotationsApi,
            articleSlug,
            clearSelection,
            composer,
            composerPending,
            contentHash,
            rootText,
            threads,
        ],
    );

    const cancelComposer = useCallback(() => {
        setComposer(null);
        setComposerError(null);
        setComposerPending(false);
    }, []);

    // --------------------------------------------------------------- actions
    const selectAnnotation = useCallback(
        (annotationId: string) => {
            if (popoverFailed) retryPopover();
            setActiveId(annotationId);
            threads.ensure(annotationId);
            const item = resolvedById.get(annotationId);
            if (!item) {
                const annotation = annotationsApi.annotations.find(
                    (entry) => entry.id === annotationId,
                );
                setStatusMessage(
                    annotation?.status === 'hidden'
                        ? '这条批注已被隐藏。'
                        : annotation?.status === 'deleted'
                          ? '这条批注已被删除。'
                          : '这条批注已无法在当前正文中定位。',
                );
                return;
            }
            const scope = scopeRef.current;
            if (!scope) return;
            const box = measureAnnotation(item);
            if (box) {
                window.scrollTo({
                    top: Math.max(0, window.scrollY + box.top - 140),
                    behavior: 'smooth',
                });
            }
        },
        [
            annotationsApi.annotations,
            measureAnnotation,
            popoverFailed,
            resolvedById,
            retryPopover,
            threads,
        ],
    );

    const deleteAnnotation = useCallback(
        async (annotationId: string) => {
            if (
                typeof window !== 'undefined' &&
                !window.confirm('确定删除这条批注？批注下的回复会一并隐藏。')
            ) {
                return;
            }
            const result = await annotationsApi.remove(annotationId);
            if (!result.ok) {
                setStatusMessage(result.message);
                return;
            }
            setStatusMessage('批注已删除');
            setActiveId((current) =>
                current === annotationId ? null : current,
            );
        },
        [annotationsApi],
    );

    const likeComment = useCallback(
        async (comment: AnnotationCommentDto) => {
            if (!canAnnotate) {
                setStatusMessage(
                    banned ? '账号受限，暂无法点赞。' : '请先登录后再点赞。',
                );
                return;
            }
            const result = await threads.setLike(
                comment.annotationId,
                comment.id,
                !comment.likedByMe,
            );
            if (!result.ok) setStatusMessage(result.message);
        },
        [banned, canAnnotate, threads],
    );

    const replyToAnnotation = useCallback(
        async (
            annotationId: string,
            content: string,
            parentId: string | null,
        ) => {
            const result = await threads.reply(annotationId, content, parentId);
            if (result.ok) setStatusMessage('回复已发布');
            return result;
        },
        [threads],
    );

    const deleteComment = useCallback(
        async (annotationId: string, commentId: string) => {
            const result = await threads.deleteComment(commentId, annotationId);
            if (result.ok) setStatusMessage('回复已删除');
            return result;
        },
        [threads],
    );

    // ------------------------------------------------------- pointer handling
    const handleScopeClick = useCallback(
        (event: ReactMouseEvent<HTMLDivElement>) => {
            if (event.defaultPrevented) return;
            if (selection) return; // the reader is still selecting text
            const target = event.target as Element | null;
            if (target && target.closest('a, button, [data-annotation-ignore]'))
                return;
            const scope = scopeRef.current;
            if (!scope) return;
            const offset = textOffsetAtPoint(
                scope,
                event.clientX,
                event.clientY,
            );
            if (offset === null) return;
            const hit = pickAnnotationAt(resolution.resolved, offset);
            if (!hit) return;
            if (popoverFailed) retryPopover();
            setActiveId(hit.annotation.id);
            threads.ensure(hit.annotation.id);
        },
        [popoverFailed, resolution.resolved, retryPopover, selection, threads],
    );

    const handleScopeMouseMove = useCallback(
        (event: ReactMouseEvent<HTMLDivElement>) => {
            if (selection) return;
            if (hoverFrame.current) return;
            const { clientX, clientY } = event;
            hoverFrame.current = scheduleFrame(() => {
                hoverFrame.current = null;
                const scope = scopeRef.current;
                if (!scope) return;
                const offset = textOffsetAtPoint(scope, clientX, clientY);
                const hit =
                    offset === null
                        ? null
                        : pickAnnotationAt(resolution.resolved, offset);
                const nextId = hit?.annotation.id ?? null;
                setHoveredId((current) =>
                    current === nextId ? current : nextId,
                );
            });
        },
        [resolution.resolved, selection],
    );

    useEffect(
        () => () => {
            hoverFrame.current?.();
            hoverFrame.current = null;
        },
        [],
    );

    // --------------------------------------------------------------- keyboard
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented) return;
            if (
                event.altKey &&
                (event.key === 'a' || event.key === 'A') &&
                selection
            ) {
                event.preventDefault();
                openComposer();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [openComposer, selection]);

    const activeResolved = activeId ? resolvedById.get(activeId) : undefined;
    const activeAnnotation =
        (activeResolved?.annotation ??
            resolution.orphaned.find(
                (annotation) => annotation.id === activeId,
            )) ||
        annotationsApi.annotations.find(
            (annotation) => annotation.id === activeId,
        ) ||
        null;
    const activeThread = readThreadState(threads.threads, activeId ?? '');

    return (
        <SessionContext.Provider value={session}>
            <div className="relative" data-annotation-root>
                <div
                    data-annotation-scope
                    ref={scopeRef}
                    className={className}
                    onClick={handleScopeClick}
                    onMouseMove={handleScopeMouseMove}
                >
                    {children}
                </div>

                <div
                    ref={overlayRef}
                    aria-hidden="true"
                    data-annotation-overlay
                    className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
                />

                {annotationsApi.status === 'error' ? (
                    <div
                        role="alert"
                        className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-xs text-fg-muted"
                    >
                        <AlertTriangleIcon
                            className="size-3.5 text-warning"
                            aria-hidden
                        />
                        <span>批注加载失败，正文阅读不受影响。</span>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={annotationsApi.reload}
                        >
                            重试
                        </Button>
                    </div>
                ) : null}

                <AnnotationToolbar
                    selection={composer && !composerFailed ? null : selection}
                    annotationCount={annotationsApi.annotations.length}
                    canAnnotate={canAnnotate}
                    banned={banned}
                    loginHref={loginHref}
                    onCompose={openComposer}
                />

                {AnnotationSidebar ? (
                    <AnnotationSidebar
                        annotations={sidebarAnnotations}
                        orphanedIds={orphanedIds}
                        activeId={activeId}
                        replyCounts={replyCounts}
                        status={annotationsApi.status}
                        error={annotationsApi.error}
                        onSelect={selectAnnotation}
                        onHover={setHoveredId}
                        onDelete={(annotationId) =>
                            void deleteAnnotation(annotationId)
                        }
                        onRetry={annotationsApi.reload}
                        onReported={() =>
                            setStatusMessage('举报已提交，感谢反馈')
                        }
                        open={sidebarOpen}
                        onOpenChange={setSidebarOpen}
                    />
                ) : null}

                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className={cn(
                        // Compact pill. On phones the site dock (pinned to bottom-4, about
                        // 3rem tall) reaches the right edge and would cover it, so the pill
                        // sits above it; from sm the dock is narrow enough to leave the
                        // corner free and the pill returns to the bottom. It steps aside as
                        // soon as the list is open: the panel closes itself through its own
                        // button, the sheet through its overlay.
                        'fixed bottom-20 right-4 z-30 gap-1.5 sm:bottom-5',
                        sidebarOpen && AnnotationSidebar && 'hidden',
                    )}
                    aria-label={
                        sidebarFailed
                            ? '批注列表加载失败，点击重试'
                            : `打开批注列表，共 ${annotationsApi.annotations.length} 条`
                    }
                    aria-busy={
                        (sidebarOpen && !AnnotationSidebar && !sidebarFailed) ||
                        undefined
                    }
                    onClick={() => {
                        if (sidebarFailed) retrySidebar();
                        setSidebarOpen(true);
                    }}
                >
                    <MessageSquareIcon aria-hidden />
                    <span className="tabular-nums" aria-hidden>
                        {annotationsApi.annotations.length}
                    </span>
                    <span className="sr-only">批注</span>
                </Button>

                {composer && AnnotationComposer ? (
                    <AnnotationComposer
                        anchor={composer.selection.rect}
                        selectedText={composer.selection.text.trim()}
                        pending={composerPending}
                        error={composerError}
                        onSubmit={(content) => void submitAnnotation(content)}
                        onCancel={cancelComposer}
                    />
                ) : null}

                {activeAnnotation && popoverAnchor && AnnotationPopover ? (
                    <AnnotationPopover
                        key={activeAnnotation.id}
                        annotation={activeAnnotation}
                        anchor={popoverAnchor}
                        orphaned={orphanedIds.has(activeAnnotation.id)}
                        comments={activeThread.thread?.comments ?? []}
                        commentsLoading={activeThread.status === 'loading'}
                        commentsError={activeThread.error}
                        replyCount={
                            replyCounts[activeAnnotation.id] ??
                            activeAnnotation.commentCount
                        }
                        onClose={() => setActiveId(null)}
                        onRetry={() => void threads.reload(activeAnnotation.id)}
                        onReply={(content, parentId) =>
                            replyToAnnotation(
                                activeAnnotation.id,
                                content,
                                parentId,
                            )
                        }
                        onDeleteComment={(commentId) =>
                            deleteComment(activeAnnotation.id, commentId)
                        }
                        onLikeComment={(comment) => void likeComment(comment)}
                    />
                ) : null}

                <p aria-live="polite" role="status" className="sr-only">
                    {composer && composerFailed
                        ? '批注编辑器加载失败，请再次点击添加批注。'
                        : popoverAnchor && popoverFailed
                          ? '批注详情加载失败，请再次打开。'
                          : statusMessage}
                </p>
            </div>
        </SessionContext.Provider>
    );
}
