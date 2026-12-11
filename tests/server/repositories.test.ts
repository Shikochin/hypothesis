import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { toAnnotationDto, toViewer } from '@/server/database/mappers';
import {
    countAnnotationsByStatus,
    findAnnotationById,
    listAnnotationsByArticle,
    listAnnotationsForAdmin,
    softDeleteAnnotation,
    updateAnnotationStatus,
} from '@/server/database/repositories/annotations';
import {
    countCommentsForAnnotation,
    findCommentById,
    listCommentsByAnnotation,
    softDeleteComment,
    updateCommentStatus,
} from '@/server/database/repositories/comments';
import {
    findOpenReportByReporter,
    findReportById,
    insertReport,
    listReports,
    resolveReport,
} from '@/server/database/repositories/reports';
import {
    countUsers,
    listUsers,
    updateUser,
    upsertGithubUser,
} from '@/server/database/repositories/users';
import {
    clearRateLimit,
    consumeRateLimit,
    pruneRateLimits,
    readRateLimit,
} from '@/server/database/repositories/rate-limits';
import {
    insertActivity,
    listActivity,
} from '@/server/database/repositories/activity';

import {
    createTestDatabase,
    type SqliteTestDatabase,
} from '../helpers/d1-sqlite';
import { seedAnnotation, seedComment, seedUser } from '../helpers/fixtures';

let test: SqliteTestDatabase;

beforeEach(() => {
    test = createTestDatabase();
});

afterEach(() => {
    test.close();
});

describe('users repository', () => {
    it('upserts the same row on a second login and refreshes the GitHub profile', async () => {
        const first = await upsertGithubUser(
            test.db,
            'user-1',
            {
                providerUserId: '42',
                username: 'octocat',
                displayName: 'Octo Cat',
                avatarUrl: null,
            },
            { promoteToAdmin: false, now: '2026-01-01T00:00:00.000Z' },
        );
        const second = await upsertGithubUser(
            test.db,
            'user-ignored',
            {
                providerUserId: '42',
                username: 'octocat2',
                displayName: 'Octo Cat 2',
                avatarUrl: 'https://example.com/a.png',
            },
            { promoteToAdmin: false, now: '2026-01-02T00:00:00.000Z' },
        );

        expect(second.id).toBe(first.id);
        expect(second.username).toBe('octocat2');
        expect(second.display_name).toBe('Octo Cat 2');
        expect(second.avatar_url).toBe('https://example.com/a.png');
        expect(second.created_at).toBe('2026-01-01T00:00:00.000Z');
        expect(second.updated_at).toBe('2026-01-02T00:00:00.000Z');
        expect(test.all('SELECT id FROM users').length).toBe(1);
    });

    it('promotes a listed GitHub login to admin and never demotes automatically', async () => {
        const admin = await upsertGithubUser(
            test.db,
            'user-admin',
            {
                providerUserId: '1',
                username: 'Owner',
                displayName: 'Owner',
                avatarUrl: null,
            },
            { promoteToAdmin: true, now: '2026-01-01T00:00:00.000Z' },
        );
        expect(admin.role).toBe('admin');

        const again = await upsertGithubUser(
            test.db,
            'user-admin',
            {
                providerUserId: '1',
                username: 'Owner',
                displayName: 'Owner',
                avatarUrl: null,
            },
            { promoteToAdmin: false, now: '2026-01-03T00:00:00.000Z' },
        );
        expect(again.role).toBe('admin');
    });

    it('paginates and searches the admin user list by username or display name', async () => {
        await seedUser(test.db, {
            username: 'alice',
            displayName: 'Alice Zhang',
        });
        await seedUser(test.db, { username: 'bob', displayName: 'Bob Li' });
        await seedUser(test.db, { username: 'carol', displayName: 'Carol' });

        const all = await listUsers(test.db, { page: 1, pageSize: 2 });
        expect(all.total).toBe(3);
        expect(all.rows).toHaveLength(2);

        const page2 = await listUsers(test.db, { page: 2, pageSize: 2 });
        expect(page2.rows).toHaveLength(1);

        const found = await listUsers(test.db, {
            query: 'ali',
            page: 1,
            pageSize: 20,
        });
        expect(found.total).toBe(1);
        expect(found.rows[0]?.username).toBe('alice');

        // `%` is escaped, so it matches literally instead of matching everything.
        const wildcard = await listUsers(test.db, {
            query: '%',
            page: 1,
            pageSize: 20,
        });
        expect(wildcard.total).toBe(0);
    });

    it('counts users, admins and banned accounts', async () => {
        await seedUser(test.db, { role: 'user' });
        await seedUser(test.db, { role: 'admin' });
        await seedUser(test.db, { role: 'user', status: 'banned' });

        const counts = await countUsers(test.db);
        expect(counts).toEqual({ total: 3, admins: 1, banned: 1 });

        const banned = await updateUser(
            test.db,
            (await seedUser(test.db, { username: 'dave' })).id,
            { status: 'banned', bannedReason: '垃圾信息' },
            '2026-02-01T00:00:00.000Z',
        );
        expect(banned?.status).toBe('banned');
        expect(banned?.banned_reason).toBe('垃圾信息');
        expect((await countUsers(test.db)).banned).toBe(2);
    });
});

