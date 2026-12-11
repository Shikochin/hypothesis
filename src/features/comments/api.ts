/**
 * Typed fetch wrappers for the article comment API.
 *
 * Transport, CSRF header and the `{ data } / { error }` envelope are shared with
 * the annotation client; this module only adds the post-comment shapes and the
 * defensive parsing a public read endpoint needs.
 */

import { apiRequest } from '../annotations/api/client';
import type { CreatePostCommentInput, PostCommentDto } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

export function isPostCommentDto(value: unknown): value is PostCommentDto {
    if (!isRecord(value)) return false;
    const author = value.author;
    return (
        typeof value.id === 'string' &&
        typeof value.content === 'string' &&
        (value.parentId === null || typeof value.parentId === 'string') &&
        (value.status === 'active' ||
            value.status === 'hidden' ||
            value.status === 'deleted') &&
        typeof value.depth === 'number' &&
        typeof value.likeCount === 'number' &&
        typeof value.likedByMe === 'boolean' &&
        typeof value.createdAt === 'string' &&
        isRecord(author) &&
        typeof author.displayName === 'string' &&
        typeof value.isMine === 'boolean' &&
        typeof value.canDelete === 'boolean'
    );
}

function parseComments(data: unknown): PostCommentDto[] {
    const list =
        isRecord(data) && Array.isArray(data.comments) ? data.comments : [];
    return list.filter(isPostCommentDto);
}

export async function listPostComments(
    articleSlug: string,
    options: { signal?: AbortSignal } = {},
): Promise<PostCommentDto[]> {
    const data = await apiRequest<unknown>(
        `/api/posts/${encodeURIComponent(articleSlug)}/comments`,
        { signal: options.signal },
    );
    return parseComments(data);
}

export async function createPostComment(
    articleSlug: string,
    input: CreatePostCommentInput,
): Promise<PostCommentDto> {
    const data = await apiRequest<unknown>(
        `/api/posts/${encodeURIComponent(articleSlug)}/comments`,
        { method: 'POST', body: input },
    );
    if (!isPostCommentDto(data)) {
        throw new Error('服务器返回了无法识别的评论数据。');
    }
    return data;
}

export async function setPostCommentLike(
    articleSlug: string,
    commentId: string,
    liked: boolean,
): Promise<{ likeCount: number; likedByMe: boolean }> {
    const data = await apiRequest<unknown>(
        `/api/posts/${encodeURIComponent(articleSlug)}/comments/${encodeURIComponent(commentId)}/like`,
        { method: liked ? 'POST' : 'DELETE' },
    );
    if (
        !isRecord(data) ||
        typeof data.likeCount !== 'number' ||
        typeof data.likedByMe !== 'boolean'
    ) {
        throw new Error('服务器返回了无法识别的点赞数据。');
    }
    return { likeCount: data.likeCount, likedByMe: data.likedByMe };
}

export async function deletePostComment(
    articleSlug: string,
    commentId: string,
): Promise<void> {
    await apiRequest<void>(
        `/api/posts/${encodeURIComponent(articleSlug)}/comments/${encodeURIComponent(commentId)}`,
        { method: 'DELETE' },
    );
}
