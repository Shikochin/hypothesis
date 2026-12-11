/**
 * `users` repository.
 *
 * Every function takes the `D1Database` explicitly (no ambient imports), so the
 * test suite can run the same SQL against a `node:sqlite` adapter.
 */

import type { UserRole, UserStatus } from '@/features/annotations/types';

import type { D1Database } from '@/server/database/d1';
import type { AdminUserRow, UserRow } from '@/server/database/mappers';
import { likePattern, toCount } from '@/server/database/sql';

/** Normalised GitHub profile produced by `src/server/auth/github.ts`. */
export type GithubUserProfile = {
    providerUserId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
};

export type ListUsersOptions = {
    /** Case-insensitive match on username or display name. */
    query?: string;
    page: number;
    pageSize: number;
};

export type UserUpdate = {
    role?: UserRole;
    status?: UserStatus;
    /** Only meaningful together with `status: "banned"`. */
    bannedReason?: string | null;
};

const USER_FIELDS = [
    'id',
    'provider',
    'provider_user_id',
    'username',
    'display_name',
    'avatar_url',
    'role',
    'status',
    'banned_reason',
    'created_at',
    'updated_at',
] as const;

/** Qualified column list for joins (`users u`). */
const USER_COLUMNS = USER_FIELDS.map((field) => `u.${field}`).join(', ');

/** Unqualified list for `RETURNING` clauses on a single-table statement. */
const USER_RETURNING = USER_FIELDS.join(', ');

export async function findUserById(
    db: D1Database,
    id: string,
): Promise<UserRow | null> {
    return db
        .prepare(`SELECT ${USER_COLUMNS} FROM users u WHERE u.id = ? LIMIT 1`)
        .bind(id)
        .first<UserRow>();
}

export async function findUserByProviderUserId(
    db: D1Database,
    provider: string,
    providerUserId: string,
): Promise<UserRow | null> {
    return db
        .prepare(
            `SELECT ${USER_COLUMNS} FROM users u
       WHERE u.provider = ? AND u.provider_user_id = ? LIMIT 1`,
        )
        .bind(provider, providerUserId)
        .first<UserRow>();
}

export async function findUserByUsername(
    db: D1Database,
    username: string,
): Promise<UserRow | null> {
    return db
        .prepare(
            `SELECT ${USER_COLUMNS} FROM users u
       WHERE lower(u.username) = lower(?) LIMIT 1`,
        )
        .bind(username)
        .first<UserRow>();
}

/**
 * Insert the user on first login, refresh the GitHub profile on every later
 * login, and promote to `admin` when the login is in `ADMIN_GITHUB_LOGINS`.
 * Roles are never demoted here: removing a login from the env var leaves the
 * stored role alone (demotion is an explicit admin action).
 */
export async function upsertGithubUser(
    db: D1Database,
    id: string,
    profile: GithubUserProfile,
    options: { promoteToAdmin: boolean; now: string },
): Promise<UserRow> {
    const row = await db
        .prepare(
            `INSERT INTO users (
         id, provider, provider_user_id, username, display_name, avatar_url,
         role, status, banned_reason, created_at, updated_at
       ) VALUES (?, 'github', ?, ?, ?, ?, ?, 'active', NULL, ?, ?)
       ON CONFLICT (provider, provider_user_id) DO UPDATE SET
         username = excluded.username,
         display_name = excluded.display_name,
         avatar_url = excluded.avatar_url,
         updated_at = excluded.updated_at,
         role = CASE WHEN ? = 1 THEN 'admin' ELSE users.role END
       RETURNING ${USER_RETURNING}`,
        )
        .bind(
            id,
            profile.providerUserId,
            profile.username,
            profile.displayName,
            profile.avatarUrl,
            options.promoteToAdmin ? 'admin' : 'user',
            options.now,
            options.now,
            options.promoteToAdmin ? 1 : 0,
        )
        .first<UserRow>();

    if (row === null) {
        throw new Error('Failed to upsert GitHub user');
    }
    return row;
}

/**
 * Local-only development identity.
 *
 * Replaces the seeded `hypothesis-admin` account: when no account with
 * `username` exists, create an admin for loopback development. An existing
 * account is returned only when it is already an active admin, so this can
 * never promote or revive a stored account.
 */
