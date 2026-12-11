#!/usr/bin/env tsx
/**
 * End-to-end API smoke test.
 *
 *   pnpm smoke            # against http://localhost:3000
 *   BASE_URL=... pnpm smoke
 *
 * Requires a running server (`pnpm dev` or `pnpm preview`) bound to the **local**
 * D1 database, because this script seeds a user + session directly through
 * `wrangler d1 execute --local` and then talks to the real route handlers with
 * real cookies. It cleans up every row it creates.
 *
 * This exercises the parts unit tests cannot: the HTTP surface, cookie parsing,
 * CSRF double-submit, D1 bindings and the permission checks end to end.
 */
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';

import type {
    AnnotationDto,
    AnnotationCommentDto,
    AnnotationThreadDto,
} from '@/features/annotations/types';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const DB_BINDING = 'DB';

type Check = { name: string; ok: boolean; detail?: string };
const checks: Check[] = [];

function check(name: string, ok: boolean, detail = ''): void {
    checks.push({ name, ok, detail });
    process.stdout.write(
        `${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}\n`,
    );
}

function sql(statement: string): void {
    execFileSync(
        'pnpm',
        [
            'exec',
            'wrangler',
            'd1',
            'execute',
            DB_BINDING,
            '--local',
            '--command',
            statement,
        ],
        { stdio: 'pipe', cwd: process.cwd() },
    );
}

function sha256Hex(value: string): string {
    return createHash('sha256').update(value).digest('hex');
}

function id(prefix: string): string {
    return `${prefix}_${randomBytes(6).toString('hex')}`;
}

type Json<T> = {
    data?: T;
    error?: { code: string; message: string; fields?: Record<string, string> };
};

async function readJson<T>(response: Response): Promise<Json<T>> {
    try {
        return (await response.json()) as Json<T>;
    } catch {
        return {};
    }
}

