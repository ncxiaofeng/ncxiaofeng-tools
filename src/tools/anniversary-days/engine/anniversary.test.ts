import { describe, expect, it } from 'vitest';
import {
  addAnniversary,
  createEmptyAnniversaryState,
  deleteAnniversary,
  describeAnniversary,
  nextAnnualOccurrence,
  resolveAnniversary,
  sanitizeAnniversaryState,
  sortAnniversaries,
  toggleAnniversaryPinned,
  updateAnniversary,
  type AnniversaryItem,
} from './anniversary';

describe('anniversary-days 纯逻辑', () => {
  it('正数纪念日按真实日历天数计算（含闰年）', () => {
    const status = resolveAnniversary(
      { date: '2024-01-01', kind: 'count-up', recurring: false },
      '2025-01-01',
    );
    expect(status).toMatchObject({ days: 366, direction: 'since', nextDate: null });
    expect(describeAnniversary(status)).toBe('已过 366 天');
  });

  it('倒数日计算剩余天数并处理非循环过期', () => {
    expect(
      resolveAnniversary({ date: '2025-01-20', kind: 'count-down', recurring: false }, '2025-01-15'),
    ).toMatchObject({ days: 5, direction: 'until', nextDate: '2025-01-20' });
    expect(
      resolveAnniversary({ date: '2025-01-10', kind: 'count-down', recurring: false }, '2025-01-15'),
    ).toMatchObject({ days: 5, direction: 'past', nextDate: '2025-01-10' });
    expect(
      resolveAnniversary({ date: '2025-01-15', kind: 'count-down', recurring: false }, '2025-01-15'),
    ).toMatchObject({ days: 0, direction: 'today' });
  });

  it('每年循环自动推算下一次触发日，当天即今天', () => {
    expect(nextAnnualOccurrence('2020-12-25', '2025-12-25')).toBe('2025-12-25');
    expect(nextAnnualOccurrence('2020-12-25', '2025-12-26')).toBe('2026-12-25');
    expect(nextAnnualOccurrence('2020-01-01', '2025-12-31')).toBe('2026-01-01');
  });

  it('2 月 29 日在平年落到 2 月 28 日，闰年恢复 2 月 29 日', () => {
    expect(nextAnnualOccurrence('2024-02-29', '2025-01-15')).toBe('2025-02-28');
    expect(nextAnnualOccurrence('2024-02-29', '2025-02-28')).toBe('2025-02-28');
    expect(nextAnnualOccurrence('2024-02-29', '2025-03-01')).toBe('2026-02-28');
    expect(nextAnnualOccurrence('2024-02-29', '2027-03-15')).toBe('2028-02-29');
  });

  it('循环倒数日遇到闰日边界按平年 2 月 28 日给出正确剩余天数', () => {
    const first = resolveAnniversary(
      { date: '2000-02-29', kind: 'count-down', recurring: true },
      '2025-01-15',
    );
    expect(first.nextDate).toBe('2025-02-28');
    expect(first.days).toBe(44);
    const today = resolveAnniversary(
      { date: '2000-02-29', kind: 'count-down', recurring: true },
      '2025-02-28',
    );
    expect(today.direction).toBe('today');
    expect(today.days).toBe(0);
    const after = resolveAnniversary(
      { date: '2000-02-29', kind: 'count-down', recurring: true },
      '2025-03-01',
    );
    expect(after.nextDate).toBe('2026-02-28');
    expect(after.days).toBe(364);
  });

  it('循环纪念日同时给出已过天数与下一次周年', () => {
    const status = resolveAnniversary(
      { date: '2020-05-20', kind: 'count-up', recurring: true },
      '2025-05-21',
    );
    expect(status.direction).toBe('since');
    expect(status.nextDate).toBe('2026-05-20');
    expect(status.untilNext).toBe(364);
  });

  it('置顶优先，其余按临近程度排序', () => {
    const items: AnniversaryItem[] = [
      { id: 'a', title: '普通', date: '2025-02-01', kind: 'count-down', recurring: false, pinned: false, category: '纪念' },
      { id: 'b', title: '置顶', date: '2025-05-01', kind: 'count-down', recurring: false, pinned: true, category: '纪念' },
      { id: 'c', title: '更近', date: '2025-01-20', kind: 'count-down', recurring: false, pinned: false, category: '纪念' },
    ];
    const sorted = sortAnniversaries(items, '2025-01-15');
    expect(sorted.map((item) => item.id)).toEqual(['b', 'c', 'a']);
  });

  it('新增 / 更新 / 置顶 / 删除记录保持不可变数据流', () => {
    let state = createEmptyAnniversaryState();
    state = addAnniversary(
      state,
      { title: '在一起', date: '2024-02-29', kind: 'count-up', recurring: true, pinned: false, category: '纪念' },
      'item-1',
    );
    expect(state.items).toHaveLength(1);
    state = updateAnniversary(state, 'item-1', { title: '我们在一起', category: '重要' });
    expect(state.items[0]).toMatchObject({ title: '我们在一起', category: '重要' });
    state = toggleAnniversaryPinned(state, 'item-1');
    expect(state.items[0]!.pinned).toBe(true);
    state = deleteAnniversary(state, 'item-1');
    expect(state.items).toEqual([]);
  });

  it('坏数据收敛为合法列表', () => {
    const sanitized = sanitizeAnniversaryState({
      items: [
        { id: 'x', title: '生日', date: '2025-02-30', kind: 'count-down' },
        { id: 'y', title: '  周年  ', date: '2025-05-20', kind: 'unknown', recurring: 'yes', pinned: 1 },
        'bad',
      ],
    });
    expect(sanitized.items).toHaveLength(1);
    expect(sanitized.items[0]).toMatchObject({
      id: 'y',
      title: '周年',
      date: '2025-05-20',
      kind: 'count-up',
      recurring: false,
      pinned: false,
    });
    expect(sanitizeAnniversaryState(null)).toEqual(createEmptyAnniversaryState());
  });
});