export async function ensureDevelopmentAdmin(
    db: D1Database,
    options: { username: string; displayName: string; now: string },
): Promise<UserRow | null> {
    const existing = await findUserByUsername(db, options.username);
    if (existing) {
        return existing.role === 'admin' && existing.status === 'active'
            ? existing
            : null;
    }

    const row = await db
        .prepare(
            `INSERT INTO users (
         id, provider, provider_user_id, username, display_name, avatar_url,
         role, status, banned_reason, created_at, updated_at
       ) VALUES ('dev-admin', 'development', 'dev-admin', ?, ?, NULL, 'admin', 'active', NULL, ?, ?)
       ON CONFLICT DO UPDATE SET updated_at = excluded.updated_at
       RETURNING ${USER_RETURNING}`,
        )
        .bind(options.username, options.displayName, options.now, options.now)
        .first<UserRow>();

    // A conflicting row may belong to a stored account; never hand back an
    // account that is not an active admin.
    if (row === null || row.role !== 'admin' || row.status !== 'active')
        return null;
    return row;
}

/** Update role and/or status; `undefined` fields stay untouched. */
export async function updateUser(
    db: D1Database,
    id: string,
    patch: UserUpdate,
    now: string,
): Promise<UserRow | null> {
    return db
        .prepare(
            `UPDATE users SET
         role = CASE WHEN ? = 1 THEN ? ELSE role END,
         status = CASE WHEN ? = 1 THEN ? ELSE status END,
         banned_reason = CASE WHEN ? = 1 THEN ? ELSE banned_reason END,
         updated_at = ?
       WHERE id = ?
       RETURNING ${USER_RETURNING}`,
        )
        .bind(
            patch.role === undefined ? 0 : 1,
            patch.role ?? 'user',
            patch.status === undefined ? 0 : 1,
            patch.status ?? 'active',
            patch.bannedReason === undefined ? 0 : 1,
            patch.bannedReason ?? null,
            now,
            id,
        )
        .first<UserRow>();
}

/** Paginated admin user list with per-user content counts. */
export async function listUsers(
    db: D1Database,
    options: ListUsersOptions,
): Promise<{ rows: AdminUserRow[]; total: number }> {
    const pattern = options.query ? likePattern(options.query) : null;
    const where =
        pattern === null
            ? ''
            : "WHERE (u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\')";

    const totalRow = await db
        .prepare(`SELECT COUNT(*) AS total FROM users u ${where}`)
        .bind(...(pattern === null ? [] : [pattern, pattern]))
        .first<{ total: number | string | null }>();

    const limit = options.pageSize;
    const offset = (options.page - 1) * options.pageSize;

    const { results } = await db
        .prepare(
            `SELECT ${USER_COLUMNS},
         (SELECT COUNT(*) FROM annotations a WHERE a.author_id = u.id AND a.status <> 'deleted') AS annotation_count,
         (SELECT COUNT(*) FROM annotation_comments c WHERE c.author_id = u.id AND c.status <> 'deleted') AS comment_count
       FROM users u
       ${where}
       ORDER BY u.created_at ASC, u.id ASC
       LIMIT ? OFFSET ?`,
        )
        .bind(...(pattern === null ? [] : [pattern, pattern]), limit, offset)
        .all<AdminUserRow>();

    return { rows: results, total: toCount(totalRow?.total ?? 0) };
}

/** One user with content counts, for the admin user detail response. */
export async function findAdminUserById(
    db: D1Database,
    id: string,
): Promise<AdminUserRow | null> {
    return db
        .prepare(
            `SELECT ${USER_COLUMNS},
         (SELECT COUNT(*) FROM annotations a WHERE a.author_id = u.id AND a.status <> 'deleted') AS annotation_count,
         (SELECT COUNT(*) FROM annotation_comments c WHERE c.author_id = u.id AND c.status <> 'deleted') AS comment_count
       FROM users u
       WHERE u.id = ?
       LIMIT 1`,
        )
        .bind(id)
        .first<AdminUserRow>();
}

export async function countUsers(db: D1Database): Promise<{
    total: number;
    admins: number;
    banned: number;
}> {
    const row = await db
        .prepare(
            `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins,
         SUM(CASE WHEN status = 'banned' THEN 1 ELSE 0 END) AS banned
       FROM users`,
        )
        .first<{
            total: number | string | null;
            admins: number | string | null;
            banned: number | string | null;
        }>();

    return {
        total: toCount(row?.total ?? 0),
        admins: toCount(row?.admins ?? 0),
        banned: toCount(row?.banned ?? 0),
    };
}