async function main(): Promise<void> {
    try {
        const probe = await fetch(`${BASE}/api/health`);
        if (!probe.ok) throw new Error(`unhealthy: ${probe.status}`);
    } catch (error) {
        throw new Error(
            `Cannot reach ${BASE}. Start the dev server first (\`pnpm dev\`) — ${String(error)}`,
        );
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(`hb-session-v1:${token}`);
    const userId = id('u_smoke');
    const sessionId = id('s_smoke');
    const now = new Date().toISOString();
    const expires = new Date(Date.now() + 86_400_000).toISOString();

    sql(`DELETE FROM sessions WHERE id = '${sessionId}'`);
    sql(`DELETE FROM users WHERE id = '${userId}'`);
    sql(
        `INSERT INTO users (id, provider, provider_user_id, username, display_name, avatar_url, role, status, created_at, updated_at) ` +
            `VALUES ('${userId}', 'github', '${userId}', 'smoke-tester', 'Smoke Tester', NULL, 'user', 'active', '${now}', '${now}')`,
    );
    sql(
        `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_hash, created_at, expires_at) ` +
            `VALUES ('${sessionId}', '${userId}', '${tokenHash}', 'smoke', NULL, '${now}', '${expires}')`,
    );

    try {
        // ---------------------------------------------------------------- session
        const sessionRes = await fetch(`${BASE}/api/auth/session`, {
            headers: { cookie: `hb_session=${token}` },
        });
        const session = await readJson<{
            user: { id: string } | null;
            csrfToken: string;
        }>(sessionRes);
        const csrfCookie = (sessionRes.headers.getSetCookie?.() ?? [])
            .map((value) => value.split(';')[0])
            .find((value) => value?.startsWith('hb_csrf='));
        const csrfValue = csrfCookie ? csrfCookie.slice('hb_csrf='.length) : '';

        check(
            'session resolves the seeded user',
            session.data?.user?.id === userId,
        );
        check('session issues a signed CSRF cookie', csrfValue.includes('.'));

        const cookie = `hb_session=${token}; hb_csrf=${csrfValue}`;
        const headers = {
            'content-type': 'application/json',
            cookie,
            'x-csrf-token': csrfValue,
        };

        // ------------------------------------------------------------ read access
        const listRes = await fetch(`${BASE}/api/annotations?slug=hello-world`);
        const list = await readJson<{ annotations: AnnotationDto[] }>(listRes);
        check(
            'public annotation list is readable',
            listRes.status === 200 && Array.isArray(list.data?.annotations),
            `status ${listRes.status}`,
        );

        // -------------------------------------------------------------- rejections
        const anon = await fetch(`${BASE}/api/annotations`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: '{}',
        });
        check(
            'create without a session is rejected',
            [401, 403].includes(anon.status),
            `status ${anon.status}`,
        );

        const noCsrf = await fetch(`${BASE}/api/annotations`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', cookie },
            body: JSON.stringify({
                articleSlug: 'hello-world',
                contentHash: 'deadbeefdeadbeef',
                selectedText: '写作工具',
                selector: {
                    exact: '写作工具',
                    prefix: '消失',
                    suffix: '应该',
                    start: 0,
                    end: 4,
                },
                content: 'csrf probe',
            }),
        });
        check(
            'create without a CSRF token is rejected',
            noCsrf.status === 403,
            `status ${noCsrf.status}`,
        );

        // ----------------------------------------------------------------- create
        const createRes = await fetch(`${BASE}/api/annotations`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                articleSlug: 'hello-world',
                contentHash: 'deadbeefdeadbeef',
                selectedText: '写作工具',
                selector: {
                    exact: '写作工具',
                    prefix: '消失',
                    suffix: '应该',
                    start: 0,
                    end: 4,
                },
                content: '这条批注来自 smoke test。',
            }),
        });
        const created = await readJson<AnnotationDto>(createRes);
        const annotationId = created.data?.id;
        check(
            'create returns a new annotation',
            createRes.status === 201 && Boolean(annotationId),
            `status ${createRes.status}`,
        );
        check(
            'created annotation is attributed to the viewer',
            created.data?.isMine === true &&
                created.data?.author?.username === 'smoke-tester',
        );

        const invalid = await fetch(`${BASE}/api/annotations`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                articleSlug: 'hello-world',
                contentHash: 'x',
                selectedText: '',
                selector: { exact: '' },
                content: '',
            }),
        });
        check(
            'invalid payload is rejected',
            invalid.status === 400,
            `status ${invalid.status}`,
        );

        // ------------------------------------------------------------- thread/reply
        const replyRes = await fetch(
            `${BASE}/api/annotations/${annotationId}/comments`,
            {
                method: 'POST',
                headers,
                body: JSON.stringify({ content: '回复一下。' }),
            },
        );
        const reply = await readJson<AnnotationCommentDto>(replyRes);
        check(
            'reply is accepted',
            replyRes.status === 201,
            `status ${replyRes.status}`,
        );

        const threadRes = await fetch(
            `${BASE}/api/annotations/${annotationId}`,
        );
        const thread = await readJson<AnnotationThreadDto>(threadRes);
        check(
            'thread contains the opening comment and the reply',
            thread.data?.comments?.length === 2,
        );

        const listAfter = await readJson<{ annotations: AnnotationDto[] }>(
            await fetch(`${BASE}/api/annotations?slug=hello-world`),
        );
        check(
            'new annotation appears in the article list',
            listAfter.data?.annotations?.some(
                (item) => item.id === annotationId,
            ) === true,
        );

        // ---------------------------------------------------------------- reports
        const reportBody = JSON.stringify({
            targetType: 'annotation',
            targetId: annotationId,
            reason: 'spam',
            detail: 'smoke',
        });
        const report = await fetch(`${BASE}/api/reports`, {
            method: 'POST',
            headers,
            body: reportBody,
        });
        check(
            'report is accepted',
            report.status === 201,
            `status ${report.status}`,
        );
        const duplicate = await fetch(`${BASE}/api/reports`, {
            method: 'POST',
            headers,
            body: reportBody,
        });
        check(
            'duplicate report is a conflict',
            duplicate.status === 409,
            `status ${duplicate.status}`,
        );

        // ------------------------------------------------------------- permissions
        const forbidden = await fetch(`${BASE}/api/admin/stats`, {
            headers: { cookie },
        });
        check(
            'admin statistics are forbidden for a normal user',
            forbidden.status === 403,
            `status ${forbidden.status}`,
        );

        sql(`UPDATE users SET role = 'admin' WHERE id = '${userId}'`);
        const adminRes = await fetch(`${BASE}/api/admin/stats`, {
            headers: { cookie },
        });
        const admin = await readJson<{ annotations: { total: number } }>(
            adminRes,
        );
        check(
            'admin statistics are allowed for an admin',
            adminRes.status === 200,
            `status ${adminRes.status}`,
        );
        check(
            'admin statistics return real counts',
            typeof admin.data?.annotations?.total === 'number',
            JSON.stringify(admin.data?.annotations),
        );

        // -------------------------------------------------------------- moderation
        const hide = await fetch(`${BASE}/api/annotations/${annotationId}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ status: 'hidden' }),
        });
        check(
            'admin can hide an annotation',
            hide.status === 200,
            `status ${hide.status}`,
        );

        const publicAfterHide = await readJson<{
            annotations: AnnotationDto[];
        }>(await fetch(`${BASE}/api/annotations?slug=hello-world`));
        check(
            'hidden annotation disappears from the public list',
            publicAfterHide.data?.annotations?.some(
                (item) => item.id === annotationId,
            ) !== true,
        );

        const deleteComment = await fetch(
            `${BASE}/api/comments/${reply.data?.id}`,
            { method: 'DELETE', headers },
        );
        check(
            'author can delete their comment',
            deleteComment.status === 204,
            `status ${deleteComment.status}`,
        );

        const deleteAnnotation = await fetch(
            `${BASE}/api/annotations/${annotationId}`,
            { method: 'DELETE', headers },
        );
        check(
            'author can delete their annotation',
            deleteAnnotation.status === 204,
            `status ${deleteAnnotation.status}`,
        );

        const selfBan = await fetch(`${BASE}/api/admin/users/${userId}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ status: 'banned' }),
        });
        check(
            'an admin cannot ban themselves',
            selfBan.status === 403,
            `status ${selfBan.status}`,
        );
    } finally {
        sql(`DELETE FROM annotation_reports WHERE reporter_id = '${userId}'`);
        sql(`DELETE FROM annotations WHERE author_id = '${userId}'`);
        sql(`DELETE FROM activity_log WHERE actor_id = '${userId}'`);
        sql(`DELETE FROM sessions WHERE id = '${sessionId}'`);
        sql(`DELETE FROM users WHERE id = '${userId}'`);
    }
}

await main();

const failed = checks.filter((item) => !item.ok);
process.stdout.write(
    `\n${checks.length - failed.length}/${checks.length} checks passed\n`,
);
if (failed.length > 0) {
    process.stdout.write(
        `\nFailed:\n${failed.map((item) => `  - ${item.name} (${item.detail ?? ''})`).join('\n')}\n`,
    );
    process.exit(1);
}
