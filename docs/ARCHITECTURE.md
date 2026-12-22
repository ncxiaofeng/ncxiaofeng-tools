# FengTools（小枫工具箱）架构与设计规范

本文件为 `ncxiaofeng-tools` 的总架构与跨模块共享契约，所有工作包均须严格遵守。

## 1. 技术栈与工程约束

- **运行时与包管理**：Node.js v24+，统一使用 **`npm`**（严禁引入 pnpm / yarn lockfile）。
- **核心框架**：React 19 + TypeScript（`strict: true`）+ Vite 6。
- **样式体系**：Tailwind CSS v4 + 语义化 CSS 变量（明暗双主题共用 Token，组件内严禁硬编码散落色值）。
- **路由与状态**：React Router v7（`createBrowserRouter` 或 `BrowserRouter` + `React.lazy` 工具级代码分割）+ Zustand（轻量全局状态：主题、收藏、最近使用、命令面板开关）。
- **图标与组件**：`lucide-react`，基础 UI 原语放在 `src/shared/ui/`（按钮、开关、滑块、胶囊分段器、卡片、弹窗/抽屉、徽标），保持风格绝对统一。
- **测试框架**：Vitest + `@testing-library/react` + `jsdom`（或针对纯算法/二进制引擎的 Node 环境单测）。
- **Vite WASM / Worker 配置要点**：
  - `worker: { format: 'es' }`
  - 对 `@jsquash/*` 等带 WASM 的包配置 `optimizeDeps: { exclude: ['@jsquash/jpeg', '@jsquash/png', '@jsquash/webp', '@jsquash/avif'] }`，确保开发与生产构建均能正确加载 `.wasm` 资源。

## 2. 目录结构规范

```text
ncxiaofeng-tools/
├── docs/
│   ├── ARCHITECTURE.md          # 本文档
│   └── SPEC.md                  # 阶段规格说明
├── public/
│   ├── _headers                 # Cloudflare Pages 路由级响应头（仅对未来音视频路径开启 COOP/COEP）
│   ├── manifest.webmanifest     # PWA 基础清单
│   └── brand-logos/             # 相机品牌纯矢量 SVG（支持 currentColor / 主题适配）
├── src/
│   ├── app/                     # App Shell：顶栏、侧边/抽屉导航、首页工作台、Cmd+K 命令面板、主题切换
│   ├── registry/
│   │   ├── types.ts             # ToolMeta / ToolCategory / ToolRuntime 类型定义
│   │   ├── categories.ts        # 8 大分类元信息（id、名称、简介、图标名）
│   │   ├── tools.ts             # 唯一真相源：所有工具注册入口
│   │   └── search.ts            # 极速检索纯函数（中文、英文、关键词、拼音首字母匹配与权重排序）
│   ├── shared/
│   │   ├── ui/                  # 统一设计语言的基础组件原语
│   │   ├── components/          # ToolLayout、FileDropzone、RuntimeBadge、EmptyState 等通用壳组件
│   │   ├── hooks/               # useFileDrop、useClipboardPaste、useTheme 等通用 Hooks
│   │   └── store/               # Zustand store（theme / favorites / recentTools / commandOpen）
│   ├── tools/                   # 每个工具一个高内聚自包含目录
│   │   └── exif-frame/          # WP-2 旗舰：无损 EXIF 摄影外框水印
│   │       ├── engine/          # 纯逻辑/二进制段/渲染/编码/Worker（可脱离 DOM 单测）
│   │       ├── templates/       # 5 套高定模板定义与 Canvas 绘制器
│   │       └── components/      # 工具内交互控件
│   ├── styles/
│   │   └── tokens.css           # 语义化设计 Token、明暗主题变量、动效曲线
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 3. 视觉风格配方（高审美红线，全站一二级页一致）

### 3.1 风格流派：**暗房光学极简 × 瑞士高光编辑风**
- **严禁 AI 味默认套路**：禁止紫蓝渐变背景、廉价霓虹发光、无呼吸感重阴影、厚重实线边框。
- **克制色板（≤ 4 个核心色阶，全部经 CSS 变量定义）**：
  - **浅色模式（瑞士编辑纸面）**：
    - 画布底色 `--bg-canvas`: `#FAFAF9`
    - 面板表面 `--bg-surface`: `#FFFFFF`
    - 次级/微浮层 `--bg-elevated`: `#F4F4F2`
    - 主文字 `--text-primary`: `#111318` / 次文字 `--text-secondary`: `#5B616E` / 弱文字 `--text-muted`: `#8C92A0`
    - 极细框线 `--border-subtle`: `rgba(17, 19, 24, 0.08)` / 悬停框线 `--border-strong`: `rgba(17, 19, 24, 0.16)`
    - 唯一光学点缀色 `--accent`: `#D93829`（徕卡光学红，用于关键主按钮、活跃指示线、焦点态）
  - **深色模式（暗房修图台）**：
    - 画布底色 `--bg-canvas`: `#0B0D11`（深炭灰，非刺眼纯黑）
    - 面板表面 `--bg-surface`: `#12161E`
    - 次级/微浮层 `--bg-elevated`: `#181D27`
    - 主文字 `--text-primary`: `#F3F4F6` / 次文字 `--text-secondary`: `#9AA2B1` / 弱文字 `--text-muted`: `#636B7A`
    - 极细框线 `--border-subtle`: `rgba(255, 255, 255, 0.08)` / 边缘高光 `--rim-light`: `inset 0 1px 0 rgba(255, 255, 255, 0.07)`
    - 唯一光学点缀色 `--accent`: `#E5483B`
