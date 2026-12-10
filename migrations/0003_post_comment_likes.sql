-- 0003_post_comment_likes: one "like" per user per comment.
--
-- Likes are cheap and reversible: the row exists while the like is on, and
-- unlike deletes it. Counts are derived, never stored on the comment row, so a
-- double submit can never inflate a counter.

CREATE TABLE IF NOT EXISTS post_comment_likes (
  comment_id TEXT NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_comment_likes_user
  ON post_comment_likes (user_id, created_at);
