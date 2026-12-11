/**
 * Response helpers.
 *
 * Every API response is `{ data }` or `{ error: { code, message, fields? } }`
 * and is always `Cache-Control: no-store` (see docs/api.md).
 */

import type { ApiErrorCode } from '@/features/annotations/types';

const NO_STORE = 'no-store';

/** `Cache-Control: no-store, max-age=0` for every API response. */
export function noStore(init?: HeadersInit): Headers {
    const headers = new Headers(init);
    headers.set('Cache-Control', `${NO_STORE}, max-age=0`);
    return headers;
}

export type JsonInit = {
    status?: number;
    headers?: HeadersInit;
};

/** `{ data }` response with no-store caching. */
export function json<T>(data: T, init: JsonInit = {}): Response {
    return new Response(JSON.stringify({ data }), {
        status: init.status ?? 200,
        headers: noStore({
            'Content-Type': 'application/json; charset=utf-8',
            ...(init.headers === undefined
                ? {}
                : Object.fromEntries(new Headers(init.headers))),
        }),
    });
}

/** `{ error: { code, message, fields? } }` response with no-store caching. */
export function apiError(
    code: ApiErrorCode,
    message: string,
    status: number,
    fields?: Record<string, string>,
): Response {
    const error: {
        code: ApiErrorCode;
        message: string;
        fields?: Record<string, string>;
    } = {
        code,
        message,
    };
    if (fields !== undefined && Object.keys(fields).length > 0) {
        error.fields = fields;
    }
    return new Response(JSON.stringify({ error }), {
        status,
        headers: noStore({ 'Content-Type': 'application/json; charset=utf-8' }),
    });
}

export const API_ERRORS = {
    unauthorized: (message = '请先登录后再执行此操作') =>
        apiError('unauthorized', message, 401),
    forbidden: (message = '没有权限执行此操作') =>
        apiError('forbidden', message, 403),
    banned: (message = '账号已被封禁，无法执行此操作') =>
        apiError('banned', message, 403),
    notFound: (message = '内容不存在或已被删除') =>
        apiError('not_found', message, 404),
    conflict: (message = '该操作已存在') => apiError('conflict', message, 409),
    validation: (message = '请求参数不合法', fields?: Record<string, string>) =>
        apiError('validation_error', message, 400, fields),
    csrf: () =>
        apiError('validation_error', '请求校验失败，请刷新页面后重试', 403),
    rateLimited: (retryAfterSeconds: number) =>
        apiError(
            'rate_limited',
            `操作过于频繁，请在 ${Math.max(1, Math.ceil(retryAfterSeconds))} 秒后重试`,
            429,
        ),
    server: (message = '服务器内部错误，请稍后重试') =>
        apiError('server_error', message, 500),
    unavailable: (message = '服务暂不可用，请稍后重试') =>
        apiError('server_error', message, 503),
} as const;
