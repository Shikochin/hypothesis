import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    countCommentLikes,
    deleteCommentLike,
    insertCommentLike,
    listCommentLikes,
} from '@/server/database/repositories/comment-likes';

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

describe('annotation comment likes', () => {
    it('counts one like per user and toggles idempotently', async () => {
        const author = await seedUser(test.db);
        const reader = await seedUser(test.db, { username: 'reader' });
        const other = await seedUser(test.db, { username: 'other' });
        const annotation = await seedAnnotation(test.db, author.id, {
            articleSlug: 'hello',
        });
        const comment = await seedComment(test.db, annotation.id, author.id);

        await insertCommentLike(test.db, {
            commentId: comment.id,
            userId: reader.id,
            createdAt: '2026-12-10T12:00:00.000Z',
        });
        await insertCommentLike(test.db, {
            commentId: comment.id,
            userId: reader.id,
            createdAt: '2026-12-10T12:00:01.000Z',
        });
        await insertCommentLike(test.db, {
            commentId: comment.id,
            userId: other.id,
            createdAt: '2026-12-10T12:00:02.000Z',
        });

        expect(await countCommentLikes(test.db, comment.id, reader.id)).toEqual(
            {
                count: 2,
                liked: true,
            },
        );

        const perThread = await listCommentLikes(
            test.db,
            annotation.id,
            reader.id,
        );
        expect(perThread.get(comment.id)).toEqual({ count: 2, liked: true });

        await deleteCommentLike(test.db, {
            commentId: comment.id,
            userId: reader.id,
        });
        expect(await countCommentLikes(test.db, comment.id, reader.id)).toEqual(
            {
                count: 1,
                liked: false,
            },
        );
    });
});
