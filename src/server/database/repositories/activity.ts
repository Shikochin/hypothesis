/**
 * `activity_log` repository.
 *
 * The log is append-only: nothing in the application updates or deletes rows.
 * `meta` holds small JSON facts (never message bodies, tokens or IP addresses).
 */

import type { D1Database } from '@/server/database/d1';
import type { ActivityRow } from '@/server/database/mappers';
import { toCount } from '@/server/database/sql';

export type NewActivity = {
    id: string;
    actorId: string | null;
    action: string;
    targetType: string | null;
    targetId: string | null;
    /** JSON encoded metadata. */
    meta: string | null;
    createdAt: string;
};

export async function insertActivity(
    db: D1Database,
    activity: NewActivity,
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO activity_log (id, actor_id, action, target_type, target_id, meta, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
            activity.id,
            activity.actorId,
            activity.action,
            activity.targetType,
            activity.targetId,
            activity.meta,
            activity.createdAt,
        )
        .run();
}

const ACTIVITY_SELECT = `
  SELECT
    a.id,
    a.actor_id,
    a.action,
    a.target_type,
    a.target_id,
    a.meta,
    a.created_at,
    u.username AS actor_username,
    u.display_name AS actor_display_name
  FROM activity_log a
  LEFT JOIN users u ON u.id = a.actor_id
`;

export async function listActivity(
    db: D1Database,
    options: { page: number; pageSize: number },
): Promise<{ rows: ActivityRow[]; total: number }> {
    const totalRow = await db
        .prepare(`SELECT COUNT(*) AS total FROM activity_log`)
        .first<{ total: number | string | null }>();

    const { results } = await db
        .prepare(
            `${ACTIVITY_SELECT}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ? OFFSET ?`,
        )
        .bind(options.pageSize, (options.page - 1) * options.pageSize)
        .all<ActivityRow>();

    return { rows: results, total: toCount(totalRow?.total ?? 0) };
}

export async function countActivity(db: D1Database): Promise<number> {
    const row = await db
        .prepare(`SELECT COUNT(*) AS total FROM activity_log`)
        .first<{ total: number | string | null }>();
    return toCount(row?.total ?? 0);
}