describe('annotations repository', () => {
    it('stores the selector JSON and produces a DTO with viewer-relative flags', async () => {
        const author = await seedUser(test.db, { username: 'author' });
        const annotation = await seedAnnotation(test.db, author.id, {
            selectedText: 'the glass layer',
        });

        expect(annotation.selector).toContain('"exact":"the glass layer"');
        expect(annotation.comment_count).toBe(1);

        const authorView = toAnnotationDto(annotation, toViewer(author));
        expect(authorView.selector.exact).toBe('the glass layer');
        expect(authorView.isMine).toBe(true);
        expect(authorView.canDelete).toBe(true);
        expect(authorView.canModerate).toBe(false);
        expect(authorView.isOrphaned).toBe(false);

        const stranger = await seedUser(test.db);
        const strangerView = toAnnotationDto(annotation, toViewer(stranger));
        expect(strangerView.isMine).toBe(false);
        expect(strangerView.canDelete).toBe(false);

        const admin = await seedUser(test.db, { role: 'admin' });
        const adminView = toAnnotationDto(annotation, toViewer(admin));
        expect(adminView.canModerate).toBe(true);
        expect(adminView.canDelete).toBe(true);
    });

    it('only exposes hidden/deleted/orphaned annotations to their author or a moderator', async () => {
        const author = await seedUser(test.db, { username: 'author' });
        const stranger = await seedUser(test.db, { username: 'stranger' });
        const admin = await seedUser(test.db, {
            role: 'admin',
            username: 'admin',
        });

        const active = await seedAnnotation(test.db, author.id, {
            articleSlug: 'post-a',
        });
        const hidden = await seedAnnotation(test.db, author.id, {
            articleSlug: 'post-a',
            status: 'hidden',
        });
        const orphaned = await seedAnnotation(test.db, author.id, {
            articleSlug: 'post-a',
            status: 'orphaned',
        });
        const deleted = await seedAnnotation(test.db, author.id, {
            articleSlug: 'post-a',
            status: 'deleted',
        });

        const anonymous = await listAnnotationsByArticle(test.db, 'post-a', {
            viewerId: null,
            isModerator: false,
        });
        expect(anonymous.map((row) => row.id)).toEqual([active.id]);

        const strangerRows = await listAnnotationsByArticle(test.db, 'post-a', {
            viewerId: stranger.id,
            isModerator: false,
        });
        expect(strangerRows.map((row) => row.id)).toEqual([active.id]);

        const authorRows = await listAnnotationsByArticle(test.db, 'post-a', {
            viewerId: author.id,
            isModerator: false,
        });
        expect(authorRows.map((row) => row.id)).toEqual([
            active.id,
            hidden.id,
            orphaned.id,
            deleted.id,
        ]);

        const adminRows = await listAnnotationsByArticle(test.db, 'post-a', {
            viewerId: admin.id,
            isModerator: true,
        });
        expect(adminRows).toHaveLength(4);

        // Scoping is by slug.
        expect(
            await listAnnotationsByArticle(test.db, 'another-post', {
                viewerId: null,
                isModerator: false,
            }),
        ).toHaveLength(0);
    });

    it('excludes hidden comments from the public comment count', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);
        const reply = await seedComment(test.db, annotation.id, author.id, {
            content: 'hidden reply',
        });
        await updateCommentStatus(
            test.db,
            reply.id,
            'hidden',
            '2026-02-01T00:00:00.000Z',
        );

        expect(
            (await findAnnotationById(test.db, annotation.id))?.comment_count,
        ).toBe(1);
        expect(
            (
                await findAnnotationById(test.db, annotation.id, {
                    isModerator: true,
                })
            )?.comment_count,
        ).toBe(2);

        const publicRows = await listAnnotationsByArticle(
            test.db,
            'hello-world',
            {
                viewerId: null,
                isModerator: false,
            },
        );
        expect(publicRows[0]?.comment_count).toBe(1);

        const moderatorRows = await listAnnotationsByArticle(
            test.db,
            'hello-world',
            {
                viewerId: author.id,
                isModerator: true,
            },
        );
        expect(moderatorRows[0]?.comment_count).toBe(2);
    });

    it('soft deletes an annotation together with every comment in its thread', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);
        await seedComment(test.db, annotation.id, author.id, {
            content: 'reply',
        });

        expect(await countCommentsForAnnotation(test.db, annotation.id)).toBe(
            2,
        );

        const changed = await softDeleteAnnotation(
            test.db,
            annotation.id,
            '2026-02-01T00:00:00.000Z',
        );
        expect(changed).toBe(1);

        const row = await findAnnotationById(test.db, annotation.id);
        expect(row?.status).toBe('deleted');
        expect(row?.comment_count).toBe(0);

        const commentStatuses = test.all(
            'SELECT status FROM annotation_comments WHERE annotation_id = ?',
            annotation.id,
        );
        expect(commentStatuses.map((entry) => entry.status)).toEqual([
            'deleted',
            'deleted',
        ]);

        // The row still exists: soft delete only flips `status`.
        expect(test.all('SELECT id FROM annotations').length).toBe(1);
    });

    it('restores a hidden annotation through updateAnnotationStatus', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id, {
            status: 'hidden',
        });

        const changed = await updateAnnotationStatus(
            test.db,
            annotation.id,
            'active',
            '2026-02-01T00:00:00.000Z',
        );
        expect(changed).toBe(1);

        const row = await findAnnotationById(test.db, annotation.id);
        expect(row?.status).toBe('active');
        expect(row?.updated_at).toBe('2026-02-01T00:00:00.000Z');
        expect(
            await updateAnnotationStatus(
                test.db,
                'missing-id',
                'active',
                '2026-02-01T00:00:00.000Z',
            ),
        ).toBe(0);
    });

    it('filters the admin moderation list by slug, author, status and free-text query', async () => {
        const alice = await seedUser(test.db, {
            username: 'alice',
            displayName: 'Alice',
        });
        const bob = await seedUser(test.db, {
            username: 'bob',
            displayName: 'Bob',
        });

        await seedAnnotation(test.db, alice.id, {
            articleSlug: 'post-a',
            selectedText: 'glass buttons',
        });
        await seedAnnotation(test.db, alice.id, {
            articleSlug: 'post-b',
            selectedText: 'liquid metal',
        });
        await seedAnnotation(test.db, bob.id, {
            articleSlug: 'post-a',
            status: 'hidden',
            selectedText: 'noise',
        });

        const bySlug = await listAnnotationsForAdmin(test.db, {
            slug: 'post-a',
            page: 1,
            pageSize: 20,
        });
        expect(bySlug.total).toBe(2);

        const byAuthor = await listAnnotationsForAdmin(test.db, {
            userId: bob.id,
            page: 1,
            pageSize: 20,
        });
        expect(byAuthor.total).toBe(1);

        const byStatus = await listAnnotationsForAdmin(test.db, {
            status: 'hidden',
            page: 1,
            pageSize: 20,
        });
        expect(byStatus.total).toBe(1);

        const bySelectedText = await listAnnotationsForAdmin(test.db, {
            query: 'glass',
            page: 1,
            pageSize: 20,
        });
        expect(bySelectedText.total).toBe(1);
        expect(bySelectedText.rows[0]?.selected_text).toBe('glass buttons');

        const byUsername = await listAnnotationsForAdmin(test.db, {
            query: 'bob',
            page: 1,
            pageSize: 20,
        });
        expect(byUsername.total).toBe(1);

        const combined = await listAnnotationsForAdmin(test.db, {
            slug: 'post-a',
            status: 'active',
            query: 'glass',
            page: 1,
            pageSize: 1,
        });
        expect(combined.total).toBe(1);
        expect(combined.rows).toHaveLength(1);

        const beyondLastPage = await listAnnotationsForAdmin(test.db, {
            page: 5,
            pageSize: 20,
        });
        expect(beyondLastPage.rows).toHaveLength(0);
        expect(beyondLastPage.total).toBe(3);
    });

    it('counts annotations per status', async () => {
        const author = await seedUser(test.db);
        await seedAnnotation(test.db, author.id);
        await seedAnnotation(test.db, author.id, { status: 'hidden' });
        await seedAnnotation(test.db, author.id, { status: 'orphaned' });
        await seedAnnotation(test.db, author.id, { status: 'deleted' });

        const counts = await countAnnotationsByStatus(test.db);
        expect(counts).toEqual({
            total: 4,
            active: 1,
            hidden: 1,
            deleted: 1,
            orphaned: 1,
        });
    });
});

