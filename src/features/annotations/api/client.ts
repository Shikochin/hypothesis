/**
 * Typed fetch wrappers for the public annotation API.
 *
 * Every call:
 *   - sends the `X-CSRF-Token` header (double-submit cookie `hb_csrf`) on
 *     mutating requests,
 *   - parses the `{ data }` / `{ error }` envelope described in `docs/api.md`,
 *   - throws an {@link ApiError} that carries the server error code, so the UI
 *     can branch on `code` instead of on HTTP status strings.
 *
 * Responses are validated defensively: the backend is written in parallel with
 * this feature, so a slightly different (but compatible) payload shape must not
 * break the reading experience.
 */
import type {
    AnnotationCommentDto,
    AnnotationDto,
    AnnotationsListResponse,
    AnnotationThreadDto,
    ApiErrorCode,
    CreateAnnotationInput,
    CreateCommentInput,
    CreateReportInput,
    SessionUser,
} from '../types';

export const SESSION_PATH = '/api/auth/session';
export const LOGIN_PATH = '/api/auth/github';
export const CSRF_COOKIE = 'hb_csrf';
export const CSRF_HEADER = 'X-CSRF-Token';

const API_ERROR_CODES: readonly ApiErrorCode[] = [
    'unauthorized',
    'forbidden',
    'not_found',
    'validation_error',
    'rate_limited',
    'banned',
    'conflict',
    'server_error',
];

/** `{ user, csrfToken }` as returned by `GET /api/auth/session`. */
export type SessionPayload = {
    user: SessionUser | null;
    csrfToken: string;
};

export type RequestOptions = {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
    headers?: Record<string, string>;
};

type FailurePayload = {
    code: ApiErrorCode;
    message: string;
    fields?: Record<string, string>;
};

/** A structured API failure. `status === 0` means the request never reached the server. */
export class ApiError extends Error {
    readonly code: ApiErrorCode;
    readonly status: number;
    readonly fields: Record<string, string> | undefined;
    readonly retryAfterSeconds: number | null;

    constructor(input: {
        code: ApiErrorCode;
        message: string;
        status?: number;
        fields?: Record<string, string>;
        retryAfterSeconds?: number | null;
    }) {
        super(input.message);
        this.name = 'ApiError';
        this.code = input.code;
        this.status = input.status ?? 0;
        this.fields = input.fields;
        this.retryAfterSeconds = input.retryAfterSeconds ?? null;
    }
}

/** Human readable (zh-CN) message for any thrown value. */
export function toErrorMessage(error: unknown): string {
    if (error instanceof ApiError) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return '请求失败，请稍后重试。';
}

/** Field-level errors for form display, when the server sent any. */
export function toFieldErrors(
    error: unknown,
): Record<string, string> | undefined {
    return error instanceof ApiError ? error.fields : undefined;
}

export function isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
}

// ---------------------------------------------------------------- CSRF helper

let csrfTokenOverride: string | null = null;

/**
 * Remember the token returned by `/api/auth/session`. The cookie is the source
 * of truth; this is a fallback for browsers that refuse to expose it.
 */
export function setCsrfToken(token: string | null): void {
    csrfTokenOverride = token;
}

export function readCookie(name: string): string | null {
    if (typeof document === 'undefined' || !document.cookie) return null;
    for (const chunk of document.cookie.split(';')) {
        const separator = chunk.indexOf('=');
        if (separator === -1) continue;
        const key = chunk.slice(0, separator).trim();
        if (key !== name) continue;
        const raw = chunk.slice(separator + 1).trim();
        try {
            return decodeURIComponent(raw);
        } catch {
            return raw;
        }
    }
    return null;
}

export function getCsrfToken(): string | null {
    return readCookie(CSRF_COOKIE) ?? csrfTokenOverride;
}

/** Absolute-ish login URL that returns the reader to the current page. */
export function buildLoginUrl(returnTo?: string): string {
    const target =
        returnTo ??
        (typeof window !== 'undefined'
            ? `${window.location.pathname}${window.location.search}`
            : '/');
    return `${LOGIN_PATH}?returnTo=${encodeURIComponent(target)}`;
}

// ------------------------------------------------------------------- transport

