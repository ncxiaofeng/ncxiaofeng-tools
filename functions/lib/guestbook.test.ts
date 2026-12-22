import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GUESTBOOK_SALT,
  hashIp,
  normalizeGuestbookCategory,
  parseGuestbookFilter,
  parsePagination,
} from './guestbook';

describe('留言板分类归一化', () => {
  it('识别英文代码与中文别名', () => {
    expect(normalizeGuestbookCategory('wish')).toBe('wish');
    expect(normalizeGuestbookCategory('BUG')).toBe('bug');
    expect(normalizeGuestbookCategory('随便聊聊')).toBe('chat');
    expect(normalizeGuestbookCategory('许愿新工具')).toBe('wish');
    expect(normalizeGuestbookCategory('Bug 反馈')).toBe('bug');
    expect(normalizeGuestbookCategory('恶意分类')).toBe('chat');
    expect(normalizeGuestbookCategory(null, 'wish')).toBe('wish');
    expect(parseGuestbookFilter('all')).toBeNull();
    expect(parseGuestbookFilter('wish')).toBe('wish');
    expect(parseGuestbookFilter('')).toBeNull();
    expect(parseGuestbookFilter('nope')).toBeNull();
  });
});

describe('留言分页夹紧', () => {
  it('page >= 1，pageSize <= 50，offset 正确', () => {
    expect(parsePagination(null, null)).toEqual({ page: 1, pageSize: 10, offset: 0 });
    expect(parsePagination('3', '20')).toEqual({ page: 3, pageSize: 20, offset: 40 });
    expect(parsePagination('0', '999')).toEqual({ page: 1, pageSize: 50, offset: 0 });
    expect(parsePagination('-5', '0')).toEqual({ page: 1, pageSize: 1, offset: 0 });
    expect(parsePagination('abc', 'xyz')).toEqual({ page: 1, pageSize: 10, offset: 0 });
    expect(parsePagination('1.9', '7.8')).toEqual({ page: 1, pageSize: 7, offset: 0 });
  });
});

describe('IP 哈希', () => {
  it('SHA-256(ip + salt) 输出 64 位十六进制且不可逆', async () => {
    const salt = 'unit-test-salt';
    const expected = createHash('sha256').update('203.0.113.9' + salt).digest('hex');
    const actual = await hashIp('203.0.113.9', salt);
    expect(actual).toBe(expected);
    expect(actual).toMatch(/^[0-9a-f]{64}$/);
    expect(actual).not.toContain('203.0.113.9');
    expect(await hashIp('203.0.113.9', 'another-salt')).not.toBe(actual);
    expect(DEFAULT_GUESTBOOK_SALT).toBeTruthy();
  });
});
