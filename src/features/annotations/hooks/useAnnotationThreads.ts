'use client';

/**
 * Lazily loaded comment threads, one per annotation.
 *
 * A thread is fetched the first time the reader opens a highlight or a sidebar
 * card, then cached. Replies are appended optimistically and reconciled with the
 * server response; a failed reply is removed and the error is returned to the
 * composer so the text is not lost.
 */
import { useCallback, useMemo, useRef, useState } from 'react';

import * as api from '../api/client';
import type { AnnotationCommentDto, AnnotationThreadDto } from '../types';
import { useSession } from './useSession';

export type ThreadStatus = 'idle' | 'loading' | 'ready' | 'error';

export type ThreadState = {
    thread: AnnotationThreadDto | null;
    status: ThreadStatus;
    error: string | null;
};

export type ReplyResult =
    | { ok: true; comment: AnnotationCommentDto | null }
    | { ok: false; message: string };

export type DeleteCommentResult = { ok: true } | { ok: false; message: string };

export type UseAnnotationThreadsResult = {
    threads: Record<string, ThreadState>;
    ensure: (annotationId: string) => void;
    reload: (annotationId: string) => Promise<void>;
    reply: (
        annotationId: string,
        content: string,
        parentId?: string | null,
    ) => Promise<ReplyResult>;
    deleteComment: (
        commentId: string,
        annotationId: string,
    ) => Promise<DeleteCommentResult>;
    /** Toggle the viewer's like on one comment, optimistic with rollback. */
    setLike: (
        annotationId: string,
        commentId: string,
        liked: boolean,
    ) => Promise<DeleteCommentResult>;
};

const EMPTY_THREAD: ThreadState = { thread: null, status: 'idle', error: null };

const PENDING_COMMENT_PREFIX = 'pending-comment-';

let commentCounter = 0;

function nextPendingCommentId(): string {
    commentCounter += 1;
    return `${PENDING_COMMENT_PREFIX}${commentCounter}`;
}

