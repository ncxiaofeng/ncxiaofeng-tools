import type { ComponentType } from 'react';

/** 8 大工具分类（与 docs/ARCHITECTURE.md §4.1 契约一致） */
export type ToolCategory =
  | 'image'
  | 'text'
  | 'media'
  | 'calc'
  | 'daily'
  | 'query'
  | 'learn'
  | 'hardware';

/** 工具运行模式 */
export type ToolRuntime = 'local' | 'wasm' | 'edge';

/** 工具上线状态，缺省视为 'ready' */
export type ToolStatus = 'ready' | 'coming-soon';

/** 工具注册元数据：全站唯一真相源 */
export interface ToolMeta {
  /** 路由 slug，对应 /tool/:id */
  id: string;
  /** 中文工具名 */
  name: string;
  /** 窄屏/卡片精简名（可选） */
  shortName?: string;
  /** 一句话功能描述（卡片副标题 & 页面 meta） */
  description: string;
  category: ToolCategory;
  /** 中文、英文、缩写、拼音首字母 */
  keywords: string[];
  runtime: ToolRuntime;
  /** 首页精选区展示 */
  featured?: boolean;
  /** 默认 'ready' */
  status?: ToolStatus;
  /** Lucide 图标名 */
  icon: string;
  /** 工具级代码分割入口 */
  loader: () => Promise<{ default: ComponentType }>;
}
