import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { POST_COMMENT_LIMITS } from '@/features/comments/types';
import {
    createPostComment,
    deletePostComment,
} from '@/server/comments/post-thread';
import {
    countLikes,
    deleteLike,
    insertLike,
    listCommentsByArticle,
    listLikesByArticle,
} from '@/server/database/repositories/post-comments';

import {
    createTestDatabase,
    type SqliteTestDatabase,
} from '../helpers/d1-sqlite';
import { seedUser, sessionUser } from '../helpers/fixtures';

let test: SqliteTestDatabase;

beforeEach(() => {
    test = createTestDatabase();
});

afterEach(() => {
    test.close();
});

function rows(): Array<{ id: string; status: string }> {
    return test.all('SELECT id, status FROM post_comments') as Array<{
        id: string;
        status: string;
    }>;
}

describe('post comments', () => {
    it('nests replies up to the depth limit and rejects the next one', async () => {
        const author = await seedUser(test.db, { username: 'reader' });

        const created = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: null,
            content: '第一条评论',
            viewer: sessionUser(author),
        });
        expect(created.ok).toBe(true);
        if (!created.ok) return;
        expect(created.comment.depth).toBe(1);
        expect(created.comment.author_username).toBe('reader');
        // Publishing is immediate: nothing waits in an approval queue.
        expect(created.comment.status).toBe('active');

        let parentId = created.comment.id;
        let depth = 1;
        while (depth < POST_COMMENT_LIMITS.replyDepthMax) {
            const reply = await createPostComment(test.db, {
                articleSlug: 'hello',
                parentId,
                content: `第 ${depth + 1} 层`,
                viewer: sessionUser(author),
            });
            expect(reply.ok).toBe(true);
            if (!reply.ok) return;
            expect(reply.comment.depth).toBe(depth + 1);
            parentId = reply.comment.id;
            depth += 1;
        }

        const tooDeep = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId,
            content: '超出层级',
            viewer: sessionUser(author),
        });
        expect(tooDeep.ok).toBe(false);
        if (!tooDeep.ok) {
            expect(tooDeep.reason).toBe('depth_exceeded');
            expect(tooDeep.field).toBe('parentId');
        }

        expect(rows()).toHaveLength(POST_COMMENT_LIMITS.replyDepthMax);
    });

    it('rejects a parent that belongs to another article', async () => {
        const author = await seedUser(test.db);
        const elsewhere = await createPostComment(test.db, {
            articleSlug: 'another-post',
            parentId: null,
            content: '别处的评论',
            viewer: sessionUser(author),
        });
        expect(elsewhere.ok).toBe(true);
        if (!elsewhere.ok) return;

        const result = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: elsewhere.comment.id,
            content: '跨文章回复',
            viewer: sessionUser(author),
        });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.reason).toBe('parent_not_found');
    });

    it('closes a thread once its parent is deleted', async () => {
        const author = await seedUser(test.db);
        const created = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: null,
            content: '将被删除',
            viewer: sessionUser(author),
        });
        if (!created.ok) throw new Error('setup failed');

        const deleted = await deletePostComment(test.db, {
            id: created.comment.id,
            articleSlug: 'hello',
            viewer: sessionUser(author),
        });
        expect(deleted.ok).toBe(true);

        const reply = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: created.comment.id,
            content: '迟到的回复',
            viewer: sessionUser(author),
        });
        expect(reply.ok).toBe(false);
        if (!reply.ok) expect(reply.reason).toBe('parent_closed');
    });

    it('only lets the author or a moderator delete', async () => {
        const author = await seedUser(test.db, { username: 'author' });
        const stranger = await seedUser(test.db, { username: 'stranger' });
        const moderator = await seedUser(test.db, {
            username: 'mod',
            role: 'admin',
        });

        const created = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: null,
            content: '我的评论',
            viewer: sessionUser(author),
        });
        if (!created.ok) throw new Error('setup failed');

        const denied = await deletePostComment(test.db, {
            id: created.comment.id,
            articleSlug: 'hello',
            viewer: sessionUser(stranger),
        });
        expect(denied.ok).toBe(false);
        if (!denied.ok) expect(denied.reason).toBe('forbidden');

        const moderatorDelete = await deletePostComment(test.db, {
            id: created.comment.id,
            articleSlug: 'hello',
            viewer: sessionUser(moderator),
        });
        expect(moderatorDelete.ok).toBe(true);
        if (moderatorDelete.ok)
            expect(moderatorDelete.comment.status).toBe('deleted');

        // Deleted is final.
        const again = await deletePostComment(test.db, {
            id: created.comment.id,
            articleSlug: 'hello',
            viewer: sessionUser(author),
        });
        expect(again.ok).toBe(false);
    });

    it('never deletes through the wrong article path', async () => {
        const author = await seedUser(test.db);
        const created = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: null,
            content: '保护起来',
            viewer: sessionUser(author),
        });
        if (!created.ok) throw new Error('setup failed');

        const wrongSlug = await deletePostComment(test.db, {
            id: created.comment.id,
            articleSlug: 'other-post',
            viewer: sessionUser(author),
        });
        expect(wrongSlug.ok).toBe(false);
        if (!wrongSlug.ok) expect(wrongSlug.reason).toBe('not_found');
        expect(rows().every((row) => row.status === 'active')).toBe(true);
    });

    it('counts likes per comment and stays idempotent', async () => {
        const author = await seedUser(test.db);
        const reader = await seedUser(test.db, { username: 'reader' });
        const other = await seedUser(test.db, { username: 'other' });

        const comment = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: null,
            content: '点赞我',
            viewer: sessionUser(author),
        });
        if (!comment.ok) throw new Error('setup failed');
        const id = comment.comment.id;

        await insertLike(test.db, {
            commentId: id,
            userId: reader.id,
            createdAt: '2026-12-10T12:00:00.000Z',
        });
        // Liking twice is one like.
        await insertLike(test.db, {
            commentId: id,
            userId: reader.id,
            createdAt: '2026-12-10T12:00:01.000Z',
        });
        await insertLike(test.db, {
            commentId: id,
            userId: other.id,
            createdAt: '2026-12-10T12:00:02.000Z',
        });

        expect(await countLikes(test.db, id, reader.id)).toEqual({
            count: 2,
            liked: true,
        });
        expect(await countLikes(test.db, id, null)).toEqual({
            count: 2,
            liked: false,
        });

        const perArticle = await listLikesByArticle(
            test.db,
            'hello',
            reader.id,
        );
        expect(perArticle.get(id)).toEqual({ count: 2, liked: true });

        await deleteLike(test.db, { commentId: id, userId: reader.id });
        await deleteLike(test.db, { commentId: id, userId: reader.id });
        expect(await countLikes(test.db, id, reader.id)).toEqual({
            count: 1,
            liked: false,
        });
    });

    it('lists deleted comments as placeholders but hides hidden ones from readers', async () => {
        const author = await seedUser(test.db);
        const first = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: null,
            content: '保留占位',
            viewer: sessionUser(author),
        });
        if (!first.ok) throw new Error('setup failed');
        await deletePostComment(test.db, {
            id: first.comment.id,
            articleSlug: 'hello',
            viewer: sessionUser(author),
        });

        const second = await createPostComment(test.db, {
            articleSlug: 'hello',
            parentId: null,
            content: '将被隐藏',
            viewer: sessionUser(author),
        });
        if (!second.ok) throw new Error('setup failed');
        await test.db
            .prepare("UPDATE post_comments SET status = 'hidden' WHERE id = ?")
            .bind(second.comment.id)
            .run();

        const readerView = await listCommentsByArticle(test.db, 'hello', {
            isModerator: false,
        });
        expect(readerView.map((row) => row.status)).toEqual(['deleted']);

        const moderatorView = await listCommentsByArticle(test.db, 'hello', {
            isModerator: true,
        });
        expect(moderatorView.map((row) => row.status).sort()).toEqual([
            'deleted',
            'hidden',
        ]);
    });
});