export function useAnnotationThreads(): UseAnnotationThreadsResult {
    const session = useSession();
    const [threads, setThreads] = useState<Record<string, ThreadState>>({});
    const inFlight = useRef(
        new Map<string, Promise<AnnotationThreadDto | null>>(),
    );

    const fetchThread = useCallback(
        (annotationId: string): Promise<AnnotationThreadDto | null> => {
            // Concurrent callers share one request: a reply submitted while the thread
            // is still loading must wait for it instead of failing.
            const existing = inFlight.current.get(annotationId);
            if (existing) return existing;

            setThreads((previous) => ({
                ...previous,
                [annotationId]: {
                    thread: previous[annotationId]?.thread ?? null,
                    status: 'loading',
                    error: null,
                },
            }));

            const request = api
                .fetchAnnotationThread(annotationId)
                .then((thread) => {
                    setThreads((previous) => ({
                        ...previous,
                        [annotationId]: {
                            thread,
                            status: 'ready',
                            error: null,
                        },
                    }));
                    return thread;
                })
                .catch((error: unknown) => {
                    setThreads((previous) => ({
                        ...previous,
                        [annotationId]: {
                            thread: previous[annotationId]?.thread ?? null,
                            status: 'error',
                            error: api.toErrorMessage(error),
                        },
                    }));
                    return null;
                })
                .finally(() => {
                    inFlight.current.delete(annotationId);
                });

            inFlight.current.set(annotationId, request);
            return request;
        },
        [],
    );

    const setLike = useCallback(
        async (
            annotationId: string,
            commentId: string,
            liked: boolean,
        ): Promise<DeleteCommentResult> => {
            const current = threads[annotationId]?.thread;
            const target = current?.comments.find(
                (comment: AnnotationCommentDto) => comment.id === commentId,
            );
            if (!current || !target)
                return { ok: false, message: '评论不存在或已被删除' };

            const optimistic = {
                likeCount: Math.max(0, target.likeCount + (liked ? 1 : -1)),
                likedByMe: liked,
            };
            const patch = (values: Partial<AnnotationCommentDto>) =>
                setThreads((previous) => {
                    const state = previous[annotationId];
                    if (!state?.thread) return previous;
                    return {
                        ...previous,
                        [annotationId]: {
                            ...state,
                            thread: {
                                ...state.thread,
                                comments: state.thread.comments.map(
                                    (comment) =>
                                        comment.id === commentId
                                            ? { ...comment, ...values }
                                            : comment,
                                ),
                            },
                        },
                    };
                });

            patch(optimistic);
            try {
                const result = await api.setAnnotationCommentLike(
                    commentId,
                    liked,
                );
                patch({
                    likeCount: result.likeCount,
                    likedByMe: result.likedByMe,
                });
                return { ok: true };
            } catch (error) {
                patch({
                    likeCount: target.likeCount,
                    likedByMe: target.likedByMe,
                });
                return { ok: false, message: api.toErrorMessage(error) };
            }
        },
        [threads],
    );

    const ensure = useCallback(
        (annotationId: string) => {
            if (!annotationId || annotationId.startsWith('pending-')) return;
            const current = threads[annotationId];
            if (
                current &&
                (current.status === 'loading' || current.status === 'ready')
            )
                return;
            if (inFlight.current.has(annotationId)) return;
            void fetchThread(annotationId);
        },
        [fetchThread, threads],
    );

    const reload = useCallback(
        async (annotationId: string) => {
            await fetchThread(annotationId);
        },
        [fetchThread],
    );

    const reply = useCallback(
        async (
            annotationId: string,
            content: string,
            parentId: string | null = null,
        ): Promise<ReplyResult> => {
            let thread = threads[annotationId]?.thread ?? null;
            if (!thread) thread = await fetchThread(annotationId);
            if (!thread) {
                return { ok: false, message: '评论加载失败，请稍后重试。' };
            }

            const now = new Date().toISOString();
            const optimistic: AnnotationCommentDto = {
                id: nextPendingCommentId(),
                annotationId,
                parentId,
                content,
                status: 'active',
                createdAt: now,
                updatedAt: now,
                likeCount: 0,
                likedByMe: false,
                author: session.user
                    ? {
                          id: session.user.id,
                          username: session.user.username,
                          displayName: session.user.displayName,
                          avatarUrl: session.user.avatarUrl,
                          role: session.user.role,
                      }
                    : {
                          id: 'pending',
                          username: 'pending',
                          displayName: '我',
                          avatarUrl: null,
                          role: 'user',
                      },
                isMine: true,
                canDelete: true,
                canModerate: session.user?.role === 'admin',
            };

            setThreads((previous) => {
                const entry = previous[annotationId];
                if (!entry?.thread) return previous;
                return {
                    ...previous,
                    [annotationId]: {
                        ...entry,
                        thread: {
                            ...entry.thread,
                            comments: [...entry.thread.comments, optimistic],
                        },
                    },
                };
            });

            try {
                const created = await api.replyToAnnotation(annotationId, {
                    content,
                    parentId,
                });
                setThreads((previous) => {
                    const entry = previous[annotationId];
                    if (!entry?.thread) return previous;
                    return {
                        ...previous,
                        [annotationId]: {
                            ...entry,
                            thread: {
                                ...entry.thread,
                                comments: entry.thread.comments.map(
                                    (comment) =>
                                        comment.id === optimistic.id
                                            ? created
                                            : comment,
                                ),
                            },
                        },
                    };
                });
                return { ok: true, comment: created };
            } catch (error) {
                setThreads((previous) => {
                    const entry = previous[annotationId];
                    if (!entry?.thread) return previous;
                    return {
                        ...previous,
                        [annotationId]: {
                            ...entry,
                            thread: {
                                ...entry.thread,
                                comments: entry.thread.comments.filter(
                                    (comment) => comment.id !== optimistic.id,
                                ),
                            },
                        },
                    };
                });
                return { ok: false, message: api.toErrorMessage(error) };
            }
        },
        [fetchThread, session.user, threads],
    );

    const deleteComment = useCallback(
        async (
            commentId: string,
            annotationId: string,
        ): Promise<DeleteCommentResult> => {
            if (commentId.startsWith(PENDING_COMMENT_PREFIX)) {
                return { ok: false, message: '评论正在发布中，请稍后再试。' };
            }
            const removed =
                threads[annotationId]?.thread?.comments.find(
                    (comment) => comment.id === commentId,
                ) ?? null;

            setThreads((previous) => {
                const entry = previous[annotationId];
                if (!entry?.thread) return previous;
                return {
                    ...previous,
                    [annotationId]: {
                        ...entry,
                        thread: {
                            ...entry.thread,
                            comments: entry.thread.comments.filter(
                                (comment) => comment.id !== commentId,
                            ),
                        },
                    },
                };
            });

            try {
                await api.deleteComment(commentId);
                return { ok: true };
            } catch (error) {
                if (removed) {
                    const restore = removed;
                    setThreads((previous) => {
                        const entry = previous[annotationId];
                        if (!entry?.thread) return previous;
                        return {
                            ...previous,
                            [annotationId]: {
                                ...entry,
                                thread: {
                                    ...entry.thread,
                                    comments: [
                                        ...entry.thread.comments,
                                        restore,
                                    ],
                                },
                            },
                        };
                    });
                }
                return { ok: false, message: api.toErrorMessage(error) };
            }
        },
        [threads],
    );

    return useMemo(
        () => ({ threads, ensure, reload, reply, deleteComment, setLike }),
        [threads, ensure, reload, reply, deleteComment, setLike],
    );
}

export function readThreadState(
    threads: Record<string, ThreadState>,
    annotationId: string,
): ThreadState {
    return threads[annotationId] ?? EMPTY_THREAD;
}

export function threadCommentCount(
    threads: Record<string, ThreadState>,
    annotationId: string,
    fallback: number,
): number {
    const thread = threads[annotationId]?.thread;
    return thread ? thread.comments.length : fallback;
}
