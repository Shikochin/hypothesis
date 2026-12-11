/**
 * Article comments.
 *
 * The site owns these: identity is the session cookie (GitHub OAuth), storage
 * is D1, and the shape mirrors the annotation thread DTOs so the same avatar /
 * badge / relative-time primitives apply. Replies nest: a top-level comment is
 * depth 1, and each reply adds one level up to `replyDepthMax` (the UI stops
 * indenting sooner than that and flattens the rest).
 */

import type { AnnotationAuthor, CommentStatus } from '../annotations/types';

export type PostCommentDto = {
    id: string;
    articleSlug: string;
    parentId: string | null;
    content: string;
    status: CommentStatus;
    /** 1 for a top-level comment, +1 per reply. */
    depth: number;
    createdAt: string;
    updatedAt: string;
    author: AnnotationAuthor;
    /** Derived likes, never stored on the comment row. */
    likeCount: number;
    /** True when the current viewer has liked it. */
    likedByMe: boolean;
    /** True when the current viewer wrote it. */
    isMine: boolean;
    /** True when the current viewer may soft delete it (author or admin). */
    canDelete: boolean;
};

export type PostCommentsResponse = {
    comments: PostCommentDto[];
};

export type CreatePostCommentInput = {
    content: string;
    parentId?: string | null;
};

export const POST_COMMENT_LIMITS = {
    /** Hard stop for reply chains; the UI flattens visually after a few levels. */
    replyDepthMax: 8,
    /** Total comments per article, hidden ones excluded. */
    perArticleMax: 500,
} as const;
