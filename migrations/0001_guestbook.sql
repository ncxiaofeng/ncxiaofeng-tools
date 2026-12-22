-- WP-11：留言板首版结构。
-- ip_hash 仅保存 SHA-256(ip + salt)，绝不保存明文 IP。
CREATE TABLE IF NOT EXISTS guestbook_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT NOT NULL,
  category TEXT NOT NULL,
  content TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_guestbook_created_at
  ON guestbook_messages (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_guestbook_ip_created
  ON guestbook_messages (ip_hash, created_at DESC);