/** Generic JSON transport over the `{ data } / { error }` envelope. */
export async function apiRequest<T>(
    path: string,
    options: RequestOptions = {},
): Promise<T> {
    const method = options.method ?? 'GET';
    const headers: Record<string, string> = {
        Accept: 'application/json',
        ...options.headers,
    };
    if (options.body !== undefined)
        headers['Content-Type'] = 'application/json';
    if (method !== 'GET') {
        const token = getCsrfToken();
        if (token) headers[CSRF_HEADER] = token;
    }

    let response: Response;
    try {
        response = await fetch(path, {
            method,
            headers,
            credentials: 'same-origin',
            cache: 'no-store',
            redirect: 'follow',
            body:
                options.body === undefined
                    ? undefined
                    : JSON.stringify(options.body),
            signal: options.signal,
        });
    } catch (error) {
        if (isAbortError(error)) throw error;
        throw new ApiError({
            code: 'server_error',
            status: 0,
            message: '网络连接失败，请检查网络后重试。',
        });
    }

    return parseResponse<T>(response);
}

async function parseResponse<T>(response: Response): Promise<T> {
    const raw = await response.text().catch(() => '');
    let payload: unknown = null;
    if (raw) {
        try {
            payload = JSON.parse(raw) as unknown;
        } catch {
            payload = null;
        }
    }

    const failure = extractFailure(payload);
    if (!response.ok || failure) {
        const status = response.status;
        throw new ApiError({
            status,
            code: failure ? failure.code : defaultCodeForStatus(status),
            message: failure
                ? failure.message
                : defaultMessageForStatus(status),
            fields: failure?.fields,
            retryAfterSeconds: parseRetryAfter(
                response.headers.get('Retry-After'),
            ),
        });
    }

    if (payload === null || payload === undefined) return undefined as T;
    if (isRecord(payload) && 'data' in payload) return payload.data as T;
    return payload as T;
}

function parseRetryAfter(value: string | null): number | null {
    if (!value) return null;
    const seconds = Number(value);
    return Number.isFinite(seconds) ? seconds : null;
}

function defaultCodeForStatus(status: number): ApiErrorCode {
    if (status === 401) return 'unauthorized';
    if (status === 403) return 'forbidden';
    if (status === 404) return 'not_found';
    if (status === 409) return 'conflict';
    if (status === 429) return 'rate_limited';
    return 'server_error';
}

function defaultMessageForStatus(status: number): string {
    if (status === 401) return '请先登录后再操作。';
    if (status === 403) return '没有权限执行该操作。';
    if (status === 404) return '内容不存在或已被删除。';
    if (status === 409) return '操作冲突，请刷新后重试。';
    if (status === 429) return '操作过于频繁，请稍后再试。';
    return '服务器开小差了，请稍后重试。';
}

function extractFailure(payload: unknown): FailurePayload | null {
    if (!isRecord(payload) || !isRecord(payload.error)) return null;
    const rawCode = payload.error.code;
    const code: ApiErrorCode =
        typeof rawCode === 'string' &&
        (API_ERROR_CODES as readonly string[]).includes(rawCode)
            ? (rawCode as ApiErrorCode)
            : 'server_error';
    const message =
        typeof payload.error.message === 'string' && payload.error.message
            ? payload.error.message
            : defaultMessageForStatus(500);
    const fields = isRecord(payload.error.fields)
        ? Object.fromEntries(
              Object.entries(payload.error.fields).filter(
                  (entry): entry is [string, string] =>
                      typeof entry[1] === 'string',
              ),
          )
        : undefined;
    return fields ? { code, message, fields } : { code, message };
}

// ------------------------------------------------------------------ validation

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSessionUser(value: unknown): value is SessionUser {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.username === 'string' &&
        typeof value.displayName === 'string'
    );
}

function isAnnotationLike(value: unknown): value is AnnotationDto {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.articleSlug === 'string' &&
        isRecord(value.selector) &&
        typeof value.selectedText === 'string'
    );
}

function isCommentLike(value: unknown): value is AnnotationCommentDto {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.annotationId === 'string' &&
        typeof value.content === 'string'
    );
}

/** Accept `{ annotation }` or the bare annotation object. */
function extractAnnotation(payload: unknown): AnnotationDto | null {
    if (isRecord(payload) && isAnnotationLike(payload.annotation))
        return payload.annotation;
    if (isAnnotationLike(payload)) return payload;
    return null;
}

function extractComment(payload: unknown): AnnotationCommentDto | null {
    if (isRecord(payload) && isCommentLike(payload.comment))
        return payload.comment;
    if (isCommentLike(payload)) return payload;
    return null;
}

