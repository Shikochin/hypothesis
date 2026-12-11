/**
 * Row -> DTO mappers.
 *
 * Repositories return raw snake_case rows; the API only ever serialises the
 * camelCase DTOs declared in `src/features/annotations/types.ts`. Keeping the
 * translation in one file makes it impossible to leak a DB column (token hash,
 * IP hash, banned reason, …) by accidentally spreading a row into a response.
 */

import type { PostCommentDto } from '@/features/comments/types';
import type {
    AnnotationAuthor,
    AnnotationCommentDto,
    AnnotationDto,
    AnnotationReportDto,
    AnnotationSelector,
    AnnotationStatus,
    CommentStatus,
    ReportReason,
    ReportStatus,
    ReportTargetType,
    SessionUser,
    UserRole,
    UserStatus,
} from '@/features/annotations/types';

import type { AdminActivityDto, AdminUserDto } from '@/server/api/types';

import {
    canDelete,
    canModerate,
    isMine,
    isOrphaned,
} from '@/server/auth/permissions';

export type UserRow = {
    id: string;
    provider: string;
    provider_user_id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    role: string;
    status: string;
    banned_reason: string | null;
    created_at: string;
    updated_at: string;
};

export type AdminUserRow = UserRow & {
    annotation_count: number;
    comment_count: number;
};

export type PostCommentWithAuthorRow = {
    id: string;
    article_slug: string;
    parent_id: string | null;
    depth: number;
    content: string;
    status: string;
    created_at: string;
    updated_at: string;
    author_id: string;
    author_username: string;
    author_display_name: string;
    author_avatar_url: string | null;
    author_role: string;
};

export type SessionRow = {
    id: string;
    user_id: string;
    token_hash: string;
    user_agent: string | null;
    ip_hash: string | null;
    created_at: string;
    expires_at: string;
};

export type AnnotationWithAuthorRow = {
    id: string;
    article_slug: string;
    article_revision: string;
    content_hash: string;
    selector: string;
    selected_text: string;
    start_offset: number | null;
    end_offset: number | null;
    status: string;
    created_at: string;
    updated_at: string;
    comment_count: number;
    report_count: number;
    author_id: string;
    author_username: string;
    author_display_name: string;
    author_avatar_url: string | null;
    author_role: string;
};

export type CommentWithAuthorRow = {
    id: string;
    annotation_id: string;
    parent_id: string | null;
    content: string;
    depth: number;
    status: string;
    created_at: string;
    updated_at: string;
    author_id: string;
    author_username: string;
    author_display_name: string;
    author_avatar_url: string | null;
    author_role: string;
};

export type ReportWithContextRow = {
    id: string;
    target_type: string;
    target_id: string;
    reason: string;
    detail: string | null;
    status: string;
    created_at: string;
    resolved_at: string | null;
    reporter_id: string;
    reporter_username: string;
    reporter_display_name: string;
    reporter_avatar_url: string | null;
    reporter_role: string;
    target_excerpt: string | null;
    target_article_slug: string | null;
    target_status: string | null;
    /** Parent annotation of a reported comment; `null` for annotation targets. */
    target_annotation_id: string | null;
};

export type ActivityRow = {
    id: string;
    actor_id: string | null;
    action: string;
    target_type: string | null;
    target_id: string | null;
    meta: string | null;
    created_at: string;
    actor_username: string | null;
    actor_display_name: string | null;
};

/** Who is asking, reduced to the facts permission checks need. */
export type ViewerContext = {
    id: string;
    role: UserRole;
    status: UserStatus;
} | null;

const USER_ROLES: readonly UserRole[] = ['user', 'admin'];
const USER_STATUSES: readonly UserStatus[] = ['active', 'banned'];
const ANNOTATION_STATUSES: readonly AnnotationStatus[] = [
    'active',
    'hidden',
    'deleted',
    'orphaned',
];
const COMMENT_STATUSES: readonly CommentStatus[] = [
    'active',
    'hidden',
    'deleted',
];
const REPORT_TARGET_TYPES: readonly ReportTargetType[] = [
    'annotation',
    'comment',
];
const REPORT_STATUSES: readonly ReportStatus[] = [
    'open',
    'resolved',
    'dismissed',
];
const REPORT_REASONS: readonly ReportReason[] = [
    'spam',
    'harassment',
    'malicious_link',
    'inappropriate',
    'impersonation',
    'other',
];

function oneOf<T extends string>(
    values: readonly T[],
    value: string,
    fallback: T,
): T {
    return (values as readonly string[]).includes(value)
        ? (value as T)
        : fallback;
}

export function asUserRole(value: string): UserRole {
    return oneOf(USER_ROLES, value, 'user');
}

export function asUserStatus(value: string): UserStatus {
    return oneOf(USER_STATUSES, value, 'active');
}

export function asAnnotationStatus(value: string): AnnotationStatus {
    return oneOf(ANNOTATION_STATUSES, value, 'active');
}

export function asCommentStatus(value: string): CommentStatus {
    return oneOf(COMMENT_STATUSES, value, 'active');
}

export function asReportTargetType(value: string): ReportTargetType {
    return oneOf(REPORT_TARGET_TYPES, value, 'annotation');
}

export function asReportStatus(value: string): ReportStatus {
    return oneOf(REPORT_STATUSES, value, 'open');
}

export function asReportReason(value: string): ReportReason {
    return oneOf(REPORT_REASONS, value, 'other');
}

