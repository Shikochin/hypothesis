/**
 * Client transport for comment images.
 *
 * Multipart, so it cannot go through the JSON helper: only the CSRF header and
 * the `{ data } / { error }` envelope are shared with the annotation client.
 */

import {
    ApiError,
    CSRF_HEADER,
    getCsrfToken,
} from '@/features/annotations/api/client';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export async function uploadImage(file: File): Promise<string> {
    const body = new FormData();
    body.append('file', file);

    const headers: Record<string, string> = {};
    const token = getCsrfToken();
    if (token) headers[CSRF_HEADER] = token;

    let response: Response;
    try {
        response = await fetch('/api/uploads', {
            method: 'POST',
            body,
            headers,
            credentials: 'same-origin',
        });
    } catch {
        throw new ApiError({
            code: 'server_error',
            status: 0,
            message: '图片上传失败，请检查网络。',
        });
    }

    const payload = (await response.json().catch(() => null)) as {
        data?: { url?: unknown };
        error?: { code?: string; message?: string };
    } | null;

    if (!response.ok || payload?.error !== undefined) {
        throw new ApiError({
            code: 'validation_error',
            status: response.status,
            message: payload?.error?.message ?? '图片上传失败',
        });
    }

    const url = payload?.data?.url;
    if (typeof url !== 'string' || url.length === 0) {
        throw new ApiError({
            code: 'server_error',
            status: response.status,
            message: '图片地址无效',
        });
    }
    return url;
}
