/**
 * Status badges.
 *
 * Presentation (variant + Chinese label) comes from `lib/status.ts`; these
 * components only render it, so a status can never be shown with two different
 * colours in two tables.
 */

import type {
    AnnotationStatus,
    CommentStatus,
    ReportStatus,
    UserRole,
    UserStatus,
} from '@/features/annotations/types';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
    activityActionLabel,
    activityTargetLabel,
    annotationStatusPresentation,
    commentStatusPresentation,
    reportStatusPresentation,
    userRolePresentation,
    userStatusPresentation,
    type StatusPresentation,
} from '@/features/dashboard/lib/status';

export function StatusBadge({
    presentation,
    className,
}: {
    presentation: StatusPresentation;
    className?: string;
}) {
    return (
        <Badge variant={presentation.variant} className={className}>
            {presentation.label}
        </Badge>
    );
}

export function AnnotationStatusBadge({
    status,
}: {
    status: AnnotationStatus;
}) {
    return <StatusBadge presentation={annotationStatusPresentation(status)} />;
}

export function CommentStatusBadge({ status }: { status: CommentStatus }) {
    return <StatusBadge presentation={commentStatusPresentation(status)} />;
}

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
    return <StatusBadge presentation={reportStatusPresentation(status)} />;
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
    return <StatusBadge presentation={userStatusPresentation(status)} />;
}

export function UserRoleBadge({ role }: { role: UserRole }) {
    return <StatusBadge presentation={userRolePresentation(role)} />;
}

/** Activity action as a quiet chip, e.g. `隐藏批注`. */
export function ActivityActionBadge({
    action,
    targetType,
    className,
}: {
    action: string;
    targetType: string | null;
    className?: string;
}) {
    return (
        <span className={cn('inline-flex items-center gap-1.5', className)}>
            <Badge variant="soft">{activityActionLabel(action)}</Badge>
            <span className="text-[0.75rem] text-fg-subtle">
                {activityTargetLabel(targetType)}
            </span>
        </span>
    );
}
