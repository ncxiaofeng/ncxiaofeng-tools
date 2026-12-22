import type { ToolCategory } from './types';

export interface CategoryMeta {
  id: ToolCategory;
  name: string;
  description: string;
  /** Lucide 图标名 */
  icon: string;
}

/** 首页筛选胶囊与工具归类共用；顺序即展示顺序。 */
export const CATEGORIES: readonly CategoryMeta[] = [
  { id: 'image', name: '图片处理', description: '外框、水印、压缩与格式转换', icon: 'Image' },
  { id: 'text', name: '文本工具', description: '格式化、校对与字符串处理', icon: 'Type' },
  { id: 'media', name: '音视频', description: '剪辑、转码与媒体信息处理', icon: 'Clapperboard' },
  { id: 'calc', name: '计算换算', description: '房贷、单位与生活计算', icon: 'Calculator' },
  { id: 'daily', name: '日常工具', description: '文档、二维码与高频小工具', icon: 'BriefcaseBusiness' },
  { id: 'query', name: '查询检索', description: '编码、标识与信息查询', icon: 'ScanSearch' },
  { id: 'learn', name: '学习辅助', description: '记忆卡片与语言学习', icon: 'GraduationCap' },
  { id: 'hardware', name: '硬件工具', description: '串口、设备与底层调试', icon: 'Cpu' },
] as const;

export const CATEGORY_IDS: readonly ToolCategory[] = CATEGORIES.map((c) => c.id);

export const CATEGORY_MAP: Readonly<Record<ToolCategory, CategoryMeta>> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<ToolCategory, CategoryMeta>;
