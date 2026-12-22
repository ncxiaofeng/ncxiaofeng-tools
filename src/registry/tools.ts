import type { ToolCategory, ToolMeta } from './types';

/**
 * 全站工具注册的唯一真相源。
 * 新增工具必须在此登记；`id` 唯一且直接映射 /tool/:id 路由。
 * exif-frame 为 WP-2 已就绪旗舰，其余为路线图卡片。
 */
export const TOOLS: readonly ToolMeta[] = [
  {
    id: 'exif-frame',
    name: 'EXIF 摄影外框水印',
    shortName: '摄影外框',
    description: '无损保留原图画质，自动生成极简画廊相框与拍摄参数水印',
    category: 'image',
    keywords: [
      'exif', 'frame', 'photo', '摄影', '外框', '水印', '相框', '画廊',
      'sy', 'wai', 'kuang', 'sxw', '无水印', '原图', '照片',
    ],
    runtime: 'wasm',
    featured: true,
    status: 'ready',
    icon: 'Camera',
    loader: () => import('../tools/exif-frame/index'),
  },
  {
    id: 'image-compress',
    name: '图片压缩',
    shortName: '压缩图片',
    description: '按需平衡画质与体积，批量压缩 JPEG / PNG / WebP',
    category: 'image',
    keywords: ['compress', 'image', 'jpg', 'png', 'webp', '压缩', '图片', '体积', 'ys', 'tp', '图片压缩'],
    runtime: 'wasm',
    status: 'coming-soon',
    icon: 'ImageDown',
    loader: () => import('../shared/components/ComingSoon'),
  },
  {
    id: 'json-tool',
    name: 'JSON 格式化工具',
    shortName: 'JSON 工具',
    description: '格式化、校验、压缩与转换 JSON 数据',
    category: 'text',
    keywords: ['json', 'format', 'validator', '格式化', '校验', '数据', 'json工具', 'gsh'],
    runtime: 'local',
    status: 'coming-soon',
    icon: 'Braces',
    loader: () => import('../shared/components/ComingSoon'),
  },
  {
    id: 'media-convert',
    name: '音视频格式转换',
    shortName: '媒体转换',
    description: '本地完成常见音视频格式转换与信息提取',
    category: 'media',
    keywords: ['video', 'audio', 'convert', 'ffmpeg', '音视频', '转换', '格式', 'ysp', 'zh'],
    runtime: 'wasm',
    status: 'coming-soon',
    icon: 'Clapperboard',
    loader: () => import('../shared/components/ComingSoon'),
  },
  {
    id: 'mortgage-calc',
    name: '房贷计算器',
    shortName: '房贷计算',
    description: '等额本息 / 等额本金还款明细与总利息测算',
    category: 'calc',
    keywords: ['mortgage', 'loan', 'calc', '房贷', '贷款', '利息', '计算', 'fd', 'jsq'],
    runtime: 'local',
    status: 'coming-soon',
    icon: 'Calculator',
    loader: () => import('../shared/components/ComingSoon'),
  },
  {
    id: 'pdf-toolbox',
    name: 'PDF 工具箱',
    shortName: 'PDF 工具',
    description: '合并、拆分、压缩与页面提取，全程本地处理',
    category: 'daily',
    keywords: ['pdf', 'merge', 'split', '文档', '合并', '拆分', '压缩', 'pdf工具'],
    runtime: 'local',
    status: 'coming-soon',
    icon: 'FileText',
    loader: () => import('../shared/components/ComingSoon'),
  },
  {
    id: 'qr-tool',
    name: '二维码工具',
    shortName: '二维码',
    description: '生成与识别二维码，支持自定义样式',
    category: 'query',
    keywords: ['qr', 'qrcode', 'code', '二维码', '识别', '生成', 'ewm', 'sc'],
    runtime: 'local',
    status: 'coming-soon',
    icon: 'QrCode',
    loader: () => import('../shared/components/ComingSoon'),
  },
  {
    id: 'vocab-cards',
    name: '单词记忆卡片',
    shortName: '记忆卡片',
    description: '轻量间隔重复的单词卡片与自测工具',
    category: 'learn',
    keywords: ['flashcard', 'vocab', '单词', '记忆', '卡片', '学习', 'dc', 'kp'],
    runtime: 'local',
    status: 'coming-soon',
    icon: 'GraduationCap',
    loader: () => import('../shared/components/ComingSoon'),
  },
  {
    id: 'serial-debug',
    name: '串口调试助手',
    shortName: '串口调试',
    description: '浏览器端串口收发与十六进制调试',
    category: 'hardware',
    keywords: ['serial', 'debug', 'uart', '串口', '调试', '硬件', 'ck', 'ts'],
    runtime: 'local',
    status: 'coming-soon',
    icon: 'Cpu',
    loader: () => import('../shared/components/ComingSoon'),
  },
] as const;

/** 按 id 查找工具（未知 id 返回 undefined，供 404 回退使用）。 */
export function getToolById(id: string | undefined): ToolMeta | undefined {
  if (!id) return undefined;
  return TOOLS.find((tool) => tool.id === id);
}

/** 判断工具是否已上线（status 缺省视为 ready）。 */
export function isReady(tool: ToolMeta): boolean {
  return (tool.status ?? 'ready') === 'ready';
}

/** 某分类下的工具（按注册顺序）。 */
export function toolsByCategory(category: ToolCategory): ToolMeta[] {
  return TOOLS.filter((tool) => tool.category === category);
}
