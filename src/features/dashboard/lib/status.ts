/**
 * Status → presentation mapping for the whole dashboard.
 *
 * Pure data (no JSX) so the mapping can be unit-tested; the `StatusBadge`
 * component only renders what these functions return. Labels come from the
 * annotation DTO contract, so the dashboard and the public site can never
 * disagree about what "orphaned" is called.
 */

import type { ComponentProps } from 'react';

import type {
    AnnotationStatus,
    CommentStatus,
    ReportReason,
    ReportStatus,
    ReportTargetType,
    UserRole,
    UserStatus,
} from '@/features/annotations/types';
import {
    ANNOTATION_STATUS_LABELS,
    REPORT_REASON_LABELS,
} from '@/features/annotations/types';
import { Badge } from '@/components/ui/badge';

type BadgeVariant = NonNullable<ComponentProps<typeof Badge>['variant']>;

export type StatusPresentation = {
    variant: BadgeVariant;
    label: string;
};

const ANNOTATION_BADGE: Record<AnnotationStatus, BadgeVariant> = {
    active: 'success',
    hidden: 'warning',
    deleted: 'danger',
    orphaned: 'outline',
};

const COMMENT_BADGE: Record<CommentStatus, BadgeVariant> = {
    active: 'soft',
    hidden: 'warning',
    deleted: 'danger',
};

const REPORT_BADGE: Record<ReportStatus, BadgeVariant> = {
    open: 'warning',
    resolved: 'success',
    dismissed: 'outline',
};

const USER_STATUS_BADGE: Record<UserStatus, BadgeVariant> = {
    active: 'success',
    banned: 'danger',
};

const USER_ROLE_BADGE: Record<UserRole, BadgeVariant> = {
    admin: 'accent',
    user: 'outline',
};

export const COMMENT_STATUS_LABELS: Record<CommentStatus, string> = {
    active: '正常',
    hidden: '已隐藏',
    deleted: '已删除',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
    open: '待处理',
    resolved: '已处理',
    dismissed: '已驳回',
};

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
    active: '正常',
    banned: '已封禁',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
    admin: '管理员',
    user: '用户',
};

export function annotationStatusPresentation(
    status: AnnotationStatus,
): StatusPresentation {
    return {
        variant: ANNOTATION_BADGE[status],
        label: ANNOTATION_STATUS_LABELS[status],
    };
}

export function commentStatusPresentation(
    status: CommentStatus,
): StatusPresentation {
    return {
        variant: COMMENT_BADGE[status],
        label: COMMENT_STATUS_LABELS[status],
    };
}

export function reportStatusPresentation(
    status: ReportStatus,
): StatusPresentation {
    return {
        variant: REPORT_BADGE[status],
        label: REPORT_STATUS_LABELS[status],
    };
}

export function userStatusPresentation(status: UserStatus): StatusPresentation {
    return {
        variant: USER_STATUS_BADGE[status],
        label: USER_STATUS_LABELS[status],
    };
}

export function userRolePresentation(role: UserRole): StatusPresentation {
    return { variant: USER_ROLE_BADGE[role], label: USER_ROLE_LABELS[role] };
}

const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
    annotation: '批注',
    comment: '评论',
};

/** "批注" / "评论" — the noun a moderator sees in the queue. */
export function reportTargetTypeLabel(type: ReportTargetType): string {
    return REPORT_TARGET_LABELS[type];
}

/** Chinese label for a report reason; unknown values fall back to "其他". */
export function reportReasonLabel(reason: ReportReason | string): string {
    if (reason in REPORT_REASON_LABELS) {
        return REPORT_REASON_LABELS[reason as ReportReason];
    }
    return REPORT_REASON_LABELS.other;
}

/**
 * Display labels for `activity_log.action`.
 *
 * Mirrors `ACTIVITY_ACTIONS` in `src/server/activity-log.ts`; the dashboard
 * reads the log but must not import server code into a presentational module.
 * Unknown actions fall back to the raw string so a new action is still visible.
 */
export const ACTIVITY_ACTION_LABELS = {
    'annotation.created': '新建批注',
    'annotation.deleted': '删除批注',
    'annotation.hidden': '隐藏批注',
    'annotation.restored': '恢复批注',
    'comment.created': '新建评论',
    'comment.deleted': '删除评论',
    'comment.hidden': '隐藏评论',
    'comment.restored': '恢复评论',
    'user.banned': '封禁用户',
    'user.unbanned': '解除封禁',
    'user.role_changed': '调整角色',
    'report.created': '提交举报',
    'report.resolved': '处理举报',
    'report.dismissed': '驳回举报',
} as const;

export function activityActionLabel(action: string): string {
    if (action in ACTIVITY_ACTION_LABELS) {
        return ACTIVITY_ACTION_LABELS[
            action as keyof typeof ACTIVITY_ACTION_LABELS
        ];
    }
    return action;
}

const ACTIVITY_TARGET_LABELS: Record<string, string> = {
    annotation: '批注',
    comment: '评论',
    user: '用户',
    report: '举报',
};

/** "批注" / "用户" / "系统" for an `activity_log` row. */
export function activityTargetLabel(targetType: string | null): string {
    if (targetType === null || targetType === '') return '系统';
    return ACTIVITY_TARGET_LABELS[targetType] ?? targetType;
}
