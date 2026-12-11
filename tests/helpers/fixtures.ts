/**
 * Test fixtures.
 *
 * Fixtures go through the repositories so the rows they create are the same
 * rows the API would create (same status defaults, same JSON encoding).
 */

import type { SessionUser } from '@/features/annotations/types';

import type { D1Database } from '@/server/database/d1';
import type {
    AnnotationWithAuthorRow,
    CommentWithAuthorRow,
    UserRow,
} from '@/server/database/mappers';
import { toSessionUser } from '@/server/database/mappers';
import {
    findAnnotationById,
    insertAnnotation,
    markAnnotationOrphaned,
    updateAnnotationStatus,
} from '@/server/database/repositories/annotations';
import {
    findCommentById,
    insertComment,
} from '@/server/database/repositories/comments';
import {
    updateUser,
    upsertGithubUser,
} from '@/server/database/repositories/users';

export const FIXED_NOW = '2026-01-01T00:00:00.000Z';

export type SeedUserOptions = {
    id?: string;
    username?: string;
    displayName?: string;
    role?: 'user' | 'admin';
    status?: 'active' | 'banned';
};

let sequence = 0;
function nextSequence(): number {
    sequence += 1;
    return sequence;
}

let clock = Date.parse(FIXED_NOW);
/** Monotonically increasing timestamp so ordering assertions are deterministic. */
function nextTimestamp(): string {
    clock += 1000;
    return new Date(clock).toISOString();
}

export async function seedUser(
    db: D1Database,
    options: SeedUserOptions = {},
): Promise<UserRow> {
    const index = nextSequence();
    const id = options.id ?? `user-${String(index).padStart(4, '0')}`;
    const username = options.username ?? `member${index}`;

    let row = await upsertGithubUser(
        db,
        id,
        {
            providerUserId: id,
            username,
            displayName: options.displayName ?? username,
            avatarUrl: null,
        },
        { promoteToAdmin: options.role === 'admin', now: nextTimestamp() },
    );

    if (options.role !== undefined || options.status !== undefined) {
        const updated = await updateUser(
            db,
            id,
            {
                role: options.role,
                status: options.status,
                ...(options.status === 'banned'
                    ? { bannedReason: '测试封禁' }
                    : {}),
            },
            FIXED_NOW,
        );
        if (updated !== null) row = updated;
    }

    return row;
}

/** `SessionUser` view of a seeded user (what the guards hand to routes). */
export function sessionUser(row: UserRow): SessionUser {
    return toSessionUser(row);
}

export type SeedAnnotationOptions = {
    articleSlug?: string;
    selectedText?: string;
    content?: string;
    contentHash?: string;
    status?: 'active' | 'hidden' | 'deleted' | 'orphaned';
    createdAt?: string;
};

export async function seedAnnotation(
    db: D1Database,
    authorId: string,
    options: SeedAnnotationOptions = {},
): Promise<AnnotationWithAuthorRow> {
    const id = crypto.randomUUID();
    const createdAt = options.createdAt ?? nextTimestamp();
    const selectedText = options.selectedText ?? '被选中的文本';

    await insertAnnotation(db, {
        id,
        articleSlug: options.articleSlug ?? 'hello-world',
        articleRevision: options.contentHash ?? 'hash-fixture',
        contentHash: options.contentHash ?? 'hash-fixture',
        selector: JSON.stringify({
            exact: selectedText,
            prefix: '前文',
            suffix: '后文',
            start: 10,
            end: 10 + selectedText.length,
        }),
        selectedText,
        startOffset: 10,
        endOffset: 10 + selectedText.length,
        authorId,
        createdAt,
        updatedAt: createdAt,
    });

    await insertComment(db, {
        id: crypto.randomUUID(),
        annotationId: id,
        parentId: null,
        authorId,
        content: options.content ?? '这是一条标注的起始评论',
        depth: 1,
        createdAt,
        updatedAt: createdAt,
    });

    if (options.status === 'orphaned') {
        await markAnnotationOrphaned(db, id, createdAt);
    } else if (options.status !== undefined && options.status !== 'active') {
        await updateAnnotationStatus(db, id, options.status, createdAt);
    }

    const row = await findAnnotationById(db, id);
    if (row === null) throw new Error('fixture: annotation was not created');
    return row;
}

export type SeedCommentOptions = {
    content?: string;
    parentId?: string | null;
    depth?: number;
};

export async function seedComment(
    db: D1Database,
    annotationId: string,
    authorId: string,
    options: SeedCommentOptions = {},
): Promise<CommentWithAuthorRow> {
    const id = crypto.randomUUID();
    await insertComment(db, {
        id,
        annotationId,
        parentId: options.parentId ?? null,
        authorId,
        content: options.content ?? '一条测试评论',
        depth: options.depth ?? 1,
        createdAt: nextTimestamp(),
        updatedAt: FIXED_NOW,
    });
    const row = await findCommentById(db, id);
    if (row === null) throw new Error('fixture: comment was not created');
    return row;
}
