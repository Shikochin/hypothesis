import { describe, expect, it } from 'vitest';

import { API_ERRORS, apiError, json, noStore } from '@/server/api/response';
import {
    limit,
    limitForUser,
    rateLimitKey,
    RATE_LIMIT_RULES,
} from '@/server/api/rate-limit';
import {
    adminAnnotationsQuerySchema,
    adminUsersQuerySchema,
    createAnnotationSchema,
    createCommentSchema,
    createReportSchema,
    listAnnotationsQuerySchema,
    pageSchema,
    readJsonBody,
    readQuery,
    updateReportSchema,
    updateStatusSchema,
    updateUserSchema,
} from '@/server/api/validation';

import {
    createTestDatabase,
    type SqliteTestDatabase,
} from '../helpers/d1-sqlite';

const LONG_CONTENT = 'a'.repeat(2001);
const MAX_CONTENT = 'a'.repeat(2000);

describe('content length limits', () => {
    it('rejects a 2001-character comment and accepts 2000', () => {
        const rejected = createCommentSchema.safeParse({
            content: LONG_CONTENT,
        });
        expect(rejected.success).toBe(false);
        if (!rejected.success) {
            expect(rejected.error.issues[0]?.message).toBe(
                '内容不能超过 2000 个字符',
            );
        }

        expect(
            createCommentSchema.safeParse({ content: MAX_CONTENT }).success,
        ).toBe(true);
    });

    it('rejects empty or whitespace-only content', () => {
        for (const content of ['', '   ', '\n\t']) {
            const result = createCommentSchema.safeParse({ content });
            expect(result.success).toBe(false);
        }
    });

    it('enforces the selected text and context limits', () => {
        const base = {
            articleSlug: 'hello-world',
            contentHash: 'abc123',
            content: '评论',
            selector: { exact: 'x'.repeat(601), prefix: '', suffix: '' },
        };
        expect(createAnnotationSchema.safeParse(base).success).toBe(false);

        const tooLongContext = {
            ...base,
            selectedText: 'selected',
            selector: { exact: 'selected', prefix: 'p'.repeat(41), suffix: '' },
        };
        expect(createAnnotationSchema.safeParse(tooLongContext).success).toBe(
            false,
        );

        const valid = {
            ...base,
            selectedText: 'selected',
            selector: {
                exact: 'selected',
                prefix: 'p'.repeat(40),
                suffix: 's'.repeat(40),
            },
        };
        expect(createAnnotationSchema.safeParse(valid).success).toBe(true);
    });

    it('rejects negative selector offsets', () => {
        const result = createAnnotationSchema.safeParse({
            articleSlug: 'hello-world',
            contentHash: 'abc123',
            selectedText: 'x',
            content: '评论',
            selector: { exact: 'x', prefix: '', suffix: '', start: -1, end: 4 },
        });
        expect(result.success).toBe(false);
    });

    it('rejects an invalid article slug', () => {
        const result = createAnnotationSchema.safeParse({
            articleSlug: '../etc/passwd',
            contentHash: 'abc123',
            selectedText: 'x',
            content: '评论',
            selector: { exact: 'x', prefix: '', suffix: '' },
        });
        expect(result.success).toBe(false);
    });
});

