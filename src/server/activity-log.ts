/**
 * Activity log writer.
 *
 * One helper so every moderation action is recorded with the same vocabulary.
 * `meta` must stay small and must never contain message bodies, tokens, IP
 * addresses or secrets — it is rendered in the admin activity feed.
 */

import type { D1Database } from '@/server/database/d1';
import { insertActivity } from '@/server/database/repositories/activity';
import { newId } from '@/server/api/http';

export const ACTIVITY_ACTIONS = {
    annotationCreated: 'annotation.created',
    annotationDeleted: 'annotation.deleted',
    annotationHidden: 'annotation.hidden',
    annotationRestored: 'annotation.restored',
    commentCreated: 'comment.created',
    commentDeleted: 'comment.deleted',
    commentHidden: 'comment.hidden',
    commentRestored: 'comment.restored',
    userBanned: 'user.banned',
    userUnbanned: 'user.unbanned',
    userRoleChanged: 'user.role_changed',
    reportCreated: 'report.created',
    reportResolved: 'report.resolved',
    reportDismissed: 'report.dismissed',
} as const;

export type ActivityAction =
    (typeof ACTIVITY_ACTIONS)[keyof typeof ACTIVITY_ACTIONS];

export type ActivityTarget = {
    type: 'annotation' | 'comment' | 'user' | 'report' | null;
    id: string | null;
};

export type ActivityEntry = {
    actorId: string | null;
    action: ActivityAction;
    targetType?: ActivityTarget['type'];
    targetId?: string | null;
    meta?: Record<string, unknown> | null;
    now?: Date;
};

/** Append one row to `activity_log`. Never throws: logging must not fail a request. */
export async function logActivity(
    db: D1Database,
    entry: ActivityEntry,
): Promise<void> {
    try {
        await insertActivity(db, {
            id: newId(),
            actorId: entry.actorId,
            action: entry.action,
            targetType: entry.targetType ?? null,
            targetId: entry.targetId ?? null,
            meta:
                entry.meta === undefined || entry.meta === null
                    ? null
                    : JSON.stringify(entry.meta),
            createdAt: (entry.now ?? new Date()).toISOString(),
        });
    } catch (error) {
        const message =
            error instanceof Error ? error.message : 'unknown error';
        console.error(`[activity] failed to write ${entry.action}: ${message}`);
    }
}
