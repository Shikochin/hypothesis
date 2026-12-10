-- 0001_init: community features schema (users, sessions, annotations, comments,
-- reports, activity log, rate limiting).
--
-- Conventions:
--   * timestamps are ISO-8601 UTC strings (`2026-01-01T00:00:00.000Z`)
--   * ids are UUIDv4 strings generated with Web Crypto
--   * soft deletes are modelled by `status`, rows are never hard deleted
--   * CHECK constraints mirror the enums in src/features/annotations/types.ts

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'github',
  provider_user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'banned')),
  banned_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_hash TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS annotations (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  article_revision TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  -- JSON encoded AnnotationSelector
  selector TEXT NOT NULL,
  selected_text TEXT NOT NULL,
  start_offset INTEGER,
  end_offset INTEGER,
  author_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden', 'deleted', 'orphaned')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS annotation_comments (
  id TEXT PRIMARY KEY,
  annotation_id TEXT NOT NULL REFERENCES annotations(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES annotation_comments(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,
  -- opening comment of the annotation = 1
  depth INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden', 'deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS annotation_reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('annotation', 'comment')),
  target_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  detail TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT REFERENCES users(id),
  -- a user may report a target at most once
  UNIQUE (target_type, target_id, reporter_id)
);

CREATE TABLE IF NOT EXISTS activity_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  -- JSON metadata, never contains secrets or message bodies
  meta TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  -- unix seconds, floored to the start of the current window
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

-- Annotation reads are always scoped to one article and ordered by creation.
CREATE INDEX IF NOT EXISTS idx_annotations_slug_status_created
  ON annotations (article_slug, status, created_at);
CREATE INDEX IF NOT EXISTS idx_annotations_author
  ON annotations (author_id, created_at);

-- Thread reads.
CREATE INDEX IF NOT EXISTS idx_annotation_comments_annotation_created
  ON annotation_comments (annotation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_annotation_comments_author
  ON annotation_comments (author_id);

-- Session lookup by user and expiry sweeping.
CREATE INDEX IF NOT EXISTS idx_sessions_user
  ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires
  ON sessions (expires_at);

-- Moderation queue and duplicate/target lookups.
CREATE INDEX IF NOT EXISTS idx_annotation_reports_status_created
  ON annotation_reports (status, created_at);
CREATE INDEX IF NOT EXISTS idx_annotation_reports_target
  ON annotation_reports (target_type, target_id);

-- Activity feed.
CREATE INDEX IF NOT EXISTS idx_activity_log_created
  ON activity_log (created_at);
CREATE INDEX IF NOT EXISTS idx_activity_log_actor
  ON activity_log (actor_id);

-- Admin user search and role/status filters.
CREATE INDEX IF NOT EXISTS idx_users_username
  ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_role_status
  ON users (role, status);