describe('comments repository', () => {
    it('returns the thread oldest first and drops hidden comments for non-moderators', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);
        const reply = await seedComment(test.db, annotation.id, author.id, {
            content: 'reply',
        });
        await updateCommentStatus(
            test.db,
            reply.id,
            'hidden',
            '2026-02-01T00:00:00.000Z',
        );

        const publicThread = await listCommentsByAnnotation(
            test.db,
            annotation.id,
            { isModerator: false },
        );
        expect(publicThread.map((row) => row.content)).toEqual([
            '这是一条标注的起始评论',
        ]);

        const moderated = await listCommentsByAnnotation(
            test.db,
            annotation.id,
            { isModerator: true },
        );
        expect(moderated.map((row) => row.content)).toEqual([
            '这是一条标注的起始评论',
            'reply',
        ]);
    });

    it('keeps soft-deleted comments in the thread but out of the comment count', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);
        const reply = await seedComment(test.db, annotation.id, author.id, {
            content: 'reply',
        });

        await softDeleteComment(test.db, reply.id, '2026-02-01T00:00:00.000Z');
        expect((await findCommentById(test.db, reply.id))?.status).toBe(
            'deleted',
        );
        expect(await countCommentsForAnnotation(test.db, annotation.id)).toBe(
            1,
        );

        const thread = await listCommentsByAnnotation(test.db, annotation.id, {
            isModerator: false,
        });
        expect(thread).toHaveLength(2);

        // A second delete is a no-op (idempotent 204 at the route level).
        expect(
            await softDeleteComment(
                test.db,
                reply.id,
                '2026-02-02T00:00:00.000Z',
            ),
        ).toBe(0);
    });

    it('stores nesting depth on replies', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);
        const [opening] = await listCommentsByAnnotation(
            test.db,
            annotation.id,
            { isModerator: true },
        );
        const reply = await seedComment(test.db, annotation.id, author.id, {
            parentId: opening?.id ?? null,
            depth: 2,
        });
        expect(reply.depth).toBe(2);
        expect(reply.parent_id).toBeTruthy();
    });
});

