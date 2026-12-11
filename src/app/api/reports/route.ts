/**
 * `POST /api/reports` — report an annotation or a comment.
 *
 * One open report per user per target: a duplicate answers `409 conflict`.
 * The table's `UNIQUE (target_type, target_id, reporter_id)` is the final
 * authority — if the earlier report was already resolved, the insert fails and
 * is still mapped to `409 conflict`.
 */

import {
    asAnnotationStatus,
    asCommentStatus,
    toReportDto,
} from '@/server/database/mappers';
import { findAnnotationById } from '@/server/database/repositories/annotations';
import { findCommentById } from '@/server/database/repositories/comments';
import {
    findOpenReportByReporter,
    findReportById,
    insertReport,
} from '@/server/database/repositories/reports';

import { canSeeAnnotation, canSeeComment } from '@/server/auth/permissions';
import { requireMutatingViewer } from '@/server/auth/guards';
import { ACTIVITY_ACTIONS, logActivity } from '@/server/activity-log';
import { handleApi } from '@/server/api/handler';
import { newId, nowIso } from '@/server/api/http';
import { limitForUser } from '@/server/api/rate-limit';
import { API_ERRORS, json } from '@/server/api/response';
import { createReportSchema, readJsonBody } from '@/server/api/validation';

export const dynamic = 'force-dynamic';

function isUniqueViolation(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return message.includes('UNIQUE constraint failed');
}

export async function POST(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const body = await readJsonBody(request, createReportSchema);
        if (!body.ok) return body.response;

        const input = body.data;
        const targetMissing = API_ERRORS.validation('请求参数不合法', {
            targetId: '举报目标不存在或已被删除',
        });

        if (input.targetType === 'annotation') {
            const annotation = await findAnnotationById(
                guard.db,
                input.targetId,
            );
            if (
                annotation === null ||
                !canSeeAnnotation(guard.user, {
                    authorId: annotation.author_id,
                    status: asAnnotationStatus(annotation.status),
                })
            ) {
                return targetMissing;
            }
        } else {
            const comment = await findCommentById(guard.db, input.targetId);
            if (
                comment === null ||
                !canSeeComment(guard.user, {
                    authorId: comment.author_id,
                    status: asCommentStatus(comment.status),
                })
            ) {
                return targetMissing;
            }
        }

        const rate = await limitForUser(
            guard.db,
            'reportCreate',
            guard.user.id,
        );
        if (!rate.ok) {
            const response = API_ERRORS.rateLimited(rate.retryAfter);
            response.headers.set('Retry-After', String(rate.retryAfter));
            return response;
        }

        const existing = await findOpenReportByReporter(guard.db, {
            targetType: input.targetType,
            targetId: input.targetId,
            reporterId: guard.user.id,
        });
        if (existing !== null) {
            return API_ERRORS.conflict('你已举报过该内容，请等待管理员处理');
        }

        const reportId = newId();
        try {
            await insertReport(guard.db, {
                id: reportId,
                targetType: input.targetType,
                targetId: input.targetId,
                reporterId: guard.user.id,
                reason: input.reason,
                detail: input.detail ?? null,
                createdAt: nowIso(),
            });
        } catch (error) {
            if (isUniqueViolation(error)) {
                return API_ERRORS.conflict(
                    '你已举报过该内容，请等待管理员处理',
                );
            }
            throw error;
        }

        await logActivity(guard.db, {
            actorId: guard.user.id,
            action: ACTIVITY_ACTIONS.reportCreated,
            targetType: 'report',
            targetId: reportId,
            meta: {
                targetType: input.targetType,
                targetId: input.targetId,
                reason: input.reason,
            },
        });

        const report = await findReportById(guard.db, reportId);
        if (report === null)
            return API_ERRORS.server('举报提交失败，请稍后重试');
        return json(toReportDto(report), { status: 201 });
    });
}