describe('enumerations and admin payloads', () => {
    it('only accepts known report reasons and target types', () => {
        expect(
            createReportSchema.safeParse({
                targetType: 'annotation',
                targetId: '0a1b2c3d-0000-0000-0000-000000000000',
                reason: 'spam',
            }).success,
        ).toBe(true);

        expect(
            createReportSchema.safeParse({
                targetType: 'annotation',
                targetId: '0a1b2c3d-0000-0000-0000-000000000000',
                reason: 'not-a-reason',
            }).success,
        ).toBe(false);

        expect(
            createReportSchema.safeParse({
                targetType: 'user',
                targetId: '0a1b2c3d-0000-0000-0000-000000000000',
                reason: 'spam',
            }).success,
        ).toBe(false);
    });

    it('only accepts active/hidden for moderation status', () => {
        expect(updateStatusSchema.safeParse({ status: 'hidden' }).success).toBe(
            true,
        );
        expect(
            updateStatusSchema.safeParse({ status: 'deleted' }).success,
        ).toBe(false);
        expect(updateReportSchema.safeParse({ status: 'open' }).success).toBe(
            false,
        );
        expect(
            updateReportSchema.safeParse({ status: 'dismissed' }).success,
        ).toBe(true);
    });

    it('requires an admin user update to change something', () => {
        expect(updateUserSchema.safeParse({}).success).toBe(false);
        expect(updateUserSchema.safeParse({ role: 'admin' }).success).toBe(
            true,
        );
        expect(
            updateUserSchema.safeParse({ status: 'banned', reason: '广告' })
                .success,
        ).toBe(true);
        expect(updateUserSchema.safeParse({ status: 'deleted' }).success).toBe(
            false,
        );
        expect(
            updateUserSchema.safeParse({
                role: 'admin',
                reason: 'x'.repeat(201),
            }).success,
        ).toBe(false);
    });

    it('accepts the admin annotation search query and rejects an overlong one', () => {
        expect(
            adminAnnotationsQuerySchema.safeParse({ query: 'glass' }).success,
        ).toBe(true);
        expect(
            adminAnnotationsQuerySchema.safeParse({ query: 'x'.repeat(101) })
                .success,
        ).toBe(false);
        expect(
            adminUsersQuerySchema.safeParse({ query: 'alice', page: '2' })
                .success,
        ).toBe(true);
    });
});

describe('pagination', () => {
    it('defaults the page to 1 and rejects zero, negatives and non-numbers', () => {
        expect(pageSchema.parse(undefined)).toBe(1);
        expect(pageSchema.parse('3')).toBe(3);
        expect(pageSchema.safeParse('0').success).toBe(false);
        expect(pageSchema.safeParse('-1').success).toBe(false);
        expect(pageSchema.safeParse('abc').success).toBe(false);
        expect(pageSchema.safeParse('1.5').success).toBe(false);
    });
});

describe('request parsing', () => {
    const url = 'http://localhost:3000/api/annotations?slug=hello-world&page=2';

    it('validates the query string and reports Chinese field errors', async () => {
        const ok = readQuery(new Request(url), adminAnnotationsQuerySchema);
        expect(ok.ok).toBe(true);
        if (ok.ok) {
            expect(ok.data.slug).toBe('hello-world');
            expect(ok.data.page).toBe(2);
        }

        const missingSlug = readQuery(
            new Request('http://localhost:3000/api/annotations'),
            listAnnotationsQuerySchema,
        );
        expect(missingSlug.ok).toBe(false);
        if (!missingSlug.ok) {
            expect(missingSlug.response.status).toBe(400);
            const payload = (await missingSlug.response.json()) as {
                error: { code: string; fields?: Record<string, string> };
            };
            expect(payload.error.code).toBe('validation_error');
            expect(payload.error.fields?.slug).toBe('缺少文章标识');
        }
    });

    it('rejects invalid JSON with a 400 validation error', async () => {
        const request = new Request(url, { method: 'POST', body: '{not json' });
        const result = await readJsonBody(request, createCommentSchema);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.response.status).toBe(400);
            const payload = (await result.response.json()) as {
                error: {
                    code: string;
                    message: string;
                    fields?: Record<string, string>;
                };
            };
            expect(payload.error.code).toBe('validation_error');
            expect(payload.error.message).toBe('请求体必须是合法的 JSON');
            expect(payload.error.fields?._).toBeTruthy();
            expect(result.response.headers.get('Cache-Control')).toContain(
                'no-store',
            );
        }
    });

    it('returns dotted field keys for nested schema failures', async () => {
        const request = new Request(url, {
            method: 'POST',
            body: JSON.stringify({ content: LONG_CONTENT }),
        });
        const result = await readJsonBody(request, createCommentSchema);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            const payload = (await result.response.json()) as {
                error: { fields?: Record<string, string> };
            };
            expect(payload.error.fields?.content).toBe(
                '内容不能超过 2000 个字符',
            );
        }
    });
});

