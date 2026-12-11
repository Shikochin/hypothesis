/**
 * `annotation_reports` repository.
 *
 * The table has `UNIQUE (target_type, target_id, reporter_id)`: a user reports a
 * given target once. The API treats both that constraint and an existing open
 * report as `409 conflict`.
 */

import type {
    ReportReason,
    ReportStatus,
    ReportTargetType,
} from '@/features/annotations/types';

import type { D1Database } from '@/server/database/d1';
import type { ReportWithContextRow } from '@/server/database/mappers';
import { toChangedCount, toCount } from '@/server/database/sql';

export type NewReport = {
    id: string;
    targetType: ReportTargetType;
    targetId: string;
    reporterId: string;
    reason: ReportReason;
    detail: string | null;
    createdAt: string;
};

/**
 * Reporter + target snapshot join used by both the queue and the single-report
 * view. The two LEFT JOINs are guarded by `target_type` so a comment id can
 * never resolve to an annotation with the same id.
 */
const REPORT_SELECT = `
  SELECT
    r.id,
    r.target_type,
    r.target_id,
    r.reason,
    r.detail,
    r.status,
    r.created_at,
    r.resolved_at,
    u.id AS reporter_id,
    u.username AS reporter_username,
    u.display_name AS reporter_display_name,
    u.avatar_url AS reporter_avatar_url,
    u.role AS reporter_role,
    CASE WHEN r.target_type = 'comment' THEN ac.content ELSE an.selected_text END AS target_excerpt,
    COALESCE(an.article_slug, ac_annotation.article_slug) AS target_article_slug,
    ac.annotation_id AS target_annotation_id,
    CASE WHEN r.target_type = 'comment' THEN ac.status ELSE an.status END AS target_status
  FROM annotation_reports r
  JOIN users u ON u.id = r.reporter_id
  LEFT JOIN annotation_comments ac
    ON r.target_type = 'comment' AND ac.id = r.target_id
  LEFT JOIN annotations an
    ON r.target_type = 'annotation' AND an.id = r.target_id
  LEFT JOIN annotations ac_annotation
    ON r.target_type = 'comment' AND ac_annotation.id = ac.annotation_id
`;

export async function insertReport(
    db: D1Database,
    report: NewReport,
): Promise<void> {
    await db
        .prepare(
            `INSERT INTO annotation_reports (
         id, target_type, target_id, reporter_id, reason, detail, status,
         created_at, resolved_at, resolved_by
       ) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, NULL, NULL)`,
        )
        .bind(
            report.id,
            report.targetType,
            report.targetId,
            report.reporterId,
            report.reason,
            report.detail,
            report.createdAt,
        )
        .run();
}

export async function findOpenReportByReporter(
    db: D1Database,
    input: {
        targetType: ReportTargetType;
        targetId: string;
        reporterId: string;
    },
): Promise<{ id: string } | null> {
    return db
        .prepare(
            `SELECT id FROM annotation_reports
       WHERE target_type = ? AND target_id = ? AND reporter_id = ? AND status = 'open'
       LIMIT 1`,
        )
        .bind(input.targetType, input.targetId, input.reporterId)
        .first<{ id: string }>();
}

export async function findReportById(
    db: D1Database,
    id: string,
): Promise<ReportWithContextRow | null> {
    return db
        .prepare(`${REPORT_SELECT} WHERE r.id = ? LIMIT 1`)
        .bind(id)
        .first<ReportWithContextRow>();
}

export async function listReports(
    db: D1Database,
    options: { status?: ReportStatus; page: number; pageSize: number },
): Promise<{ rows: ReportWithContextRow[]; total: number }> {
    const where = options.status === undefined ? '' : 'WHERE r.status = ?';
    const values = options.status === undefined ? [] : [options.status];

    const totalRow = await db
        .prepare(`SELECT COUNT(*) AS total FROM annotation_reports r ${where}`)
        .bind(...values)
        .first<{ total: number | string | null }>();

    const { results } = await db
        .prepare(
            `${REPORT_SELECT}
       ${where}
       ORDER BY
         CASE WHEN r.status = 'open' THEN 0 ELSE 1 END,
         r.created_at DESC, r.id DESC
       LIMIT ? OFFSET ?`,
        )
        .bind(
            ...values,
            options.pageSize,
            (options.page - 1) * options.pageSize,
        )
        .all<ReportWithContextRow>();

    return { rows: results, total: toCount(totalRow?.total ?? 0) };
}

export async function resolveReport(
    db: D1Database,
    id: string,
    status: Exclude<ReportStatus, 'open'>,
    resolvedAt: string,
    resolvedBy: string,
): Promise<number> {
    const result = await db
        .prepare(
            `UPDATE annotation_reports
       SET status = ?, resolved_at = ?, resolved_by = ?
       WHERE id = ? AND status = 'open'`,
        )
        .bind(status, resolvedAt, resolvedBy, id)
        .run();
    return toChangedCount(result.meta);
}

export async function countReportsByStatus(db: D1Database): Promise<{
    total: number;
    open: number;
    resolved: number;
    dismissed: number;
}> {
    const row = await db
        .prepare(
            `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open,
         SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
         SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) AS dismissed
       FROM annotation_reports`,
        )
        .first<Record<string, number | string | null>>();

    return {
        total: toCount(row?.total ?? 0),
        open: toCount(row?.open ?? 0),
        resolved: toCount(row?.resolved ?? 0),
        dismissed: toCount(row?.dismissed ?? 0),
    };
}

/** Open reports on one target, used to warn moderators in the queue. */
export async function countOpenReportsForTarget(
    db: D1Database,
    targetType: ReportTargetType,
    targetId: string,
): Promise<number> {
    const row = await db
        .prepare(
            `SELECT COUNT(*) AS total FROM annotation_reports
       WHERE target_type = ? AND target_id = ? AND status = 'open'`,
        )
        .bind(targetType, targetId)
        .first<{ total: number | string | null }>();
    return toCount(row?.total ?? 0);
}
