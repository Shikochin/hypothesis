-- 0004_annotation_comment_likes: one "like" per user per annotation comment.
--
-- Same shape as the article-comment likes: counts are derived on read, unlike
-- deletes the row, and the composite primary key makes a double submit harmless.

CREATE TABLE IF NOT EXISTS annotation_comment_likes (
  comment_id TEXT NOT NULL REFERENCES annotation_comments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_annotation_comment_likes_user
  ON annotation_comment_likes (user_id, created_at);
