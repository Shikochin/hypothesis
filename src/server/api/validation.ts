/**
 * Request validation.
 *
 * Everything the client sends is validated here before it reaches a repository:
 * the API trusts no client-supplied flag, status or role. Limits come from
 * `ANNOTATION_LIMITS` so client and server share one source of truth.
 *
 * All user-facing messages are zh-CN, and field keys are dotted paths into the
 * request body so the UI can attach the message to the right input.
 */

import { z } from 'zod';

import {
    ANNOTATION_LIMITS,
    REPORT_REASON_LABELS,
} from '@/features/annotations/types';
import type { ReportReason } from '@/features/annotations/types';

import { API_ERRORS } from '@/server/api/response';

/** Article slugs: lowercase words joined by dashes (matches the content build). */
const SLUG_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
/** Opaque content hash (hex/base64 sha256 by default). */
const CONTENT_HASH_PATTERN = /^[A-Za-z0-9+/=_-]+$/;
/** UUIDs generated with `crypto.randomUUID()`. */
const ID_PATTERN = /^[0-9a-fA-F-]{16,64}$/;

const contentSchema = z
    .string({ error: '内容不能为空' })
    .trim()
    .min(ANNOTATION_LIMITS.contentMin, '内容不能为空')
    .max(
        ANNOTATION_LIMITS.contentMax,
        `内容不能超过 ${ANNOTATION_LIMITS.contentMax} 个字符`,
    );

const selectedTextSchema = z
    .string({ error: '所选文本不能为空' })
    .trim()
    .min(1, '所选文本不能为空')
    .max(
        ANNOTATION_LIMITS.selectedTextMax,
        `所选文本不能超过 ${ANNOTATION_LIMITS.selectedTextMax} 个字符`,
    );

const contextSchema = z
    .string({ error: '上下文必须是字符串' })
    .max(
        ANNOTATION_LIMITS.contextLength,
        `上下文不能超过 ${ANNOTATION_LIMITS.contextLength} 个字符`,
    );

const offsetSchema = z
    .number({ error: '位置必须是数字' })
    .int('位置必须是整数')
    .min(0, '位置不能为负数')
    .max(10_000_000, '位置超出范围');

export const selectorSchema = z.object(
    {
        exact: selectedTextSchema,
        prefix: contextSchema.default(''),
        suffix: contextSchema.default(''),
        start: offsetSchema.optional(),
        end: offsetSchema.optional(),
    },
    { error: '缺少文本选择器' },
);

export const articleSlugSchema = z
    .string({ error: '缺少文章标识' })
    .trim()
    .min(1, '缺少文章标识')
    .max(200, '文章标识过长')
    .regex(SLUG_PATTERN, '文章标识不合法');

export const contentHashSchema = z
    .string({ error: '缺少文章内容版本' })
    .trim()
    .min(1, '缺少文章内容版本')
    .max(128, '文章内容版本过长')
    .regex(CONTENT_HASH_PATTERN, '文章内容版本不合法');

export const idSchema = z
    .string({ error: '缺少标识' })
    .trim()
    .min(1, '缺少标识')
    .max(64, '标识过长')
    .regex(ID_PATTERN, '标识不合法');

export const annotationStatusSchema = z.enum(['active', 'hidden'], {
    message: '状态只能是 active 或 hidden',
});

export const reportReasonSchema = z.enum(
    Object.keys(REPORT_REASON_LABELS) as [ReportReason, ...ReportReason[]],
    { message: '举报原因不合法' },
);

export const reportTargetTypeSchema = z.enum(['annotation', 'comment'], {
    message: '举报目标类型不合法',
});

export const userRoleSchema = z.enum(['user', 'admin'], {
    message: '角色只能是 user 或 admin',
});

export const userStatusSchema = z.enum(['active', 'banned'], {
    message: '状态只能是 active 或 banned',
});

export const reportStatusSchema = z.enum(['open', 'resolved', 'dismissed'], {
    message: '举报状态不合法',
});

export const createAnnotationSchema = z.object({
    articleSlug: articleSlugSchema,
    contentHash: contentHashSchema,
    selectedText: selectedTextSchema,
    selector: selectorSchema,
    content: contentSchema,
});

export const createCommentSchema = z.object({
    content: contentSchema,
    parentId: idSchema.nullish(),
});

