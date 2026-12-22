# FengTools（小枫工具箱）Phase 1 产品与验收规格（WP-1 + WP-2）

本规格书覆盖首期两个工作包：**WP-1 工程底座与 App Shell**、**WP-2 旗舰工具：无损 EXIF 摄影外框水印**。

---

## WP-1：工程底座、视觉壳、Tool Registry 与全局检索

### 1. 功能范围
1. **工程脚手架与构建链**：
   - Vite 6 + React 19 + TypeScript (`strict: true`) + Tailwind CSS v4 + React Router v7 + Zustand + Lucide Icons + Vitest。
   - `public/_headers`：默认不加全局 COEP，仅为 `/tool/video-*` 与 `/tool/audio-*` 预留 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp`；配置基本安全响应头。
   - `public/manifest.webmanifest` 与基础 SEO `<title>` / `<meta description>` / `meta[name="color-scheme"]`。
2. **暗房光学极简 × 瑞士高光编辑风主题系统**：
   - 支持 **浅色 / 深色 / 跟随系统** 三态切换，持久化至 `localStorage`，首屏渲染前防闪烁（inline script 或同步初始化设置 `data-theme` / `class="dark"`）。
   - 完整实现 `docs/ARCHITECTURE.md` §3 的所有语义 Token、1px 边缘高光、动态明暗悬浮条与阻尼过渡。
3. **Tool Registry & 8 大分类体系**：
   - 实现 `src/registry/types.ts`、`src/registry/categories.ts`、`src/registry/tools.ts`、`src/registry/search.ts`。
   - `searchTools(query, tools)` 纯函数：支持空查询返回默认排序；支持中文字串、英文名、缩写（如 `exif`、`qr`、`pdf`、`json`）、关键词与拼音首字母（如 `sy` 命中“水印”）匹配，并按**标题前缀 > 标题包含 > 关键词精确 > 关键词包含 > 描述包含**排序。
   - 首期注册占位与入口：`exif-frame`（标记为 `featured: true`、`runtime: 'wasm'`，WP-1 中先挂接轻量优雅的占位页组件，WP-2 替换为完整旗舰实现），同时可预置少量规划中工具的 `status: 'coming-soon'` 路线图卡片（或清晰的分类空态），保证首页展示完整且有呼吸感，不堆砌虚假功能。
4. **App Shell 与核心页面**：
   - **顶部悬浮导航栏**：品牌标识（`小枫工具箱 · FengTools`）、全局搜索触发按钮（显示 `Ctrl K` / `⌘ K` 快捷键提示）、主题切换按钮。
   - **全局命令面板（`Cmd/Ctrl + K`）**：键盘全操作（`↑`/`↓` 移动、`Enter` 跳转、`Esc` 关闭），实时展示匹配工具与运行模式徽标，输入为空时优先展示「最近使用」与「精选工具」。
   - **首页工作台（`/`）**：
     - 极简顶部 Hero（站点定位 + 快捷搜索触发 + 本地零上传宣言）
     - 收藏夹区（有收藏时展示）与最近使用区（有记录时展示）
     - 精选推荐区（重点突出「EXIF 摄影外框水印」）
     - 8 大分类胶囊筛选器（全部 + 8 个分类）与响应式工具卡片网格。
   - **工具详情路由（`/tool/:id`）**：基于 `ToolRegistry` 动态 `React.lazy` + `Suspense` 骨架屏加载；访问自动记录到「最近使用」；未知 `id` 显示优雅的 404 返回首页态。
5. **通用壳与工具基础设施**：
   - `ToolLayout`、`RuntimeBadge`、`FileDropzone`、`useFileDrop`、`useClipboardPaste`、Zustand 持久化 store（收藏、最近使用、主题，含安全 `localStorage` 容错）。

### 2. WP-1 验收标准
- `npm run build` 0 错误、TypeScript 严格类型检查通过（`npx tsc --noEmit`）。
- `npm run test`（Vitest）全绿，至少覆盖：
  - `searchTools`（中文、英文缩写、拼音首字母、大小写无关、权重排序、空输入）
  - Zustand store（收藏切换、最近使用去重与上限、主题持久化与坏 JSON 容错）
  - `ToolRegistry` 唯一性校验（无重复 `id`、合法 `category`/`runtime`）
  - 核心组件渲染冒烟测试（首页渲染、`Cmd+K` 打开与过滤、`/tool/:id` 404 处理）。

---

## WP-2：旗舰工具 —— 无损 EXIF 摄影外框水印 (`src/tools/exif-frame/`)

> 验收标杆：以摄影师实拍原图（如 Nikon D7000 拍摄的月亮原图：纯黑画廊外框 + 底部居中双行 `NIKON D7000 | NIKON` 与 `300mm  f/11  1/125s  ISO100`）为准，做到**原图 1:1 像素不重采样、广色域不发灰、MozJPEG 4:4:4 或 PNG 无损、EXIF/ICC 二进制回写且默认剔除 GPS**。

### 1. 输入与 EXIF 解析引擎 (`engine/exifParser.ts`)
- 支持拖放、点选、`Ctrl+V` 粘贴单张或多张图片（JPEG / PNG / WebP）。
- 使用 `exifr` 解析以下字段并做人性化格式化：
  - `make`（品牌，如 `NIKON CORPORATION` 规范化显示为 `NIKON`，保留原值可编辑）
  - `model`（机型，如 `NIKON D7000`，避免品牌重复拼接如 `NIKON NIKON D7000`）
  - `lens`（镜头型号）
  - `focalLength`（焦距，如 `300mm`，支持优先或切换 `FocalLengthIn35mmFormat` 等效焦距）
  - `aperture`（光圈，格式化如 `f/11`、`f/1.8`，去掉多余尾零）
  - `shutter`（快门速度，`< 1s` 格式化为分数如 `1/125s`，`>= 1s` 格式化为 `2s` / `1.5s`）
  - `iso`（格式化如 `ISO100`）
  - `dateTime`（拍摄日期格式化如 `2026.12.22 20:15`）
  - `colorSpace` / `hasP3Profile`（检测原图是否为 Display P3 广色域）
  - `hasGps`（检测原图是否包含 GPS 坐标）
- **逐项开关与手动覆写**：所有参数字段均支持勾选显示/隐藏与手动输入覆写；支持自定义签名/副标题/拍摄地点。
- **隐私开关**：默认开启「剔除 GPS 定位信息」（关闭时保留原 GPS）。

### 2. 5 套精选边框模板 (`templates/`)
所有边框厚度、圆角、内边距与字号均按**原图短边百分比**自适应计算，确保 1200px 与 8000px 原图视觉比例完全一致：
1. **`dark-gallery`（极简暗黑画廊，默认推荐）**：纯黑外框（`#000000`），四边对称留白 + 略宽底栏，底部居中双行高对比白字——第 1 行：`机型 | 品牌`（或仅机型/品牌，含极细竖线分隔），第 2 行：`焦距  光圈  快门  ISO`（等宽间距，干净克制）。
2. **`classic-white`（经典纯白相框）**：纯白外框（`#FFFFFF`），底部左对齐机型与镜头/品牌 SVG Logo，右对齐拍摄参数与日期，极细浅灰分隔线。
3. **`leica-bar`（徕卡/小米极简底栏）**：仅底部纯白信息栏（原图三边不裁切不加边），左侧粗体机型+镜头，右侧经典红线分隔 + 相机品牌矢量标 + 参数与日期。
4. **`glass-float`（毛玻璃背景悬浮卡片）**：原图高斯模糊并适度放大压暗作背景底衬，中央悬浮圆角阴影原图（原图本身 1:1 像素不缩不裁），底部居中半透明高对比参数信息。
5. **`polaroid-film`（胶片拍立得）**：温润米白相纸框、不对称宽下巴、等宽复古字体，支持自定义手写感/衬线签名与拍摄地点/日期。