describe('reports repository', () => {
    it('enforces one report per user and target', async () => {
        const author = await seedUser(test.db);
        const reporter = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);

        const input = {
            id: crypto.randomUUID(),
            targetType: 'annotation' as const,
            targetId: annotation.id,
            reporterId: reporter.id,
            reason: 'spam' as const,
            detail: null,
            createdAt: '2026-02-01T00:00:00.000Z',
        };

        await insertReport(test.db, input);

        await expect(
            insertReport(test.db, { ...input, id: crypto.randomUUID() }),
        ).rejects.toThrow(/UNIQUE constraint failed/);

        // A different reporter may report the same target.
        const otherReporter = await seedUser(test.db);
        await insertReport(test.db, {
            ...input,
            id: crypto.randomUUID(),
            reporterId: otherReporter.id,
        });
        expect(test.all('SELECT id FROM annotation_reports').length).toBe(2);

        expect(
            await findOpenReportByReporter(test.db, {
                targetType: 'annotation',
                targetId: annotation.id,
                reporterId: reporter.id,
            }),
        ).not.toBeNull();
    });

    it('resolves only open reports and snapshots the reported content', async () => {
        const author = await seedUser(test.db, { username: 'author' });
        const reporter = await seedUser(test.db, { username: 'reporter' });
        const admin = await seedUser(test.db, {
            username: 'moderator',
            role: 'admin',
        });
        const annotation = await seedAnnotation(test.db, author.id, {
            selectedText: 'spammy text',
        });
        const comment = await seedComment(test.db, annotation.id, author.id, {
            content: 'spammy reply',
        });

        const reportId = crypto.randomUUID();
        await insertReport(test.db, {
            id: reportId,
            targetType: 'annotation',
            targetId: annotation.id,
            reporterId: reporter.id,
            reason: 'spam',
            detail: '重复广告',
            createdAt: '2026-02-01T00:00:00.000Z',
        });
        const commentReportId = crypto.randomUUID();
        await insertReport(test.db, {
            id: commentReportId,
            targetType: 'comment',
            targetId: comment.id,
            reporterId: reporter.id,
            reason: 'harassment',
            detail: null,
            createdAt: '2026-02-01T00:00:01.000Z',
        });

        const report = await findReportById(test.db, reportId);
        expect(report?.reporter_username).toBe('reporter');
        expect(report?.target_excerpt).toBe('spammy text');
        expect(report?.target_article_slug).toBe('hello-world');
        expect(report?.target_status).toBe('active');
        // A report on an annotation has no parent annotation.
        expect(report?.target_annotation_id).toBeNull();

        const commentReport = await findReportById(test.db, commentReportId);
        expect(commentReport?.target_excerpt).toBe('spammy reply');
        expect(commentReport?.target_article_slug).toBe('hello-world');
        // A report on a comment points at its parent annotation for moderation.
        expect(commentReport?.target_annotation_id).toBe(annotation.id);
        expect(commentReport?.target_status).toBe('active');

        expect(
            await resolveReport(
                test.db,
                reportId,
                'resolved',
                '2026-02-02T00:00:00.000Z',
                admin.id,
            ),
        ).toBe(1);
        expect(
            await resolveReport(
                test.db,
                reportId,
                'dismissed',
                '2026-02-03T00:00:00.000Z',
                admin.id,
            ),
        ).toBe(0);

        const resolved = await findReportById(test.db, reportId);
        expect(resolved?.status).toBe('resolved');
        expect(resolved?.resolved_at).toBe('2026-02-02T00:00:00.000Z');

        const queue = await listReports(test.db, {
            status: 'open',
            page: 1,
            pageSize: 20,
        });
        expect(queue.total).toBe(1);
        expect(queue.rows[0]?.id).toBe(commentReportId);

        const allReports = await listReports(test.db, {
            page: 1,
            pageSize: 20,
        });
        expect(allReports.total).toBe(2);
        // Open reports sort first even without a status filter.
        expect(allReports.rows[0]?.status).toBe('open');
    });
});

