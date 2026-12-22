import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';

export const STORAGE_KEY = 'fengtools-app';
export const MAX_RECENT_TOOLS = 8;

export interface AppState {
  theme: ThemeMode;
  favorites: string[];
  recentTools: string[];
  commandOpen: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  addRecentTool: (id: string) => void;
  clearRecentTools: () => void;
  setCommandOpen: (open: boolean) => void;
  toggleCommandOpen: () => void;
}

const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

/** 浏览器 localStorage 包装：任何读写异常都静默降级。 */
export const browserStorage: StateStorage = {
  getItem: (name) => {
    try {
      return typeof window === 'undefined' ? null : window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(name, value);
    } catch {
      /* 隐私模式 / 配额不足：忽略 */
    }
  },
  removeItem: (name) => {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(name);
    } catch {
      /* 忽略 */
    }
  },
};

/**
 * 安全存储装饰器：
 * 1. getItem 先做 JSON 校验，坏 JSON 直接视为无数据；
 * 2. setItem / removeItem 全部 try/catch，杜绝存储异常冒泡到渲染层。
 */
export function withSafety(storage: StateStorage): StateStorage {
  return {
    getItem: (name) => {
      try {
        const value = storage.getItem(name);
        if (typeof value !== 'string') return null;
        JSON.parse(value);
        return value;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      try {
        storage.setItem(name, value);
      } catch {
        /* 忽略 */
      }
    },
    removeItem: (name) => {
      try {
        storage.removeItem(name);
      } catch {
        /* 忽略 */
      }
    },
  };
}

const stringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/** 可注入 storage 的工厂，便于在单测中验证持久化与坏数据容错。 */
export function createAppStore(rawStorage: StateStorage = browserStorage) {
  return create<AppState>()(
    persist(
      (set, get) => ({
        theme: 'system',
        favorites: [],
        recentTools: [],
        commandOpen: false,
        setTheme: (theme) => set({ theme: THEME_MODES.includes(theme) ? theme : 'system' }),
        toggleFavorite: (id) =>
          set((state) => ({
            favorites: state.favorites.includes(id)
              ? state.favorites.filter((favorite) => favorite !== id)
              : [...state.favorites, id],
          })),
        isFavorite: (id) => get().favorites.includes(id),
        addRecentTool: (id) =>
          set((state) => ({
            recentTools: [id, ...state.recentTools.filter((toolId) => toolId !== id)].slice(
              0,
              MAX_RECENT_TOOLS,
            ),
          })),
        clearRecentTools: () => set({ recentTools: [] }),
        setCommandOpen: (commandOpen) => set({ commandOpen }),
        toggleCommandOpen: () => set((state) => ({ commandOpen: !state.commandOpen })),
      }),
      {
        name: STORAGE_KEY,
        storage: createJSONStorage(() => withSafety(rawStorage)),
        partialize: (state) => ({
          theme: state.theme,
          favorites: state.favorites,
          recentTools: state.recentTools,
          commandOpen: state.commandOpen,
        }),
        // 脏数据兜底：即使外层 JSON 合法，字段形态错误也回落默认值。
        merge: (persisted, current) => {
          const saved = (persisted ?? {}) as Partial<AppState>;
          const theme = THEME_MODES.includes(saved.theme as ThemeMode)
            ? (saved.theme as ThemeMode)
            : current.theme;
          return {
            ...current,
            theme,
            favorites: stringArray(saved.favorites),
            recentTools: stringArray(saved.recentTools).slice(0, MAX_RECENT_TOOLS),
            commandOpen: typeof saved.commandOpen === 'boolean' ? saved.commandOpen : current.commandOpen,
          };
        },
      },
    ),
  );
}

/** 应用级单例 store。 */
export const useAppStore = createAppStore();
