/**
 * Pure permission rules for the annotation community.
 *
 * Everything here is a plain function of the viewer and the target so it can be
 * unit-testable without a database, and so route handlers cannot drift from the
 * flags returned in DTOs (`isMine`, `canDelete`, `canModerate`).
 *
 * Rules:
 *   - `admin` may moderate (hide/restore/delete) everything.
 *   - Anybody may delete their own content while signed in.
 *   - Banned users keep read access but can never mutate: every mutation route
 *     calls `requireMutatingViewer`, which rejects banned accounts before the
 *     repository is touched. `canDelete` therefore also requires an active
 *     account, so a banned author is never promised a delete button.
 *   - Only moderators (active admins) see hidden/deleted/orphaned content that
 *     is not theirs.
 */

import type {
    AnnotationStatus,
    UserRole,
    UserStatus,
} from '@/features/annotations/types';

/** The minimal signed-in actor, or `null` for anonymous visitors. */
export type Viewer = { id: string; role: UserRole; status: UserStatus } | null;

/** True when the viewer is signed in. */
export function isSignedIn(viewer: Viewer): boolean {
    return viewer !== null;
}

/** True when the viewer's account is banned (reads stay available). */
export function isBanned(viewer: Viewer): boolean {
    return viewer !== null && viewer.status === 'banned';
}

/** True when the viewer's account can act (signed in and not banned). */
export function isActive(viewer: Viewer): boolean {
    return viewer !== null && viewer.status === 'active';
}

/** Role check only — used for "is this an admin account" display decisions. */
export function isAdmin(viewer: Viewer): boolean {
    return viewer !== null && viewer.role === 'admin';
}

/** True when the viewer may use moderation endpoints. */
export function canModerate(viewer: Viewer): boolean {
    return isActive(viewer) && isAdmin(viewer);
}

/** True when `authorId` owns the current viewer's identity. */
export function isMine(viewer: Viewer, authorId: string): boolean {
    return viewer !== null && viewer.id === authorId;
}

/** Authors and moderators may soft delete a piece of content. */
export function canDelete(viewer: Viewer, authorId: string): boolean {
    return (
        isActive(viewer) && (isMine(viewer, authorId) || canModerate(viewer))
    );
}

/** An annotation whose anchor was lost in the current article revision. */
export function isOrphaned(status: AnnotationStatus): boolean {
    return status === 'orphaned';
}

/** Statuses that are only visible to their author and to moderators. */
export function isRestrictedStatus(status: AnnotationStatus): boolean {
    return status !== 'active';
}

/**
 * Whether the viewer may see an annotation/comment with `status` authored by
 * `authorId`. Used by list queries and by single-resource 404 handling.
 */
export function canSeeAnnotation(
    viewer: Viewer,
    annotation: { authorId: string; status: AnnotationStatus },
): boolean {
    if (annotation.status === 'active') return true;
    return isMine(viewer, annotation.authorId) || canModerate(viewer);
}

/** Comments have no `orphaned` status. */
export function canSeeComment(
    viewer: Viewer,
    comment: { authorId: string; status: 'active' | 'hidden' | 'deleted' },
): boolean {
    if (comment.status === 'active') return true;
    return isMine(viewer, comment.authorId) || canModerate(viewer);
}

/**
 * An admin can never ban or demote themselves: it would let a compromised
 * admin session lock every admin out of the dashboard.
 */
export function canChangeUser(
    viewer: Viewer,
    target: { id: string; role: UserRole; status: UserStatus },
    patch: { role?: UserRole; status?: UserStatus },
): boolean {
    if (!canModerate(viewer)) return false;
    if (viewer === null) return false;
    if (target.id !== viewer.id) return true;
    if (patch.role !== undefined && patch.role !== 'admin') return false;
    if (patch.status !== undefined && patch.status !== 'active') return false;
    return true;
}

/** True when the GitHub login is listed in `ADMIN_GITHUB_LOGINS`. */
export function isAdminLogin(
    login: string,
    adminLogins: string | undefined,
): boolean {
    if (!adminLogins) return false;
    const wanted = login.trim().toLowerCase();
    if (wanted === '') return false;
    return adminLogins
        .split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry !== '')
        .includes(wanted);
}
