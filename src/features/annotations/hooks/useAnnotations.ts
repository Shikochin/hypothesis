'use client';

/**
 * Annotation list for one article, with optimistic create/delete.
 *
 * Failure is a first-class state: the article stays readable, the toolbar keeps
 * working, and the sidebar shows a quiet error with a retry action.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import * as api from '../api/client';
import type {
    ApiErrorCode,
    AnnotationDto,
    CreateAnnotationInput,
    SessionUser,
} from '../types';
import { useSession } from './useSession';

/** Temp ids are identifiable so the UI can render a pending state. */
export const PENDING_ID_PREFIX = 'pending-';

export type AnnotationsStatus = 'loading' | 'ready' | 'error';

export type CreateAnnotationResult =
    | { ok: true; annotation: AnnotationDto }
    | {
          ok: false;
          message: string;
          code: ApiErrorCode | null;
          fields: Record<string, string> | undefined;
      };

export type DeleteAnnotationResult =
    { ok: true } | { ok: false; message: string; code: ApiErrorCode | null };

export type UseAnnotationsOptions = {
    articleSlug: string;
    contentHash: string;
    /** Disable the fetch entirely (e.g. while the article body is still mounting). */
    enabled?: boolean;
};

export type UseAnnotationsResult = {
    annotations: AnnotationDto[];
    viewer: SessionUser | null;
    status: AnnotationsStatus;
    error: string | null;
    reload: () => void;
    create: (input: CreateAnnotationInput) => Promise<CreateAnnotationResult>;
    remove: (annotationId: string) => Promise<DeleteAnnotationResult>;
    /** Keep the sidebar reply counter in sync with the thread cache. */
    updateCommentCount: (annotationId: string, count: number) => void;
    isPending: (annotationId: string) => boolean;
};

type ListState = {
    annotations: AnnotationDto[];
    viewer: SessionUser | null;
    status: AnnotationsStatus;
    error: string | null;
};

let pendingCounter = 0;

function nextPendingId(): string {
    pendingCounter += 1;
    const random =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return `${PENDING_ID_PREFIX}${pendingCounter}-${random}`;
}

function buildPendingAnnotation(
    input: CreateAnnotationInput,
    author: SessionUser | null,
): AnnotationDto {
    const now = new Date().toISOString();
    return {
        id: nextPendingId(),
        articleSlug: input.articleSlug,
        articleRevision: input.contentHash,
        contentHash: input.contentHash,
        selector: input.selector,
        selectedText: input.selectedText,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        author: author
            ? {
                  id: author.id,
                  username: author.username,
                  displayName: author.displayName,
                  avatarUrl: author.avatarUrl,
                  role: author.role,
              }
            : {
                  id: 'pending',
                  username: 'pending',
                  displayName: '我',
                  avatarUrl: null,
                  role: 'user',
              },
        commentCount: 1,
        isMine: true,
        canDelete: true,
        canModerate: author?.role === 'admin',
        isOrphaned: false,
        reportCount: 0,
    };
}

function errorCodeOf(error: unknown): ApiErrorCode | null {
    return error instanceof api.ApiError ? error.code : null;
}

export function useAnnotations(
    options: UseAnnotationsOptions,
): UseAnnotationsResult {
    const { articleSlug, contentHash, enabled = true } = options;
    const session = useSession();

    const [state, setState] = useState<ListState>({
        annotations: [],
        viewer: null,
        status: 'loading',
        error: null,
    });
    const [reloadKey, setReloadKey] = useState(0);
    const annotationsRef = useRef<AnnotationDto[]>([]);

    useEffect(() => {
        annotationsRef.current = state.annotations;
    }, [state.annotations]);

    useEffect(() => {
        if (!enabled || !articleSlug) return undefined;
        const controller = new AbortController();
        let active = true;

        setState((previous) => ({
            ...previous,
            status:
                previous.annotations.length > 0 ? previous.status : 'loading',
            error: null,
        }));

        api.listAnnotations(articleSlug, { signal: controller.signal })
            .then((payload) => {
                if (!active) return;
                setState({
                    annotations: payload.annotations,
                    viewer: payload.viewer,
                    status: 'ready',
                    error: null,
                });
            })
            .catch((error: unknown) => {
                if (!active || api.isAbortError(error)) return;
                setState((previous) => ({
                    ...previous,
                    status: 'error',
                    error: api.toErrorMessage(error),
                }));
            });

        return () => {
            active = false;
            controller.abort();
        };
    }, [articleSlug, contentHash, enabled, reloadKey]);

    const reload = useCallback(() => {
        setReloadKey((key) => key + 1);
    }, []);

    const create = useCallback(
        async (
            input: CreateAnnotationInput,
        ): Promise<CreateAnnotationResult> => {
            const pending = buildPendingAnnotation(input, session.user);
            setState((previous) => ({
                ...previous,
                annotations: [...previous.annotations, pending],
            }));

            try {
                const created = await api.createAnnotation(input);
                setState((previous) => ({
                    ...previous,
                    annotations: previous.annotations.map((item) =>
                        item.id === pending.id ? created : item,
                    ),
                }));
                return { ok: true, annotation: created };
            } catch (error) {
                setState((previous) => ({
                    ...previous,
                    annotations: previous.annotations.filter(
                        (item) => item.id !== pending.id,
                    ),
                }));
                return {
                    ok: false,
                    message: api.toErrorMessage(error),
                    code: errorCodeOf(error),
                    fields: api.toFieldErrors(error),
                };
            }
        },
        [session.user],
    );

    const remove = useCallback(
        async (annotationId: string): Promise<DeleteAnnotationResult> => {
            if (annotationId.startsWith(PENDING_ID_PREFIX)) {
                return {
                    ok: false,
                    message: '批注正在发布中，请稍后再试。',
                    code: null,
                };
            }
            const target = annotationsRef.current.find(
                (item) => item.id === annotationId,
            );
            setState((previous) => ({
                ...previous,
                annotations: previous.annotations.filter(
                    (item) => item.id !== annotationId,
                ),
            }));

            try {
                await api.deleteAnnotation(annotationId);
                return { ok: true };
            } catch (error) {
                if (target) {
                    setState((previous) => ({
                        ...previous,
                        annotations: previous.annotations.some(
                            (item) => item.id === target.id,
                        )
                            ? previous.annotations
                            : [...previous.annotations, target],
                    }));
                }
                return {
                    ok: false,
                    message: api.toErrorMessage(error),
                    code: errorCodeOf(error),
                };
            }
        },
        [],
    );

    const updateCommentCount = useCallback(
        (annotationId: string, count: number) => {
            setState((previous) => {
                const target = previous.annotations.find(
                    (item) => item.id === annotationId,
                );
                if (!target || target.commentCount === count) return previous;
                return {
                    ...previous,
                    annotations: previous.annotations.map((item) =>
                        item.id === annotationId
                            ? { ...item, commentCount: count }
                            : item,
                    ),
                };
            });
        },
        [],
    );

    const isPending = useCallback(
        (annotationId: string) => annotationId.startsWith(PENDING_ID_PREFIX),
        [],
    );

    return {
        annotations: state.annotations,
        viewer: state.viewer ?? session.user,
        status: state.status,
        error: state.error,
        reload,
        create,
        remove,
        updateCommentCount,
        isPending,
    };
}
