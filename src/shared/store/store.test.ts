import { describe, expect, it } from 'vitest';
import type { StateStorage } from 'zustand/middleware';
import { STORAGE_KEY, createAppStore, withSafety, MAX_RECENT_TOOLS } from './index';

function memoryStorage() {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    removeItem: (key: string) => {
      delete data[key];
    },
  };
}

describe('Zustand store', () => {
  it('收藏切换与查询', () => {
    const store = createAppStore(memoryStorage());
    store.getState().toggleFavorite('exif-frame');
    expect(store.getState().favorites).toEqual(['exif-frame']);
    expect(store.getState().isFavorite('exif-frame')).toBe(true);
    store.getState().toggleFavorite('exif-frame');
    expect(store.getState().favorites).toEqual([]);
    expect(store.getState().isFavorite('exif-frame')).toBe(false);
  });

  it('最近使用去重、置顶与上限', () => {
    const store = createAppStore(memoryStorage());
    for (let i = 0; i < MAX_RECENT_TOOLS + 3; i += 1) {
      store.getState().addRecentTool(`tool-${i}`);
    }
    expect(store.getState().recentTools).toHaveLength(MAX_RECENT_TOOLS);
    expect(store.getState().recentTools[0]).toBe(`tool-${MAX_RECENT_TOOLS + 2}`);

    store.getState().addRecentTool('tool-0');
    expect(store.getState().recentTools.filter((id) => id === 'tool-0')).toHaveLength(1);
    expect(store.getState().recentTools[0]).toBe('tool-0');

    store.getState().clearRecentTools();
    expect(store.getState().recentTools).toEqual([]);
  });

  it('主题、收藏与最近使用持久化到 localStorage', () => {
    const memory = memoryStorage();
    const store = createAppStore(memory);
    store.getState().setTheme('dark');
    store.getState().toggleFavorite('exif-frame');
    store.getState().addRecentTool('pdf-toolbox');

    const raw = memory.data[STORAGE_KEY];
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.theme).toBe('dark');
    expect(parsed.state.favorites).toEqual(['exif-frame']);
    expect(parsed.state.recentTools).toEqual(['pdf-toolbox']);
  });

  it('坏 JSON 安全降级到默认状态', () => {
    const memory = memoryStorage();
    memory.data[STORAGE_KEY] = '{ this is not json';
    const store = createAppStore(memory);
    expect(store.getState().theme).toBe('system');
    expect(store.getState().favorites).toEqual([]);
    expect(store.getState().recentTools).toEqual([]);
    expect(store.getState().commandOpen).toBe(false);
  });

  it('合法 JSON 但字段形态错误时回落默认值', () => {
    const memory = memoryStorage();
    memory.data[STORAGE_KEY] = JSON.stringify({
      state: {
        theme: 'neon',
        favorites: 'not-an-array',
        recentTools: [1, 2, 3],
        commandOpen: 'yes',
      },
      version: 0,
    });
    const store = createAppStore(memory);
    expect(store.getState().theme).toBe('system');
    expect(store.getState().favorites).toEqual([]);
    expect(store.getState().recentTools).toEqual([]);
    expect(store.getState().commandOpen).toBe(false);
  });

  it('localStorage 读写抛异常时不冒泡', () => {
    const throwing: StateStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const safe = withSafety(throwing);
    expect(safe.getItem('any')).toBeNull();
    expect(() => safe.setItem('any', '{}')).not.toThrow();
    expect(() => safe.removeItem('any')).not.toThrow();
  });
});