function extractThread(payload: unknown): AnnotationThreadDto | null {
    const candidate =
        isRecord(payload) && isRecord(payload.thread)
            ? payload.thread
            : payload;
    if (!isRecord(candidate) || !isAnnotationLike(candidate.annotation))
        return null;
    const comments = Array.isArray(candidate.comments)
        ? candidate.comments.filter(isCommentLike)
        : [];
    return { annotation: candidate.annotation, comments };
}

// --------------------------------------------------------------------- reads

export async function fetchSession(
    options: { signal?: AbortSignal } = {},
): Promise<SessionPayload> {
    const data = await apiRequest<unknown>(SESSION_PATH, {
        signal: options.signal,
    });
    const record = isRecord(data) ? data : {};
    return {
        user: isSessionUser(record.user) ? record.user : null,
        csrfToken: typeof record.csrfToken === 'string' ? record.csrfToken : '',
    };
}

export async function listAnnotations(
    articleSlug: string,
    options: { signal?: AbortSignal } = {},
): Promise<AnnotationsListResponse> {
    const query = new URLSearchParams({ slug: articleSlug });
    const data = await apiRequest<unknown>(
        `/api/annotations?${query.toString()}`,
        {
            signal: options.signal,
        },
    );
    const record = isRecord(data) ? data : {};
    const annotations = Array.isArray(record.annotations)
        ? record.annotations.filter(isAnnotationLike)
        : [];
    return {
        annotations,
        viewer: isSessionUser(record.viewer) ? record.viewer : null,
    };
}

export async function fetchAnnotationThread(
    annotationId: string,
    options: { signal?: AbortSignal } = {},
): Promise<AnnotationThreadDto> {
    const data = await apiRequest<unknown>(
        `/api/annotations/${encodeURIComponent(annotationId)}`,
        { signal: options.signal },
    );
    const thread = extractThread(data);
    if (!thread) {
        throw new ApiError({
            code: 'server_error',
            status: 200,
            message: '服务器返回了无法识别的批注数据。',
        });
    }
    return thread;
}

// -------------------------------------------------------------------- writes

export async function createAnnotation(
    input: CreateAnnotationInput,
): Promise<AnnotationDto> {
    const data = await apiRequest<unknown>('/api/annotations', {
        method: 'POST',
        body: input,
    });
    const annotation = extractAnnotation(data);
    if (!annotation) {
        throw new ApiError({
            code: 'server_error',
            status: 200,
            message: '批注已提交，但服务器返回了无法识别的数据。',
        });
    }
    return annotation;
}

export async function replyToAnnotation(
    annotationId: string,
    input: Omit<CreateCommentInput, 'annotationId'>,
): Promise<AnnotationCommentDto> {
    const data = await apiRequest<unknown>(
        `/api/annotations/${encodeURIComponent(annotationId)}/comments`,
        {
            method: 'POST',
            body: { content: input.content, parentId: input.parentId ?? null },
        },
    );
    const comment = extractComment(data);
    if (!comment) {
        throw new ApiError({
            code: 'server_error',
            status: 200,
            message: '回复已提交，但服务器返回了无法识别的数据。',
        });
    }
    return comment;
}

export async function deleteAnnotation(annotationId: string): Promise<void> {
    await apiRequest<void>(
        `/api/annotations/${encodeURIComponent(annotationId)}`,
        {
            method: 'DELETE',
        },
    );
}

export async function deleteComment(commentId: string): Promise<void> {
    await apiRequest<void>(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
    });
}

export async function setAnnotationCommentLike(
    commentId: string,
    liked: boolean,
): Promise<{ likeCount: number; likedByMe: boolean }> {
    const data = await apiRequest<unknown>(
        `/api/comments/${encodeURIComponent(commentId)}/like`,
        {
            method: liked ? 'POST' : 'DELETE',
        },
    );
    if (
        !isRecord(data) ||
        typeof data.likeCount !== 'number' ||
        typeof data.likedByMe !== 'boolean'
    ) {
        throw new ApiError({
            code: 'server_error',
            status: 200,
            message: '服务器返回了无法识别的点赞数据。',
        });
    }
    return { likeCount: data.likeCount, likedByMe: data.likedByMe };
}

export async function reportContent(input: CreateReportInput): Promise<void> {
    await apiRequest<void>('/api/reports', { method: 'POST', body: input });
}
