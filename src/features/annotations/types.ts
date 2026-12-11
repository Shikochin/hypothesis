/**
 * Domain types for the public annotation system.
 *
 * This file is the contract between:
 *   - the API route handlers (`src/app/api/**`)
 *   - the client feature (`src/features/annotations/**`)
 *   - the community dashboard (`src/app/admin/**`)
 *
 * Permission flags (`isMine`, `canModerate`, …) are always computed on the
 * server for the current viewer. The client must not re-derive them.
 */

/** W3C-style text quote selector plus optional character offsets. */
export type AnnotationSelector = {
    /** The selected text, exactly as it appears in the article body. */
    exact: string;
    /** Up to 40 characters before the selection. */
    prefix: string;
    /** Up to 40 characters after the selection. */
    suffix: string;
    /** Character offset from the start of the article text at creation time. */
    start?: number;
    end?: number;
};

export type AnnotationStatus = 'active' | 'hidden' | 'deleted' | 'orphaned';
export type CommentStatus = 'active' | 'hidden' | 'deleted';
export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'banned';

export type AnnotationAuthor = {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: UserRole;
};

/** The signed-in user as returned by `/api/auth/session`. */
export type SessionUser = {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: UserRole;
    status: UserStatus;
    createdAt: string;
};

export type AnnotationCommentDto = {
    id: string;
    annotationId: string;
    parentId: string | null;
    content: string;
    status: CommentStatus;
    createdAt: string;
    updatedAt: string;
    author: AnnotationAuthor;
    /** Derived likes, never stored on the comment row. */
    likeCount: number;
    likedByMe: boolean;
    /** Viewer-relative permission flags. */
    isMine: boolean;
    canDelete: boolean;
    canModerate: boolean;
};

export type AnnotationDto = {
    id: string;
    articleSlug: string;
    /** Content hash of the article at the time the annotation was created. */
    articleRevision: string;
    contentHash: string;
    selector: AnnotationSelector;
    selectedText: string;
    status: AnnotationStatus;
    createdAt: string;
    updatedAt: string;
    author: AnnotationAuthor;
    /** Number of comments in the thread, including the opening comment. */
    commentCount: number;
    isMine: boolean;
    canDelete: boolean;
    canModerate: boolean;
    /** True when the anchor could not be re-located in the current article text. */
    isOrphaned: boolean;
    reportCount: number;
};

export type ReportTargetType = 'annotation' | 'comment';

export type ReportReason =
    | 'spam'
    | 'harassment'
    | 'malicious_link'
    | 'inappropriate'
    | 'impersonation'
    | 'other';

export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export type AnnotationReportDto = {
    id: string;
    targetType: ReportTargetType;
    targetId: string;
    reason: ReportReason;
    detail: string | null;
    status: ReportStatus;
    createdAt: string;
    resolvedAt: string | null;
    reporter: AnnotationAuthor;
    /** Snapshot of the reported content, for the moderation queue. */
    target: {
        excerpt: string;
        articleSlug: string | null;
        status: string;
    } | null;
};

/** A comment thread as returned by `GET /api/annotations/:id`. */
export type AnnotationThreadDto = {
    annotation: AnnotationDto;
    comments: AnnotationCommentDto[];
};

export type AnnotationsListResponse = {
    annotations: AnnotationDto[];
    viewer: SessionUser | null;
};

export type CreateAnnotationInput = {
    articleSlug: string;
    contentHash: string;
    selectedText: string;
    selector: AnnotationSelector;
    /** Body of the opening comment. */
    content: string;
};

export type CreateCommentInput = {
    annotationId: string;
    parentId?: string | null;
    content: string;
};

export type CreateReportInput = {
    targetType: ReportTargetType;
    targetId: string;
    reason: ReportReason;
    detail?: string | null;
};

export type ApiSuccess<T> = { data: T };

export type ApiFailure = {
    error: {
        code: ApiErrorCode;
        message: string;
        /** Field level problems for form display. */
        fields?: Record<string, string>;
    };
};

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export type ApiErrorCode =
    | 'unauthorized'
    | 'forbidden'
    | 'not_found'
    | 'validation_error'
    | 'rate_limited'
    | 'banned'
    | 'conflict'
    | 'server_error';

/** Limits shared by client validation and server enforcement. */
export const ANNOTATION_LIMITS = {
    /** Maximum length of the opening comment. */
    contentMax: 2000,
    contentMin: 1,
    /** Length of the quoted text. */
    selectedTextMax: 600,
    /** Context stored on each side of the quote. */
    contextLength: 40,
    /** Maximum nesting depth of replies (opening comment = depth 1). */
    replyDepthMax: 3,
    /** Comments allowed per annotation thread. */
    commentsPerThread: 200,
} as const;

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
    spam: '垃圾信息',
    harassment: '骚扰或攻击',
    malicious_link: '恶意链接',
    inappropriate: '不当内容',
    impersonation: '冒充他人',
    other: '其他',
};

export const ANNOTATION_STATUS_LABELS: Record<AnnotationStatus, string> = {
    active: '正常',
    hidden: '已隐藏',
    deleted: '已删除',
    orphaned: '定位失效',
};
