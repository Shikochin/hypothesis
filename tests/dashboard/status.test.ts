import { describe, expect, it } from 'vitest';

import {
    ACTIVITY_ACTION_LABELS,
    activityActionLabel,
    activityTargetLabel,
    annotationStatusPresentation,
    COMMENT_STATUS_LABELS,
    commentStatusPresentation,
    reportReasonLabel,
    reportStatusPresentation,
    REPORT_STATUS_LABELS,
    reportTargetTypeLabel,
    USER_ROLE_LABELS,
    USER_STATUS_LABELS,
    userRolePresentation,
    userStatusPresentation,
} from '@/features/dashboard/lib/status';

const ANNOTATION_STATUSES = [
    'active',
    'hidden',
    'deleted',
    'orphaned',
] as const;
const COMMENT_STATUSES = ['active', 'hidden', 'deleted'] as const;
const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
const USER_STATUSES = ['active', 'banned'] as const;
const USER_ROLES = ['user', 'admin'] as const;

describe('annotation status badges', () => {
    it('maps every status to a distinct badge variant and a shared label', () => {
        const variants = ANNOTATION_STATUSES.map((status) => {
            const presentation = annotationStatusPresentation(status);
            expect(presentation.label).not.toBe('');
            return presentation.variant;
        });
        expect(variants).toEqual(['success', 'warning', 'danger', 'outline']);
    });

    it('uses the contract labels from the annotation DTO module', () => {
        expect(annotationStatusPresentation('active').label).toBe('正常');
        expect(annotationStatusPresentation('hidden').label).toBe('已隐藏');
        expect(annotationStatusPresentation('orphaned').label).toBe('定位失效');
    });
});

describe('comment, report and user badges', () => {
    it('labels every comment status', () => {
        for (const status of COMMENT_STATUSES) {
            expect(commentStatusPresentation(status).label).toBe(
                COMMENT_STATUS_LABELS[status],
            );
        }
        expect(commentStatusPresentation('deleted').variant).toBe('danger');
    });

    it('marks open reports as warning and resolved ones as success', () => {
        for (const status of REPORT_STATUSES) {
            expect(reportStatusPresentation(status).label).toBe(
                REPORT_STATUS_LABELS[status],
            );
        }
        expect(reportStatusPresentation('open').variant).toBe('warning');
        expect(reportStatusPresentation('resolved').variant).toBe('success');
        expect(reportStatusPresentation('dismissed').variant).toBe('outline');
    });

    it('marks banned accounts as danger and admins as accent', () => {
        for (const status of USER_STATUSES) {
            expect(userStatusPresentation(status).label).toBe(
                USER_STATUS_LABELS[status],
            );
        }
        for (const role of USER_ROLES) {
            expect(userRolePresentation(role).label).toBe(
                USER_ROLE_LABELS[role],
            );
        }
        expect(userStatusPresentation('banned').variant).toBe('danger');
        expect(userRolePresentation('admin').variant).toBe('accent');
        expect(userRolePresentation('user').variant).toBe('outline');
    });
});

describe('report labels', () => {
    it('reuses the contract reason labels and falls back to 其他', () => {
        expect(reportReasonLabel('spam')).toBe('垃圾信息');
        expect(reportReasonLabel('harassment')).toBe('骚扰或攻击');
        expect(reportReasonLabel('unknown-reason')).toBe('其他');
    });

    it('names the two report target types', () => {
        expect(reportTargetTypeLabel('annotation')).toBe('批注');
        expect(reportTargetTypeLabel('comment')).toBe('评论');
    });
});

describe('activity labels', () => {
    it('has a label for every action the server can log', () => {
        const serverActions = [
            'annotation.created',
            'annotation.deleted',
            'annotation.hidden',
            'annotation.restored',
            'comment.created',
            'comment.deleted',
            'comment.hidden',
            'comment.restored',
            'user.banned',
            'user.unbanned',
            'user.role_changed',
            'report.created',
            'report.resolved',
            'report.dismissed',
        ];
        for (const action of serverActions) {
            expect(Object.keys(ACTIVITY_ACTION_LABELS)).toContain(action);
            expect(activityActionLabel(action)).not.toBe(action);
        }
    });

    it('keeps an unknown action visible instead of hiding the row', () => {
        expect(activityActionLabel('experiment.new_action')).toBe(
            'experiment.new_action',
        );
    });

    it('names activity targets and falls back to 系统', () => {
        expect(activityTargetLabel('annotation')).toBe('批注');
        expect(activityTargetLabel('user')).toBe('用户');
        expect(activityTargetLabel(null)).toBe('系统');
        expect(activityTargetLabel('unknown')).toBe('unknown');
    });
});
