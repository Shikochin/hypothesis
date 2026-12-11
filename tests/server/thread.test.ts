import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createAnnotationComment } from '@/server/annotations/thread';
import { toCommentDto } from '@/server/database/mappers';
import { listCommentsByAnnotation } from '@/server/database/repositories/comments';
import { insertComment } from '@/server/database/repositories/comments';

import {
    createTestDatabase,
    type SqliteTestDatabase,
} from '../helpers/d1-sqlite';
import {
    seedAnnotation,
    seedComment,
    seedUser,
    sessionUser,
} from '../helpers/fixtures';

let test: SqliteTestDatabase;

beforeEach(() => {
    test = createTestDatabase();
});

afterEach(() => {
    test.close();
});

describe('annotation thread comments', () => {
    it('creates replies at depth 2 and 3 and rejects depth 4', async () => {
        const author = await seedUser(test.db, { username: 'author' });
        const replier = await seedUser(test.db, { username: 'replier' });
        const annotation = await seedAnnotation(test.db, author.id);
        const [opening] = await listCommentsByAnnotation(
            test.db,
            annotation.id,
            {
                isModerator: false,
            },
        );
        expect(opening?.depth).toBe(1);

        const depth2 = await createAnnotationComment(test.db, {
            annotationId: annotation.id,
            parentId: opening?.id ?? null,
            content: '第二层',
            viewer: sessionUser(replier),
        });
        expect(depth2.ok).toBe(true);
        if (depth2.ok) {
            expect(depth2.comment.depth).toBe(2);
            expect(depth2.comment.author_username).toBe('replier');
            expect(
                toCommentDto(depth2.comment, sessionUser(replier)).isMine,
            ).toBe(true);
        }

        const depth3 = await createAnnotationComment(test.db, {
            annotationId: annotation.id,
            parentId: depth2.ok ? depth2.comment.id : '',
            content: '第三层',
            viewer: sessionUser(replier),
        });
        expect(depth3.ok).toBe(true);
        if (depth3.ok) expect(depth3.comment.depth).toBe(3);

        const depth4 = await createAnnotationComment(test.db, {
            annotationId: annotation.id,
            parentId: depth3.ok ? depth3.comment.id : '',
            content: '第四层',
            viewer: sessionUser(replier),
        });
        expect(depth4.ok).toBe(false);
        if (!depth4.ok) {
            expect(depth4.reason).toBe('depth_exceeded');
            expect(depth4.message).toBe('回复层级最多 3 层');
            expect(depth4.field).toBe('parentId');
        }

        // Nothing was written for the rejected reply.
        expect(test.all('SELECT id FROM annotation_comments').length).toBe(3);
    });

    it('rejects a parent that belongs to another thread', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);
        const other = await seedAnnotation(test.db, author.id);
        const foreignComment = await seedComment(test.db, other.id, author.id);

        const result = await createAnnotationComment(test.db, {
            annotationId: annotation.id,
            parentId: foreignComment.id,
            content: '错位回复',
            viewer: sessionUser(author),
        });

        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.reason).toBe('parent_not_found');
            expect(result.message).toBe('回复的评论不存在');
        }
    });

    it('closes hidden and deleted threads to new replies', async () => {
        const author = await seedUser(test.db);
        const stranger = await seedUser(test.db);
        const hidden = await seedAnnotation(test.db, author.id, {
            status: 'hidden',
        });
        const deleted = await seedAnnotation(test.db, author.id, {
            status: 'deleted',
        });

        const authorHidden = await createAnnotationComment(test.db, {
            annotationId: hidden.id,
            parentId: null,
            content: '还能评论吗',
            viewer: sessionUser(author),
        });
        expect(authorHidden.ok).toBe(false);
        if (!authorHidden.ok)
            expect(authorHidden.reason).toBe('annotation_closed');

        // Restricted annotations do not even reveal themselves to strangers.
        const strangerHidden = await createAnnotationComment(test.db, {
            annotationId: hidden.id,
            parentId: null,
            content: '你好',
            viewer: sessionUser(stranger),
        });
        expect(strangerHidden.ok).toBe(false);
        if (!strangerHidden.ok)
            expect(strangerHidden.reason).toBe('annotation_not_found');

        const authorDeleted = await createAnnotationComment(test.db, {
            annotationId: deleted.id,
            parentId: null,
            content: '已删除',
            viewer: sessionUser(author),
        });
        expect(authorDeleted.ok).toBe(false);
        if (!authorDeleted.ok)
            expect(authorDeleted.reason).toBe('annotation_closed');
    });

    it('allows replies to orphaned annotations but not to missing ones', async () => {
        const author = await seedUser(test.db);
        const orphaned = await seedAnnotation(test.db, author.id, {
            status: 'orphaned',
        });

        const result = await createAnnotationComment(test.db, {
            annotationId: orphaned.id,
            parentId: null,
            content: '定位失效仍可讨论',
            viewer: sessionUser(author),
        });
        expect(result.ok).toBe(true);

        const missing = await createAnnotationComment(test.db, {
            annotationId: '00000000-0000-0000-0000-000000000000',
            parentId: null,
            content: '不存在',
            viewer: sessionUser(author),
        });
        expect(missing.ok).toBe(false);
        if (!missing.ok) expect(missing.reason).toBe('annotation_not_found');
    });

    it('stops at 200 comments per thread', async () => {
        const author = await seedUser(test.db);
        const annotation = await seedAnnotation(test.db, author.id);

        // The opening comment already counts as one, so seed 199 more.
        for (let index = 0; index < 199; index += 1) {
            await insertComment(test.db, {
                id: crypto.randomUUID(),
                annotationId: annotation.id,
                parentId: null,
                authorId: author.id,
                content: `填充评论 ${index}`,
                depth: 1,
                createdAt: new Date(
                    Date.UTC(2026, 0, 2, 0, 0, index),
                ).toISOString(),
                updatedAt: '2026-01-01T00:00:00.000Z',
            });
        }

        const result = await createAnnotationComment(test.db, {
            annotationId: annotation.id,
            parentId: null,
            content: '第 201 条',
            viewer: sessionUser(author),
        });

        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.reason).toBe('thread_full');
            expect(result.message).toContain('200');
        }
    });
});