describe('activity log repository', () => {
    it("lists activity newest first with the actor's name", async () => {
        const actor = await seedUser(test.db, {
            username: 'moderator',
            displayName: 'Moderator',
        });

        await insertActivity(test.db, {
            id: crypto.randomUUID(),
            actorId: actor.id,
            action: 'annotation.hidden',
            targetType: 'annotation',
            targetId: 'annotation-1',
            meta: JSON.stringify({ from: 'active' }),
            createdAt: '2026-02-01T00:00:00.000Z',
        });
        await insertActivity(test.db, {
            id: crypto.randomUUID(),
            actorId: null,
            action: 'report.created',
            targetType: 'report',
            targetId: 'report-1',
            meta: null,
            createdAt: '2026-02-02T00:00:00.000Z',
        });

        const { rows, total } = await listActivity(test.db, {
            page: 1,
            pageSize: 20,
        });
        expect(total).toBe(2);
        expect(rows[0]?.action).toBe('report.created');
        expect(rows[0]?.actor_username).toBeNull();
        expect(rows[1]?.actor_username).toBe('moderator');
        expect(rows[1]?.meta).toBe(JSON.stringify({ from: 'active' }));
    });
});

describe('rate limit repository', () => {
    it('increments inside one window and resets when the window rolls over', async () => {
        // Callers floor `now` to the window start; 0 is the hour starting at epoch.
        const first = await consumeRateLimit(
            test.db,
            'annotationCreate:user:u1',
            0,
        );
        expect(first).toEqual({ windowStart: 0, count: 1 });

        const second = await consumeRateLimit(
            test.db,
            'annotationCreate:user:u1',
            0,
        );
        expect(second).toEqual({ windowStart: 0, count: 2 });

        const nextWindow = await consumeRateLimit(
            test.db,
            'annotationCreate:user:u1',
            3600,
        );
        expect(nextWindow).toEqual({ windowStart: 3600, count: 1 });

        expect(
            await readRateLimit(test.db, 'annotationCreate:user:u1'),
        ).toEqual({
            windowStart: 3600,
            count: 1,
        });
        expect(await readRateLimit(test.db, 'missing')).toBeNull();
    });

    it('clears and prunes windows', async () => {
        await consumeRateLimit(test.db, 'commentCreate:user:u1', 1000);
        await consumeRateLimit(test.db, 'commentCreate:user:u2', 2000);

        expect(await clearRateLimit(test.db, 'commentCreate:user:u1')).toBe(1);
        expect(await pruneRateLimits(test.db, 2000)).toBe(0);
        expect(await pruneRateLimits(test.db, 2001)).toBe(1);
        expect(test.all('SELECT key FROM rate_limits')).toHaveLength(0);
    });
});
