import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';
import { ANNIVERSARY_STORAGE_KEY } from '../tools/anniversary-days/engine/anniversary';
import { FLIP_CLOCK_STORAGE_KEY } from '../tools/flip-clock/engine/clock';
import { HABIT_STORAGE_KEY } from '../tools/habit-tracker/engine/habit';
import { LED_MARQUEE_STORAGE_KEY } from '../tools/led-marquee/engine/marquee';
import { LIFE_GRID_STORAGE_KEY } from '../tools/life-grid/engine/life';
import { METRONOME_STORAGE_KEY } from '../tools/metronome/engine/metronome';
import { PARKING_CARD_STORAGE_KEY } from '../tools/parking-card/engine/parking';
import { SCOREBOARD_LIGHT_STORAGE_KEY } from '../tools/scoreboard-light/engine/light';
import { SLEEP_CYCLE_STORAGE_KEY } from '../tools/sleep-cycle/engine/sleep';

/** WP-7：9 项日常效率与轻量实用工具，id 与 ToolLayout 标题一一对应。 */
const WP7_TOOLS = [
  { id: 'habit-tracker', title: '习惯打卡与年度热力图', category: 'daily', featured: true },
  { id: 'anniversary-days', title: '纪念日与倒数日', category: 'daily', featured: false },
  { id: 'life-grid', title: '人生小格', category: 'daily', featured: false },
  { id: 'flip-clock', title: '全屏翻页时钟', category: 'daily', featured: true },
  { id: 'led-marquee', title: '手持弹幕 / 应援灯牌', category: 'daily', featured: false },
  { id: 'metronome', title: '专业节拍器', category: 'daily', featured: false },
  { id: 'sleep-cycle', title: '睡眠周期与呼吸训练', category: 'daily', featured: false },
  { id: 'parking-card', title: '临时挪车立牌生成', category: 'daily', featured: false },
  { id: 'scoreboard-light', title: '比赛记分牌与屏幕补光灯', category: 'daily', featured: false },
] as const;

const STORAGE_KEYS = [
  HABIT_STORAGE_KEY,
  ANNIVERSARY_STORAGE_KEY,
  LIFE_GRID_STORAGE_KEY,
  FLIP_CLOCK_STORAGE_KEY,
  LED_MARQUEE_STORAGE_KEY,
  METRONOME_STORAGE_KEY,
  SLEEP_CYCLE_STORAGE_KEY,
  PARKING_CARD_STORAGE_KEY,
  SCOREBOARD_LIGHT_STORAGE_KEY,
] as const;

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-7 工具注册与路由冒烟', () => {
  it('9 项工具均注册为 ready / local，分类与精选标记正确且无重复 ID', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const spec of WP7_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(isReady(tool!)).toBe(true);
      expect(tool?.status).toBe('ready');
      expect(tool?.runtime).toBe('local');
      expect(tool?.category).toBe(spec.category);
      expect(Boolean(tool?.featured)).toBe(spec.featured);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.description.length).toBeGreaterThan(0);
      expect(tool?.icon.length).toBeGreaterThan(0);
      expect(typeof tool?.loader).toBe('function');
    }
  });

  it('9 项工具全部具备独立懒加载入口', () => {
    const loaders = WP7_TOOLS.map((spec) => getToolById(spec.id)?.loader);
    expect(new Set(loaders).size).toBe(WP7_TOOLS.length);
    expect(getToolById('not-a-wp7-tool')).toBeUndefined();
  });

  it('有状态工具统一使用 fengtools: 前缀持久化键且互不重复', () => {
    for (const key of STORAGE_KEYS) {
      expect(key.startsWith('fengtools:')).toBe(true);
    }
    expect(new Set(STORAGE_KEYS).size).toBe(STORAGE_KEYS.length);
  });

  it.each(WP7_TOOLS)('/tool/$id 懒加载并渲染：$title', async (spec) => {
    render(
      <MemoryRouter initialEntries={[`/tool/${spec.id}`]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: spec.title })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe(spec.id);
  });
});