### 3. 相机品牌纯矢量 SVG 库 (`public/brand-logos/` 或内置模块)
- 提供干净的矢量 SVG 品牌标识与自动匹配规则（大小写不敏感、模糊匹配 `Make`/`Model`）：
  `Nikon`、`Canon`、`Sony`、`Fujifilm`、`Leica`、`Apple`、`Xiaomi`、`Hasselblad`、`Olympus/OM System`、`Panasonic/Lumix`、`Pentax/Ricoh`、`Sigma`、`DJI`、`OPPO`、`vivo`、`Huawei`。
- 支持手动切换品牌标或选择“无 Logo”，自动适配浅色/深色模板文字色。

### 4. 原画质无损双通道渲染与导出管线 (`engine/`)
1. **预览通道（60fps 实时交互）**：
   - 加载图片时生成最长边 ≤ 1600px 的预览位图（`createImageBitmap` 或缩放 Canvas），所有模板切换、参数编辑、边框比例微调均在预览画布实时响应。
   - 提供缩放/适应画布查看，以及原图分辨率、色域、预估输出像素尺寸的实时信息条。
2. **无损导出通道（1:1 原图画质）**：
   - 使用原始未缩放图片（`origW × origH`）创建输出画布（优先 `OffscreenCanvas`，不支持时安全回退 `HTMLCanvasElement`），尺寸为 `(origW + padLeft + padRight) × (origH + padTop + padBottom)`。
   - **广色域保持**：检测到原图含 Display P3 配置文件且浏览器支持 `getContext('2d', { colorSpace: 'display-p3' })` 时启用 P3 上下文，否则回退 sRGB 并在导出信息中标明。
   - **1:1 原图贴图**：`drawImage(origBitmap, padLeft, padTop, origW, origH)`，严禁对原图进行插值重采样（`glass-float` 模板仅模糊底层背景，前景原图必须 1:1 绘制）。
   - **移动端 16.7MP 安全防护**：计算导出总像素数 `outW * outH`，若超过安全阈值（如 16.7MP 移动端或浏览器上限），在 UI 明确提示用户并提供安全缩放导出选项，避免静默白屏/崩溃。
