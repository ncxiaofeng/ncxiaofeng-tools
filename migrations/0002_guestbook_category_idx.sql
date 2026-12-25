-- 优化留言板按分类筛选 + 时间倒序分页查询
CREATE INDEX IF NOT EXISTS idx_guestbook_cat_created
  ON guestbook_messages (category, created_at DESC);