export const updateStatusSchema = z.object({
    status: annotationStatusSchema,
});

export const createReportSchema = z.object({
    targetType: reportTargetTypeSchema,
    targetId: idSchema,
    reason: reportReasonSchema,
    detail: z
        .string()
        .trim()
        .max(1000, '补充说明不能超过 1000 个字符')
        .nullish(),
});

export const updateUserSchema = z
    .object({
        role: userRoleSchema.optional(),
        status: userStatusSchema.optional(),
        reason: z
            .string()
            .trim()
            .max(200, '封禁原因不能超过 200 个字符')
            .nullish(),
    })
    .refine((value) => value.role !== undefined || value.status !== undefined, {
        message: '至少需要修改角色或状态',
        path: ['role'],
    });

export const updateReportSchema = z.object({
    status: z.enum(['resolved', 'dismissed'], {
        message: '举报状态只能是 resolved 或 dismissed',
    }),
});

/** 1-based page number, defaulting to 1 when the parameter is absent. */
export const pageSchema = z.coerce
    .number({ error: '页码必须是数字' })
    .int('页码必须是整数')
    .min(1, '页码必须大于 0')
    .max(100_000, '页码过大')
    .default(1);

export const pageSizeSchema = z.coerce
    .number({ error: '每页数量必须是数字' })
    .int('每页数量必须是整数')
    .min(1, '每页数量必须大于 0')
    .max(100, '每页数量最多 100')
    .default(20);

export const listAnnotationsQuerySchema = z.object({
    slug: articleSlugSchema,
});

export const adminAnnotationsQuerySchema = z.object({
    slug: articleSlugSchema.optional(),
    userId: idSchema.optional(),
    query: z.string().trim().max(100, '搜索词过长').optional(),
    status: z
        .enum(['active', 'hidden', 'deleted', 'orphaned'], {
            message: '状态不合法',
        })
        .optional(),
    page: pageSchema,
    pageSize: pageSizeSchema.optional(),
});

export const adminUsersQuerySchema = z.object({
    query: z.string().trim().max(100, '搜索词过长').optional(),
    page: pageSchema,
    pageSize: pageSizeSchema.optional(),
});

export const adminReportsQuerySchema = z.object({
    status: reportStatusSchema.optional(),
    page: pageSchema,
    pageSize: pageSizeSchema.optional(),
});

export const adminActivityQuerySchema = z.object({
    page: pageSchema,
    pageSize: pageSizeSchema.optional(),
});

export const paginationSchema = z.object({
    page: pageSchema,
    pageSize: pageSizeSchema.optional(),
});

/**
 * Parse and validate a JSON request body.
 *
 * Returns a discriminated result instead of throwing: route handlers return
 * `result.response` directly. Invalid JSON and schema violations both map to
 * `400 validation_error` with Chinese `fields` messages.
 */
export type ParseResult<T> =
    { ok: true; data: T } | { ok: false; response: Response };

export async function readJsonBody<T>(
    request: Request,
    schema: z.ZodType<T>,
): Promise<ParseResult<T>> {
    let raw: unknown;
    try {
        raw = await request.json();
    } catch {
        return {
            ok: false,
            response: API_ERRORS.validation('请求体必须是合法的 JSON', {
                _: '请求体格式错误',
            }),
        };
    }

    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
        return {
            ok: false,
            response: API_ERRORS.validation(
                '请求参数不合法',
                toFields(parsed.error),
            ),
        };
    }
    return { ok: true, data: parsed.data };
}

/** Validate the URL query string of a request. */
export function readQuery<T>(
    request: Request,
    schema: z.ZodType<T>,
): ParseResult<T> {
    const url = new URL(request.url);
    const input: Record<string, string> = {};
    for (const [key, value] of url.searchParams.entries()) {
        if (!(key in input)) input[key] = value;
    }
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
        return {
            ok: false,
            response: API_ERRORS.validation(
                '查询参数不合法',
                toFields(parsed.error),
            ),
        };
    }
    return { ok: true, data: parsed.data };
}

/** Flatten a zod error into `{ "field.path": "message" }`. */
export function toFields(error: z.ZodError): Record<string, string> {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
        const key =
            issue.path.length === 0 ? '_' : issue.path.map(String).join('.');
        if (!(key in fields)) fields[key] = issue.message;
    }
    return fields;
}
