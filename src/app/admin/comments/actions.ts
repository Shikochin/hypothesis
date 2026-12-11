'use server';

/**
 * Moderation actions for article comments.
 *
 * Same rules as the annotation actions: re-resolve the admin session, validate
 * the submitted id, never edit the body — only flip `status` — and append the
 * change to `activity_log`.
 */

import { revalidatePath } from 'next/cache';

import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { nowIso } from '@/server/api/http';
import {
    findPostCommentById,
    updatePostCommentStatus,
} from '@/server/database/repositories/post-comments';

import { requireAdminAction } from '@/features/dashboard/lib/admin-context';
import { validateId } from '@/features/dashboard/lib/validation';

function revalidateDashboard(): void {
    revalidatePath('/admin', 'layout');
}

export async function hidePostComment(formData: FormData): Promise<void> {
    await setStatus(formData, 'hidden');
}

export async function restorePostComment(formData: FormData): Promise<void> {
    await setStatus(formData, 'active');
}

async function setStatus(
    formData: FormData,
    status: 'active' | 'hidden',
): Promise<void> {
    const gate = await requireAdminAction();
    if (!gate.ok) return;

    const id = validateId(formData.get('id'));
    if (!id.ok) return;

    const db = gate.context.db;
    const comment = await findPostCommentById(db, id.value);
    // Deleted is final for the moderation API.
    if (comment === null || comment.status === 'deleted') return;
    if (comment.status === status) return;

    await updatePostCommentStatus(db, id.value, status, nowIso());
    await logActivity(db, {
        actorId: gate.context.viewer.id,
        action:
            status === 'hidden'
                ? ACTIVITY_ACTIONS.commentHidden
                : ACTIVITY_ACTIONS.commentRestored,
        targetType: 'comment',
        targetId: id.value,
        meta: { articleSlug: comment.article_slug, scope: 'post_comment' },
    });

    revalidateDashboard();
}
