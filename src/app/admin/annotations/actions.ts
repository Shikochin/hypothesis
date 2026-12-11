'use server';

/**
 * Moderation actions for annotations and their comment threads.
 *
 * The dashboard never edits an article or writes to Git: it only changes the
 * moderation `status` of community content, and every change is appended to
 * `activity_log` so the action is auditable.
 *
 * Each action is an untrusted entry point: it re-resolves the admin session and
 * re-validates every id from the submitted form before touching D1.
 */

import { revalidatePath } from 'next/cache';

import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { nowIso } from '@/server/api/http';
import {
    findAnnotationById,
    softDeleteAnnotation,
    updateAnnotationStatus,
} from '@/server/database/repositories/annotations';
import {
    findCommentById,
    softDeleteComment,
    updateCommentStatus,
} from '@/server/database/repositories/comments';

import { requireAdminAction } from '@/features/dashboard/lib/admin-context';
import {
    ACTION_NOT_FOUND,
    actionError,
    actionSuccess,
    type ActionState,
} from '@/features/dashboard/lib/action-state';
import { validateId } from '@/features/dashboard/lib/validation';

/** Every dashboard route may show the mutated content or its counts. */
function revalidateDashboard(): void {
    revalidatePath('/admin', 'layout');
}

async function run(work: () => Promise<ActionState>): Promise<ActionState> {
    try {
        return await work();
    } catch (error) {
        const detail = error instanceof Error ? error.message : 'unknown error';
        console.error(`[dashboard] moderation action failed: ${detail}`);
        return actionError('操作失败，请稍后重试。');
    }
}

export async function hideAnnotation(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);

        const { db, viewer } = gate.context;
        const row = await findAnnotationById(db, id.value);
        if (row === null) return actionError(ACTION_NOT_FOUND);

        const changed = await updateAnnotationStatus(
            db,
            id.value,
            'hidden',
            nowIso(),
        );
        if (changed === 0)
            return actionError('批注状态未发生变化，可能已被其他管理员处理。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.annotationHidden,
            targetType: 'annotation',
            targetId: id.value,
            meta: { from: row.status, to: 'hidden', slug: row.article_slug },
        });
        revalidateDashboard();
        return actionSuccess('批注已隐藏，站点上不再显示。');
    });
}

export async function restoreAnnotation(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);

        const { db, viewer } = gate.context;
        const row = await findAnnotationById(db, id.value);
        if (row === null) return actionError(ACTION_NOT_FOUND);

        const changed = await updateAnnotationStatus(
            db,
            id.value,
            'active',
            nowIso(),
        );
        if (changed === 0)
            return actionError('批注状态未发生变化，可能已被其他管理员处理。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.annotationRestored,
            targetType: 'annotation',
            targetId: id.value,
            meta: { from: row.status, to: 'active', slug: row.article_slug },
        });
        revalidateDashboard();
        return actionSuccess('批注已恢复显示。');
    });
}

export async function deleteAnnotation(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);

        const { db, viewer } = gate.context;
        const row = await findAnnotationById(db, id.value);
        if (row === null) return actionError(ACTION_NOT_FOUND);
        if (row.status === 'deleted') return actionError('该批注已经被删除。');

        const changed = await softDeleteAnnotation(db, id.value, nowIso());
        if (changed === 0) return actionError('删除失败，该批注可能已不存在。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.annotationDeleted,
            targetType: 'annotation',
            targetId: id.value,
            meta: { from: row.status, to: 'deleted', slug: row.article_slug },
        });
        revalidateDashboard();
        return actionSuccess('批注及其评论已删除（软删除，可审计）。');
    });
}

export async function hideComment(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);

        const { db, viewer } = gate.context;
        const row = await findCommentById(db, id.value);
        if (row === null) return actionError(ACTION_NOT_FOUND);

        const changed = await updateCommentStatus(
            db,
            id.value,
            'hidden',
            nowIso(),
        );
        if (changed === 0)
            return actionError('评论状态未发生变化，可能已被其他管理员处理。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.commentHidden,
            targetType: 'comment',
            targetId: id.value,
            meta: {
                from: row.status,
                to: 'hidden',
                annotationId: row.annotation_id,
            },
        });
        revalidateDashboard();
        return actionSuccess('评论已隐藏。');
    });
}

export async function restoreComment(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);

        const { db, viewer } = gate.context;
        const row = await findCommentById(db, id.value);
        if (row === null) return actionError(ACTION_NOT_FOUND);

        const changed = await updateCommentStatus(
            db,
            id.value,
            'active',
            nowIso(),
        );
        if (changed === 0)
            return actionError('评论状态未发生变化，可能已被其他管理员处理。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.commentRestored,
            targetType: 'comment',
            targetId: id.value,
            meta: {
                from: row.status,
                to: 'active',
                annotationId: row.annotation_id,
            },
        });
        revalidateDashboard();
        return actionSuccess('评论已恢复显示。');
    });
}

export async function deleteComment(
    _state: ActionState,
    formData: FormData,
): Promise<ActionState> {
    return run(async () => {
        const gate = await requireAdminAction();
        if (!gate.ok) return actionError(gate.message);

        const id = validateId(formData.get('id'));
        if (!id.ok) return actionError(id.message);

        const { db, viewer } = gate.context;
        const row = await findCommentById(db, id.value);
        if (row === null) return actionError(ACTION_NOT_FOUND);
        if (row.status === 'deleted') return actionError('该评论已经被删除。');

        const changed = await softDeleteComment(db, id.value, nowIso());
        if (changed === 0) return actionError('删除失败，该评论可能已不存在。');

        await logActivity(db, {
            actorId: viewer.id,
            action: ACTIVITY_ACTIONS.commentDeleted,
            targetType: 'comment',
            targetId: id.value,
            meta: {
                from: row.status,
                to: 'deleted',
                annotationId: row.annotation_id,
            },
        });
        revalidateDashboard();
        return actionSuccess('评论已删除（软删除，可审计）。');
    });
}
