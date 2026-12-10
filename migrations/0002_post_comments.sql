-- 0002_post_comments: article comments, owned by this site.
--
-- Replaces the Giscus iframe: identity is the site's own session, storage is
-- D1, and moderation rides on the same user/role model as annotations.
--
-- Conventions match 0001_init:
--   * ISO-8601 UTC timestamps
--   * ids are UUIDv4 strings generated with Web Crypto
--   * soft deletes are modelled by `status`

CREATE TABLE IF NOT EXISTS post_comments (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  -- top-level comments have no parent; replies add one level (depth 2)
  parent_id TEXT REFERENCES post_comments(id) ON DELETE CASCADE,
  depth INTEGER NOT NULL DEFAULT 1,
  author_id TEXT NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden', 'deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_post_comments_slug_created
  ON post_comments (article_slug, status, created_at);
CREATE INDEX IF NOT EXISTS idx_post_comments_parent
  ON post_comments (parent_id, created_at);
CREATE INDEX IF NOT EXISTS idx_post_comments_author
  ON post_comments (author_id, created_at);