const EMPTY_SELECTOR: AnnotationSelector = {
    exact: '',
    prefix: '',
    suffix: '',
};

/** Parse the JSON encoded selector stored in `annotations.selector`. */
export function parseSelector(raw: string): AnnotationSelector {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null)
            return { ...EMPTY_SELECTOR };
        const record = parsed as Record<string, unknown>;
        const exact = typeof record.exact === 'string' ? record.exact : '';
        const prefix = typeof record.prefix === 'string' ? record.prefix : '';
        const suffix = typeof record.suffix === 'string' ? record.suffix : '';
        const selector: AnnotationSelector = { exact, prefix, suffix };
        if (typeof record.start === 'number') selector.start = record.start;
        if (typeof record.end === 'number') selector.end = record.end;
        return selector;
    } catch {
        return { ...EMPTY_SELECTOR };
    }
}

export function toSessionUser(row: UserRow): SessionUser {
    return {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        role: asUserRole(row.role),
        status: asUserStatus(row.status),
        createdAt: row.created_at,
    };
}

export function toViewer(row: UserRow | null): ViewerContext {
    if (row === null) return null;
    return {
        id: row.id,
        role: asUserRole(row.role),
        status: asUserStatus(row.status),
    };
}

export function toAnnotationAuthor(row: {
    author_id: string;
    author_username: string;
    author_display_name: string;
    author_avatar_url: string | null;
    author_role: string;
}): AnnotationAuthor {
    return {
        id: row.author_id,
        username: row.author_username,
        displayName: row.author_display_name,
        avatarUrl: row.author_avatar_url,
        role: asUserRole(row.author_role),
    };
}

export function toAnnotationDto(
    row: AnnotationWithAuthorRow,
    viewer: ViewerContext,
): AnnotationDto {
    const status = asAnnotationStatus(row.status);
    return {
        id: row.id,
        articleSlug: row.article_slug,
        articleRevision: row.article_revision,
        contentHash: row.content_hash,
        selector: parseSelector(row.selector),
        selectedText: row.selected_text,
        status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: toAnnotationAuthor(row),
        commentCount: row.comment_count,
        isMine: isMine(viewer, row.author_id),
        canDelete: canDelete(viewer, row.author_id),
        canModerate: canModerate(viewer),
        isOrphaned: isOrphaned(status),
        reportCount: row.report_count,
    };
}

export function toCommentDto(
    row: CommentWithAuthorRow,
    viewer: ViewerContext,
    likes: { count: number; liked: boolean } = { count: 0, liked: false },
): AnnotationCommentDto {
    return {
        id: row.id,
        annotationId: row.annotation_id,
        parentId: row.parent_id,
        content: row.content,
        status: asCommentStatus(row.status),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: toAnnotationAuthor(row),
        likeCount: likes.count,
        likedByMe: likes.liked,
        isMine: isMine(viewer, row.author_id),
        canDelete: canDelete(viewer, row.author_id),
        canModerate: canModerate(viewer),
    };
}

function excerpt(value: string | null, max = 200): string {
    if (value === null) return '';
    const trimmed = value.trim();
    return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max)}…`;
}

/** Article comment -> DTO. Same visibility flags as annotation comments. */
export function toPostCommentDto(
    row: PostCommentWithAuthorRow,
    viewer: ViewerContext,
    likes: { count: number; liked: boolean } = { count: 0, liked: false },
): PostCommentDto {
    return {
        id: row.id,
        articleSlug: row.article_slug,
        parentId: row.parent_id,
        content: row.content,
        status: asCommentStatus(row.status),
        depth: row.depth,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: toAnnotationAuthor(row),
        likeCount: likes.count,
        likedByMe: likes.liked,
        isMine: isMine(viewer, row.author_id),
        canDelete: canDelete(viewer, row.author_id),
    };
}

export function toReportDto(row: ReportWithContextRow): AnnotationReportDto {
    const target =
        row.target_excerpt === null && row.target_status === null
            ? null
            : {
                  excerpt: excerpt(row.target_excerpt),
                  articleSlug: row.target_article_slug,
                  status: row.target_status ?? 'unknown',
              };
    return {
        id: row.id,
        targetType: asReportTargetType(row.target_type),
        targetId: row.target_id,
        reason: asReportReason(row.reason),
        detail: row.detail,
        status: asReportStatus(row.status),
        createdAt: row.created_at,
        resolvedAt: row.resolved_at,
        reporter: toAnnotationAuthor({
            author_id: row.reporter_id,
            author_username: row.reporter_username,
            author_display_name: row.reporter_display_name,
            author_avatar_url: row.reporter_avatar_url,
            author_role: row.reporter_role,
        }),
        target,
    };
}

export function parseMeta(raw: string | null): Record<string, unknown> | null {
    if (raw === null) return null;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null) return null;
        return parsed as Record<string, unknown>;
    } catch {
        return null;
    }
}

export function toAdminUserDto(row: AdminUserRow): AdminUserDto {
    return {
        ...toSessionUser(row),
        bannedReason: row.banned_reason,
        annotationCount: row.annotation_count,
        commentCount: row.comment_count,
    };
}

export function toActivityDto(row: ActivityRow): AdminActivityDto {
    return {
        id: row.id,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        meta: parseMeta(row.meta),
        createdAt: row.created_at,
        actor:
            row.actor_id === null
                ? null
                : {
                      id: row.actor_id,
                      username: row.actor_username ?? '',
                      displayName: row.actor_display_name ?? '',
                  },
    };
}
