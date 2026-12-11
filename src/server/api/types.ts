/**
 * API response DTOs that are not part of the annotations contract
 * (`src/features/annotations/types.ts`): pagination envelopes, admin dashboard
 * payloads and the activity feed.
 *
 * These are additive-only types — the contract shapes are re-used, never
 * redefined.
 */

import type {
    AnnotationDto,
    AnnotationReportDto,
    SessionUser,
} from '@/features/annotations/types';

export type Pagination = {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
};

export type AdminUserDto = SessionUser & {
    bannedReason: string | null;
    annotationCount: number;
    commentCount: number;
};

export type AdminActivityDto = {
    id: string;
    action: string;
    targetType: string | null;
    targetId: string | null;
    meta: Record<string, unknown> | null;
    createdAt: string;
    actor: {
        id: string;
        username: string;
        displayName: string;
    } | null;
};

export type AdminStats = {
    users: {
        total: number;
        admins: number;
        banned: number;
    };
    annotations: {
        total: number;
        active: number;
        hidden: number;
        deleted: number;
        orphaned: number;
        last7Days: number;
    };
    comments: {
        total: number;
        active: number;
        hidden: number;
        deleted: number;
        last7Days: number;
    };
    reports: {
        total: number;
        open: number;
        resolved: number;
        dismissed: number;
    };
};

export type AdminAnnotationsResponse = {
    annotations: AnnotationDto[];
    pagination: Pagination;
};

export type AdminUsersResponse = {
    users: AdminUserDto[];
    pagination: Pagination;
};

export type AdminReportsResponse = {
    reports: AnnotationReportDto[];
    pagination: Pagination;
};

export type AdminActivityResponse = {
    activity: AdminActivityDto[];
    pagination: Pagination;
};

export type AnnotationsListResponse = {
    annotations: AnnotationDto[];
    viewer: SessionUser | null;
};

/** Build the pagination envelope used by every paginated endpoint. */
export function buildPagination(
    page: number,
    pageSize: number,
    total: number,
): Pagination {
    return {
        page,
        pageSize,
        total,
        totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
    };
}