describe('response helpers', () => {
    it('wraps success payloads in { data } with no-store caching', async () => {
        const response = json({ annotations: [] }, { status: 201 });
        expect(response.status).toBe(201);
        expect(response.headers.get('Cache-Control')).toContain('no-store');
        expect(response.headers.get('Content-Type')).toContain(
            'application/json',
        );
        expect(await response.json()).toEqual({ data: { annotations: [] } });
    });

    it('wraps failures in { error } and keeps field messages', async () => {
        const response = apiError('validation_error', '请求参数不合法', 400, {
            content: '内容不能为空',
        });
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
            error: {
                code: 'validation_error',
                message: '请求参数不合法',
                fields: { content: '内容不能为空' },
            },
        });
    });

    it('maps auth error codes to the documented statuses', () => {
        expect(API_ERRORS.unauthorized().status).toBe(401);
        expect(API_ERRORS.forbidden().status).toBe(403);
        expect(API_ERRORS.banned().status).toBe(403);
        expect(API_ERRORS.notFound().status).toBe(404);
        expect(API_ERRORS.conflict().status).toBe(409);
        expect(API_ERRORS.rateLimited(30).status).toBe(429);
        expect(API_ERRORS.server().status).toBe(500);
        expect(API_ERRORS.unavailable().status).toBe(503);
        expect(noStore().get('Cache-Control')).toContain('no-store');
    });
});

describe('rate limiting', () => {
    let test: SqliteTestDatabase;

    it('allows up to the limit then reports retryAfter', async () => {
        test = createTestDatabase();
        try {
            const rule = { limit: 2, windowSeconds: 3600 };
            const key = rateLimitKey('annotationCreate', 'user-1');

            expect(await limit(test.db, key, rule, 1_000)).toEqual({
                ok: true,
                remaining: 1,
            });
            expect(await limit(test.db, key, rule, 1_000)).toEqual({
                ok: true,
                remaining: 0,
            });

            const blocked = await limit(test.db, key, rule, 1_000);
            expect(blocked.ok).toBe(false);
            if (!blocked.ok) {
                // Window started at floor(1000/3600)*3600 = 0, so it rolls over at 3600.
                expect(blocked.retryAfter).toBe(2600);
            }

            // A new window resets the counter.
            expect(await limit(test.db, key, rule, 3600)).toEqual({
                ok: true,
                remaining: 1,
            });
        } finally {
            test.close();
        }
    });

    it('counts each action and user separately', async () => {
        test = createTestDatabase();
        try {
            for (let index = 0; index < 10; index += 1) {
                expect(
                    (
                        await limitForUser(
                            test.db,
                            'reportCreate',
                            'user-a',
                            1_000,
                        )
                    ).ok,
                ).toBe(true);
            }
            expect(
                (await limitForUser(test.db, 'reportCreate', 'user-a', 1_000))
                    .ok,
            ).toBe(false);
            expect(
                (await limitForUser(test.db, 'reportCreate', 'user-b', 1_000))
                    .ok,
            ).toBe(true);
            expect(
                (
                    await limitForUser(
                        test.db,
                        'annotationCreate',
                        'user-a',
                        1_000,
                    )
                ).ok,
            ).toBe(true);

            expect(RATE_LIMIT_RULES.annotationCreate).toEqual({
                limit: 10,
                windowSeconds: 3600,
            });
            expect(RATE_LIMIT_RULES.commentCreate).toEqual({
                limit: 30,
                windowSeconds: 3600,
            });
            expect(RATE_LIMIT_RULES.reportCreate).toEqual({
                limit: 10,
                windowSeconds: 3600,
            });
        } finally {
            test.close();
        }
    });
});