- **材质与可读性**：
  - 悬浮顶栏、命令面板、毛玻璃工具条使用半透明背景 + `backdrop-filter: blur(14px)` 时，必须叠底色压暗/提亮（浅色 `rgba(255,255,255,0.82)`、深色 `rgba(11,13,17,0.82)`）与 `1px` Rim Light，保证在照片或滚动内容之上文字对比度 ≥ 4.5:1。
- **排版与圆角**：
  - 字体栈：无衬线正文 + 等宽数字 `tabular-nums`（用于拍摄参数、像素尺寸、文件大小、快捷键提示）。
  - 圆角阶梯：按钮/输入 `8px`，卡片/面板 `12px`，弹窗/命令面板 `16px`，胶囊徽标 `9999px`。
- **动效物理曲线**：
  - 交互过渡统一使用自然减速 / 轻微弹性阻尼曲线（如 `cubic-bezier(0.22, 1, 0.36, 1)`，时长 160ms–240ms），禁用生硬 `linear` 切换；支持 `prefers-reduced-motion: reduce`。

## 4. 跨包共享接口契约

### 4.1 Tool Registry (`src/registry/types.ts`)

```ts
export type ToolCategory =
  | 'image'
  | 'text'
  | 'media'
  | 'calc'
  | 'daily'
  | 'query'
  | 'learn'
  | 'hardware';

export type ToolRuntime = 'local' | 'wasm' | 'edge';

export interface ToolMeta {
  id: string;                 // 路由 slug，对应 /tool/:id
  name: string;               // 中文工具名
  shortName?: string;         // 窄屏/卡片精简名（可选）
  description: string;        // 一句话功能描述（卡片副标题 & 页面 meta）
  category: ToolCategory;
  keywords: string[];         // 中文、英文、缩写、拼音首字母
  runtime: ToolRuntime;       // 'local' | 'wasm' | 'edge'
  featured?: boolean;         // 首页精选区展示
  status?: 'ready' | 'coming-soon'; // 默认 'ready'
  icon: string;               // Lucide 图标名
  loader: () => Promise<{ default: React.ComponentType }>;
}
```

### 4.2 统一工具壳 (`src/shared/components/ToolLayout.tsx`)

所有工具页必须复用 `ToolLayout`：
- **顶部操作栏**：返回首页/面包屑、工具标题 + 简述、`RuntimeBadge`（`本地运行 · 文件不上传` / `WASM 本地引擎` / `边缘接口`）、收藏星标按钮、右侧自定义操作槽（`headerActions`）。
- **主工作区布局**：
  - 支持 `layout="split"`（默认：桌面端左侧参数控制栏 / 右侧实时预览与画布工作台，移动端单栏堆叠）与 `layout="single"`（单栏居中文档/表单类工具）。
- **隐私透明度**：清晰展示“所有文件仅在浏览器本地处理，不会上传至任何服务器”。

### 4.3 通用文件接入 Hooks (`src/shared/hooks/`)

- `useFileDrop({ onFiles, accept, multiple, disabled })`：支持全屏/区域拖拽上传，提供 `isDragging` 状态以触发优雅的全屏落点提示层。
- `useClipboardPaste({ onFiles, accept, disabled })`：全局监听 `paste` 事件，在非文本输入焦点的场景下直接将剪贴板图片/文件交给当前工具。