3. **高保真编码器**：
   - **PNG 无损模式**：绝对零有损压缩。
   - **JPEG 高保真模式**：集成 `@jsquash/jpeg`（MozJPEG WASM），默认 `quality: 98`（可调 85–100），强制 `chroma_subsample: false`（4:4:4 无色度子采样），在 Web Worker 中异步编码，避免阻塞主线程。
4. **二进制段无损回写与 GPS 定点剥离 (`engine/metadataInjector.ts`)**：
   - **JPEG 输入 → JPEG 输出**：
     - 从原始 JPEG 字节流解析并提取原始 `APP1`（`Exif\0\0`）段与所有 `APP2`（`ICC_PROFILE\0`）段（支持多片 ICC）。
     - 若开启「剔除 GPS」，在原始 TIFF/EXIF 二进制结构中**定点清除 IFD0 里的 GPSInfo IFD 指针（Tag `0x8825`）及对应条目**（保持 TIFF 字节序 `II`/`MM` 与其余所有 EXIF 字段完全 intact，禁止整段丢弃 EXIF！）。
     - 将清洗后的 `APP1` 与原始 `APP2` 无损注入编码后的 JPEG 字节流（位于 SOI `0xFFD8` 之后、`SOS` 之前），并更新导出后尺寸相关的 Exif 兼容表现（不破坏原始相机拍摄参数）。
   - **PNG 输出**：
     - 若原图含 ICC Profile，正确构造并注入 PNG `iCCP` chunk（含正确 zlib 压缩与 CRC32 校验）；若原图含清洗后的 EXIF TIFF 数据，注入标准 PNG `eXIf` chunk（含 CRC32 校验）。
   - 若原图无 EXIF/ICC（例如普通截屏 PNG），流程优雅跳过注入不报错。
5. **批量处理与串行 ZIP 导出**：
   - 支持一次添加多张照片（队列列表可切换预览、单张删除、清空），支持「导出当前张」与「全部批量导出（打包 `.zip`，使用 `jszip`）」。
   - 批量导出必须**严格串行**（逐张渲染、编码、释放 `ImageBitmap` 与临时缓冲，展示进度 `i / N` 与取消按钮），杜绝并发 OOM。

### 5. WP-2 验收标准
- `npm run build` 与 `npx tsc --noEmit` 0 错误（验证 `@jsquash/jpeg` WASM 与 Web Worker 打包产物完整）。
- `npm run test`（Vitest）全绿，必须包含以下硬核单元测试：
  1. **EXIF 格式化测试**：各种快门（`1/125`、`1/4000`、`0.5`、`2`）、光圈、焦距、机型去重（如 `NIKON CORPORATION` + `NIKON D7000`）。
  2. **模板布局几何计算测试**：验证 5 套模板在不同宽高比（横图、竖图、方图、超宽图）与不同分辨率下，原图绘制区域严格等于 `(origW, origH)`（零重采样），且外框尺寸为正整数。
  3. **二进制段回写与 GPS 定点剥离测试**（核心红线）：
     - 构造含 `APP1`（含相机 Make/Model + `0x8825` GPS IFD 指针，分别测试 Little-Endian `II` 与 Big-Endian `MM`）与 `APP2`（`ICC_PROFILE`）的合法合成 JPEG 字节流；
     - 执行注入器后验证：输出 JPEG 仍以 `FF D8` 开头、`FF D9` 结尾；`ICC_PROFILE` 段完整保留；关闭 GPS 剥离时 GPS 保留；开启 GPS 剥离时 `exifr` 重新解析输出 JPEG **读不到 GPS 坐标，但依然完整读出 Make/Model/FocalLength/FNumber/ExposureTime/ISO**！
     - 验证 PNG `iCCP` / `eXIf` chunk 注入与 CRC32 校验合法。
  4. **工具注册与页面冒烟测试**：`/tool/exif-frame` 正常加载渲染，无控制台报错。
