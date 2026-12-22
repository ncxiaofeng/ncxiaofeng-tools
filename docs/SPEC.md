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


---

## WP-2.1：EXIF 摄影外框水印 —— 专业工作台布局、高质量品牌矢量标与模板精修

> 基于真实相机原图实测反馈与参考样图（图 2 经典暗黑底栏 + Nikon 彩色方标；图 3 D7000 极简暗黑画廊居中双行；对标 FocaFrame / Photix Mark 工作台交互），对 `ToolLayout` 与 `src/tools/exif-frame/` 进行体验与视觉全面升级。

### 1. Studio 全宽专业工作台布局与高审美交互（严格落实 UI 设计优先准则）
- **视觉与动效铁律（对齐 `ui-design-aesthetics.md`）**：
  - **风格统一**：延续「暗房光学极简 × 瑞士高光编辑风」，≤4 个核心色阶，严禁紫蓝渐变、廉价霓虹与厚重脏阴影；首页、Studio 工作台、命令面板与明暗双模式共用同一套语义 Token、圆角与动效曲线。
  - **动态明暗自适应玻璃与 1px 边缘高光**：顶部悬浮条、画布底部胶片队列浮层、属性面板分组胶囊采用半透明压暗/提亮底色 + `backdrop-filter: blur(16px)` + `1px` Rim Light（`inset 0 1px 0`）与微弱内发光，确保前景文字在任何深浅照片或滚动内容上高可读。
  - **流体连续形变（引入 `motion` / `motion/react` 弹簧物理阻尼）**：右侧属性面板的 3 个 Tab（`样式 / 信息 / 导出`）、品牌标模式分段器、社交画幅分段器均使用带 `layoutId` 的弹簧连续滑动液态胶囊（`type: 'spring', stiffness: 420, damping: 32`）；Tab 内容切换与弹窗展开采用柔和位移/透明度阻尼过渡，杜绝生硬瞬间硬切，同时尊重 `prefers-reduced-motion`。
  - **微光联结感（鸿蒙沉浸光感启发）**：模板卡片、品牌 Logo 格子、主按钮在 hover / active / focus 时提供克制的局部跟手微光（radial-gradient pointer highlight）与相邻边框的细微光学呼应。
- **`ToolLayout` 新增 `layout="studio"` 模式**（保留现有 `split` / `single` 兼容 WP-1 全部测试）：
  - 顶部单行紧凑工具栏（高度约 `52px`，全宽 `px-4`，不再额外堆叠 200px 的大号 Page Hero 标题区）：左侧返回首页 + 工具名 + `RuntimeBadge`，右侧收藏按钮 + `headerActions`（`导出当前张` 与 `全部导出 ZIP` 常驻直达）。
  - 桌面端（`lg+`）主体采用**固定视口高度左右分屏**（`h-[calc(100vh-52px)]`）：
    - **左侧主舞台（占 ~70%–75% 宽度）**：
      - 中央超大低干扰暗房预览画布（自适应缩放完整展示当前照片，支持切换「适应窗口 / 实际细节」，无照片时居中展示优雅的拖放 & `Ctrl+V` 上传引导）。
      - 画布底部一条紧凑的**胶片缩略图队列条（Filmstrip）**：横向展示已添加照片的真实缩略图（含文件名与删除按钮）+ 快捷「+ 添加照片」按钮 + 右侧紧凑单行元信息（原图尺寸 → 输出像素、色域、大小）。
    - **右侧属性面板（固定宽度 `360px`–`380px`，独立垂直滚动，左边框分隔）**：
      - 顶部采用 3 段式流体胶囊 Tab：**「样式」** / **「信息」** / **「导出」**，彻底告别左侧超长竖排滚动条与文字折行。
- **修复控件与告警 Bug**：
  - 修复 `FieldControls` 中 `Switch` 与外部标签重复渲染“使用 35mm 等效焦距”的问题（所有开关均保持单标签、干净右对齐）。
  - 修正 16.7MP 告警策略：仅在移动端环境（或输出总像素 > 50MP）时默认显示温和的提示条；桌面端普通 16MP–24MP 相机原图（如 `4928 × 3264`）**不得**弹出刺眼红框警告（仍保留在「导出」Tab 内的可选安全缩放开关）。

### 2. 官方现成相机品牌矢量标 (`public/brand-logos/*.svg` + `templates/brandLogos.ts`)
- **严禁手画或重绘任何品牌 SVG！**所有相机/手机/镜头品牌矢量标均直接引用仓库 `public/brand-logos/` 下已落盘的开源官方矢量文件（来源于 `HiSeatown/Camera-Logos-SVG`）：
  - Nikon：`nikon-icon-color.svg`（经典方形黄底标，对标参考图 2）、`nikon-color.svg`、`nikon-white.svg`、`nikon-black.svg`
  - Canon：`canon-color.svg`、`canon-white.svg`、`canon-black.svg`
  - Sony：`sony-white.svg`、`sony-black.svg`、`sony-alpha-white.svg`、`sony-alpha-black.svg`
  - Fujifilm：`fujifilm-color.svg`、`fujifilm-white.svg`、`fujifilm-black.svg`
  - Leica：`leica-color.svg`、`leica-white.svg`、`leica-black.svg`
  - Hasselblad：`hasselblad-white.svg`、`hasselblad-black.svg`
  - Apple：`apple-white.svg`、`apple-black.svg`
  - Xiaomi：`xiaomi-color.svg`、`xiaomi-white.svg`、`xiaomi-black.svg`
  - Panasonic / Lumix：`panasonic-color.svg`、`lumix-white.svg`、`lumix-black.svg`
  - Ricoh：`ricoh-color.svg`
  - Sigma：`sigma-white.svg`、`sigma-black.svg`
  - DJI：`dji-white.svg`、`dji-black.svg`
  - OPPO / vivo / Huawei / ZEISS / OnePlus / GoPro / Insta360：均使用对应 `*-color.svg` / `*-white.svg` / `*-black.svg`。
- **双模式自动选图**：
  - `brand`（官方原色，默认）：优先选 `colorUrl`（如 Nikon 优先 `/brand-logos/nikon-icon-color.svg`，无原色文件时按模板底色自动选 `whiteUrl` 或 `blackUrl`）；
  - `mono`（单色自适应）：深色底栏选 `whiteUrl`，浅色底栏选 `blackUrl`；
  - `none`：不显示 Logo。
- **零变形、防空白加载机制**：
  - `loadLogoImage` 加载 `/brand-logos/*.svg` 时，通过 `fetch` 读取 SVG 文本并解析其 `viewBox`（若根 `<svg>` 缺少显式 `width`/`height` 属性则自动注入与 `viewBox` 一致的整数 `width`/`height` 后转 Blob/Data URL 给 `Image` 解码，彻底杜绝部分浏览器 `drawImage` 绘制无显式宽高 SVG 时出现空白或模糊！），并按已解码图像的真实 `naturalWidth / naturalHeight`（而非猜测值）等比缩放绘制，**严禁压扁或与文字重叠**；加载结果按 URL 缓存。
  - 在「样式」Tab 的品牌选择器中直接用 `<img>` 展示真实官方品牌标预览。

### 3. 模板体系升级（精准复刻参考图 2 & 3 + 自由参数微调）
升级为 **6 套高定模板**（保持 `dark-gallery` 等已有 `TemplateId` 向后兼容，新增模板按清晰 ID 扩展）：
1. **`pro-bar-dark`（专业底栏 · 暗黑，默认首选 —— 复刻用户参考图 2）**：
   - 纯黑底栏（可选加四边微框），原图三边不裁切。
   - **左下双行**：主行大号清晰机型（如 `NIKON D5100`），副行柔和次级色厂商全称或镜头（如 `NIKON CORPORATION`）。
   - **右下三段式（严格对齐、零重叠）**：品牌矢量标（如 Nikon 黄底方标，高度与右侧双行总高协调一致） + 1 条极细半透明垂直分隔线（`|`） + 右侧双行参数（主行 `315mm f/9.5 7/1250s ISO100`，副行 `2023.01.08 00:05:55`）。
2. **`pro-bar-light`（专业底栏 · 纯白 / 徕卡红线风）**：
   - 与 `pro-bar-dark` 相同的经典三段式黄金排版，切换为纯白底栏 + 深炭黑主字 + 柔和灰副字 + 可选徕卡红细竖线。
3. **`dark-gallery`（极简暗黑画廊 —— 精准复刻用户参考图 3）**：
   - 纯黑画廊外框，底部居中双行高呼吸感排版：
     - 第 1 行：**品牌名加粗** + 机型常规体 + 细竖线 `|` + 品牌后缀（例：**`NIKON`** `D7000  |  NIKON`），字重对比干净利落；
     - 第 2 行：`300mm   f/11   1/125s   ISO100`，等距疏朗、垂直居中于底栏，不贴底边。
4. **`classic-white`（经典纯白画廊相框）**：
   - 纯白四边留白相框，底部采用清晰的左机型镜头 + 右「品牌标 | 竖线 | 参数与日期」布局（修复此前 Logo 与日期文字重叠的问题）。
5. **`glass-float`（毛玻璃悬浮卡片）**：
   - 原图高斯模糊放大压暗作背景，中央 1:1 圆角阴影原图 + 底部精致半透明信息区（机型 + 参数，无拥挤感）。
6. **`polaroid-film`（胶片拍立得）**：
   - 温润米白相纸框 + 不对称宽下巴 + 衬线/手写感署名与等宽参数日期。

### 4. 快捷样式微调（参考 FocaFrame 实用能力）
在「样式」Tab 提供克制的微调控件（全部实时 60fps 预览，且原图依然保持 1:1 零重采样）：
- **留白/边框比例**（默认 `1.0x`，范围 `0.6x`–`1.6x`）
- **字号缩放**（默认 `1.0x`，范围 `0.75x`–`1.35x`）
- **品牌标样式**（`官方原色` / `单色自适应` / `不显示`）
- **社交无损比例扩展**（`原比例` / `1:1` / `4:5` / `3:4`：通过扩展外框底色或毛玻璃背景达到目标画幅，**绝不裁切或缩放原图**）

### 5. WP-2.1 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留并兼容此前全部 51 项测试，新增覆盖：
  - 品牌注册表校验测试：所有品牌条目指向的文件均真实存在于 `public/brand-logos/`，且 `ensureSvgDimensions()` 工具函数能为缺失显式 `width`/`height` 的 SVG 自动按 `viewBox` 补齐尺寸并算出准确宽高比；
  - 新模板（含 `pro-bar-dark` / `pro-bar-light`）与比例缩放/社交画幅扩展的几何不变量（原图区域始终严格等于 `(origW, origH)`，零重采样、零裁切，且社交画幅输出比例误差在像素取整 ±2px 内）；
  - `FieldControls` 渲染无重复标签文本。
- `npm run build` 0 错误。


---

## WP-3：首批高频图像工具组（7 项纯前端 / WASM 零上传工具）

> 所有工具强制复用 `ToolLayout`、`useFileDrop`、`useClipboardPaste` 与统一「暗房光学极简 × 瑞士高光编辑风」设计语言（明暗双模式、1px Rim Light、FluidSegmented 弹簧胶囊、12–13px 舒适字号），全部在 `src/registry/tools.ts` 中通过 `React.lazy` 注册为 `status: 'ready'`，首页主包体积不得明显膨胀。

### 1. 工具清单与核心技术契约
1. **`image-compress`（高保真图片压缩与格式转换，`runtime: 'wasm'`，`featured: true`）**：
   - 支持单张与多张图片（JPEG / PNG / WebP）拖放、`Ctrl+V` 粘贴与批量 ZIP 导出。
   - 复用 `@jsquash/jpeg`（MozJPEG WASM）与浏览器原生 WebP/PNG 编码，支持输出格式切换（`jpeg` / `webp` / `png`）、画质滑块（`10–100`）、最大宽/高限制（等比缩放）、保留/抹除元数据选项。
   - 配套可复用组件 `src/shared/components/ImageCompare.tsx`：左右平滑拖拽分割线实时对比「原图 vs 压缩后」，清晰展示原大小、压缩后大小与节省比例（`-%`）。
2. **`image-editor`（图片裁剪、旋转与调色，`runtime: 'local'`）**：
   - 支持自由裁剪 + 预设比例（`自由` / `1:1` / `4:3` / `16:9` / `3:4` / `4:5`）、90° 顺逆时针旋转、水平/垂直翻转、亮度/对比度/饱和度/灰度/暖色复古实时滤镜滑块，无损导出 PNG / JPEG / WebP。
3. **`grid-split`（九宫格与多宫格切图，`runtime: 'local'`）**：
   - 支持 `3×3`、`2×2`、`3×2`、`3×1` 及自定义行列（`1–6`），支持居中正方形裁切或原比例切分、导出间距预览，一键批量下载 `.zip`（`jszip`）或单格保存。
4. **`image-stitch`（长图与多图拼接，`runtime: 'local'`）**：
   - 支持多图拖入、上移/下移排序、删除；支持**竖向长图拼接**与**横向全景拼接**、统一宽/高对齐模式、自定义间距与背景色（透明/纯白/纯黑），1:1 高清导出。
5. **`exif-cleaner`（EXIF 查看与批量无损抹除，`runtime: 'local'`）**：
   - 复用 `exifr` 解析并分组展示相机参数、时间、尺寸与 **GPS 位置隐私高亮警告**。
   - **纯二进制零重编码抹除引擎 (`engine/stripMetadata.ts`)**：
     - 对 JPEG：直接解析段结构，保留 `SOI`、`DQT`/`DHT`/`SOF`/`DRI`/`SOS` 及熵编码数据与 `EOI`，移除全部 `APP1–APP15`（保留必要 `APP0` JFIF）与 `COM` 注释段——**像素 100% 零重编码、零画质损失**！
     - 对 PNG：直接解析 chunk，移除 `eXIf`、`tEXt`、`zTXt`、`iTXt`、`tIME` 等元数据 chunk，完整保留 `IHDR`/`PLTE`/`tRNS`/`IDAT`/`IEND` 与 `iCCP`/`sRGB`（可选）。
   - 支持单张下载与批量 ZIP 导出。
6. **`qrcode-studio`（二维码生成与识别，`runtime: 'local'`）**：
   - **生成模式**（使用 `qrcode`）：输入文本/链接实时生成高清二维码，支持前景色/背景色、容错级别（L/M/Q/H）、静区边距、可选中心小图标嵌入，支持导出 PNG 与 SVG。
   - **解码模式**（使用 `jsqr`）：拖放/粘贴二维码图片，纯本地离线解析文本并一键复制（识别为链接时提供安全外链按钮）。
7. **`color-palette`（图片取色器与中日传统色库，`runtime: 'local'`）**：
   - **图片吸色与主色提取**：上传/粘贴图片点击或悬停精准吸色，自动提取 6 色主调色板，实时输出并一键复制 `HEX` / `RGB` / `HSL` / `OKLCH`。
   - **精选中国传统色 & 日本传统色离线词库**：内置 ≥ 48 种精选经典中日传统色（含中文名、拼音/日文假名、HEX、色系筛选与搜索），点击色卡一键复制色值。

### 2. WP-3 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留 WP-1/WP-2 全部 89 项既有测试无退化，并新增纯逻辑与冒烟单测覆盖：
  - `stripMetadata.ts`：合成含 `APP1`(EXIF+GPS) + `COM` 的 JPEG 经二进制剥离后，`FF D8`..`FF D9` 完整、`exifr` 读不到任何 EXIF/GPS、扫描数据逐字节一致；PNG 剥离 `eXIf`/`tEXt` 后 `IHDR`/`IDAT`/`IEND` 完好；
  - `grid-split` 切片矩形几何计算（无越界、覆盖完整、像素取整准确）；
  - `image-stitch` 横竖拼接总尺寸与各图偏移几何计算；
  - `color-palette` 色彩空间转换（HEX ↔ RGB ↔ HSL ↔ OKLCH 精度断言）与传统色检索；
  - `ToolRegistry` 完整性与新工具路由冒烟测试。
- `npm run build` 0 错误（确认各工具独立分包）。

---

## WP-4：首批高频文本 / 开发 / 计算工具组（10 项纯前端工具）

> 全部零后端离线运行，统一复用 `ToolLayout`、暗房光学极简双主题与舒适字号，注册入 `src/registry/tools.ts`（`status: 'ready'`，`React.lazy` 按需加载）。

### 1. 工具清单与核心契约
1. **`json-studio`（JSON 格式化、Diff 对比与转 TypeScript，`runtime: 'local'`，`featured: true`）**：格式化（2/4 空格）、压缩、语法错误精确行号提示、双栏 JSON 结构化 Diff 高亮、一键生成干净 TypeScript `interface`。
2. **`markdown-preview`（Markdown 实时预览与导出，`runtime: 'local'`）**：左右分屏实时渲染（支持 GFM 表格/代码高亮/任务列表，使用安全无 XSS 渲染方案），支持导出 HTML 与复制富文本。
3. **`text-stats`（字数统计、去重、排序与拆分，`runtime: 'local'`）**：实时统计中文字数、英文词数、字符数（含/不含空格）、行数、段落数、预估阅读时间；一键按行去重、升/降序排列、去空行、正则批量替换。
4. **`regex-tester`（正则表达式实时测试器，`runtime: 'local'`）**：支持 `g/i/m/s/u` 标志位切换、匹配项高亮与捕获组列表、常用中文正则预设（手机号、邮箱、身份证、URL、IPv4、日期等）一键填入。
5. **`codec-hash`（Base64 / URL / Unicode / Hash 编解码，`runtime: 'local'`）**：Base64（完整 UTF-8 中文支持）、URL、Unicode (`\uXXXX`) 双向编解码，以及 Web Crypto API 实时计算 SHA-1 / SHA-256 / SHA-512（及轻量纯 TS MD5）。
6. **`password-uuid`（密码与 UUID 批量生成器，`runtime: 'local'`）**：使用 `crypto.getRandomValues`（严禁 `Math.random`！）生成高强度随机密码（长度、字符集、排除易混淆字符、熵值与强度指示）及批量 UUID v4 / ULID。
7. **`mortgage-calc`（房贷与提前还贷计算器，`runtime: 'local'`，`featured: true`）**：支持商业贷/公积金/组合贷、等额本息 vs 等额本金完整逐月还款计划表、**提前还贷测算**（缩短年限 vs 减少月供对比，精确计算节省总利息）。
8. **`unit-converter`（全能单位换算，`runtime: 'local'`）**：长度、面积、体积、重量、温度、速度、数据存储（B/KB/MB/GB/TB/KiB）、时间 8 大类即时双向换算。
9. **`relative-calc`（中国亲戚称呼计算器，`runtime: 'local'`）**：按键式关系链输入（父/母/兄/弟/姐/妹/夫/妻/子/女）、支持性别切换与双向称呼反查（我叫 TA / TA 叫我）。
10. **`rmb-uppercase`（数字与金额转中文大写，`runtime: 'local'`）**：精准转换人民币大写（如 `10050.08` → `壹万零伍拾元零捌分`），严格处理连续零、整数元整、负数、大额（万亿级）边界，一键复制。

### 2. WP-4 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留既有全部测试无退化，并新增核心算法单测全覆盖：JSON 转 TS & Diff、Codec/Hash（含中文 Base64 与已知 MD5/SHA256 向量）、密码生成（`crypto` 字符集边界）、房贷等额本息/本金与提前还贷省息计算精度、单位换算（含摄氏/华氏/开尔文）、人民币大写全边界用例（0、连续零、角分、万亿）、亲戚称呼链。
- `npm run build` 0 错误（全部工具独立分包）。


---

## WP-5：Phase 2 上半程 —— PDF 全家桶、创意图像与屏幕检测（5 项）

> 全部纯客户端零上传，统一复用 `ToolLayout`、暗房光学极简双主题、12–13px 舒适字号与 `FluidSegmented`；在 `src/registry/tools.ts` 中通过 `React.lazy` 注册为 `status: 'ready'`（替换已有 `pdf-toolbox` 占位条目），首页主包不显著膨胀。

### 1. 工具清单与核心契约
1. **`pdf-toolbox`（PDF 全能工具箱，`runtime: 'wasm'`，`featured: true`）**：
   - 使用 `npm` 安装 `pdf-lib`（MIT 协议，纯客户端处理）。
   - `FluidSegmented` 4 模式切换：
     - **合并 PDF**：拖入多个 `.pdf`、显示文件名与页数、支持上下排序/删除、一键合并导出；
     - **拆分 / 提取页面**：输入页码范围表达式（如 `1-3, 5, 8-10`），纯函数解析器 `parsePageRanges(expr, totalPages)` 严格校验边界并去重保序，导出新 PDF；
     - **图片转 PDF**：多张 JPEG/PNG 拖入排序，支持 A4 居中适配或按原图尺寸单页生成 PDF；
     - **文字水印**：自定义水印文字、字号、透明度、倾斜角度，批量叠加至每页并导出（注意：对含非 ASCII 中文水印优先通过 Canvas 渲染高清透明 PNG 贴图嵌入，彻底解决 `pdf-lib` 标准字体不支持中文的经典坑点！）。
2. **`perler-beads`（拼豆图纸生成器，`runtime: 'local'`）**：
   - 上传/粘贴图片，自定义网格宽度（`16–80` 颗，默认 `29`），内置经典拼豆色板（≥ 36 色含色号如 `A01`/`B02` 与 RGB），纯逻辑模块 `engine/perler.ts` 计算最接近拼豆色（加权欧氏/Lab 色差）并统计各色号所需颗数清单，画布支持网格线与色号开关、高清 PNG 图纸导出。
3. **`mirage-tank`（幻影坦克生成器，`runtime: 'local'`）**：
   - 输入「表图（白底显示）」与「里图（黑底显示）」，纯逻辑像素合成函数 `engine/mirage.ts` 实现无截断亮度映射（将表图映射至高亮区间、里图映射至暗部区间，令每像素满足 `L_top >= L_bottom`，计算 `alpha = 255 - L_top + L_bottom`、`gray = alpha === 0 ? 0 : Math.round((L_bottom * 255) / alpha)`），支持一键切换纯白/纯黑预览背景与无损 PNG 导出。
4. **`text-image`（字符画与长文分享图，`runtime: 'local'`）**：
   - 双模式：**图片转字符画（ASCII Art）**（可调列宽、反色、字符集，一键复制文本或导出 PNG）与 **长文转卡片分享图**（暗房黑 / 瑞士白 / 胶片米白主题、字号与留白调节、自动换行导出高清 PNG）。
5. **`screen-check`（屏幕坏点检测与可校准直尺，`runtime: 'local'`）**：
   - **坏点与色彩检测**：支持纯黑/纯白/纯红/纯绿/纯蓝/灰阶/彩条全屏检测（点击或方向键切换，`Esc` 退出）。
   - **可校准屏幕直尺与量角器**：内置银行卡宽度（`85.6mm`）或滑块校准 CSS `px/mm` 比例，精确渲染厘米/英寸刻度与角度量角器。

### 2. WP-5 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留既有 308 项测试无退化，并新增覆盖：
  - `pdf-toolbox`：`parsePageRanges` 边界解析测试 + 使用 `pdf-lib` 实测合并 2 份合成 PDF / 按范围提取页面 / 校验产出 PDF 页数；
  - `perler-beads`：调色板最近色匹配与颗数统计单测；
  - `mirage-tank`：像素通道数学不变量单测（在白底合成近似表图、在黑底合成近似里图，无 NaN 与越界）；
  - `text-image`：灰度到字符映射与自动换行单测；
  - 5 个新工具路由冒烟测试。
- `npm run build` 0 错误（确认 `pdf-lib` 仅打进 `pdf-toolbox` 独立 chunk，首页主包不膨胀）。

---

## WP-6：Phase 2 下半程 —— 离线速查、数学绘图与趣味益智（10 项）

> 全部纯前端零后端零外部 API，统一复用 `ToolLayout`、暗房光学极简双主题与舒适字号，全部在 `src/registry/tools.ts` 中 `React.lazy` 注册为 `status: 'ready'`。

### 1. 工具清单与核心契约
1. **`periodic-table`（交互式化学元素周期表，`runtime: 'local'`）**：完整 **118 种元素**离线数据（序数、符号、中文名、英文名、原子量、族/周期、分类、电子排布），支持 18 列标准周期表布局（含镧系/锕系）、按分类高亮、关键词搜索与点击详情面板。
2. **`linux-cheat`（Linux & Git 常用命令速查，`runtime: 'local'`）**：内置 ≥ 50 条高频开发运维命令（文件、进程、网络、压缩、权限、Git、Docker），支持分类筛选、关键词即时检索与命令示例一键复制。
3. **`chinese-calendar`（车牌归属地、星座生肖与农历速查，`runtime: 'local'`）**：
   - 中国大陆 31 省市完整车牌代码检索（输入如 `赣A`、`粤B`、`京A`、`苏E` 即时返回归属地与简称）；
   - 日期速查星座、生肖、干支纪年与节气信息。
4. **`function-plot`（2D 数学函数图像绘制器，`runtime: 'local'`）**：
   - **安全递归下降表达式解析器 (`engine/parser.ts`)**：**严禁使用 `eval` / `new Function`！** 支持 `+ - * / ^`、一元负号、隐式括号、函数 `sin/cos/tan/asin/acos/atan/sqrt/abs/ln/log/exp/floor/ceil` 与常量 `pi/e`；
   - 支持多条函数曲线同屏绘制、鼠标拖拽平移与滚轮缩放、重置视图、导出 PNG。
5. **`matrix-calc`（线性代数矩阵计算器，`runtime: 'local'`）**：支持自定义行列（`1×1`～`6×6`）矩阵加减、数乘、乘法、转置、行列式、逆矩阵（高斯-若尔当消元，奇异矩阵明确提示）、秩与迹计算。
6. **`game-2048`（极简 2048，`runtime: 'local'`）**：纯逻辑状态机（左/右/上/下滑动与合并、随机生成、胜负判定、撤回一步）+ 键盘方向键/WASD/触控支持 + `localStorage` 最高分持久化。
7. **`game-sudoku`（数独挑战，`runtime: 'local'`）**：回溯法合法终盘生成与挖空（简单/中等/困难）、候选数笔记、行列宫冲突实时高亮、提示与计时器。
8. **`schulte-grid`（舒尔特方格与反应速度测试，`runtime: 'local'`）**：`3×3`/`4×4`/`5×5` 舒尔特专注力训练计时 + 视觉反应速度毫秒测试（防抢跑判定、5 轮平均成绩与本地最佳记录）。
9. **`pomodoro-timer`（番茄钟与白噪音混音，`runtime: 'local'`）**：专注/短休/长休倒计时、循环统计、Web Audio API 实时合成清脆提示音与白噪音/粉红噪音/布朗噪音（零外部 MP3 依赖，兼容不支持 AudioContext 的环境优雅降级）。
10. **`decision-wheel`（做个决定转盘与随机抽签，`runtime: 'local'`）**：自定义选项物理减速转盘 + 抛硬币 / 多面骰子（D4–D20）/ 区间不重复随机数抽取（全部使用 `crypto.getRandomValues`）。

### 2. WP-6 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留既有全部测试无退化，并新增核心算法单测：
  - `periodic-table`：118 元素完整无缺失与检索测试；
  - `chinese-calendar`：车牌归属地、星座、生肖、干支计算测试；
  - `function-plot`：安全解析器四则/幂/三角/嵌套括号/非法输入报错测试；
  - `matrix-calc`：乘法、转置、行列式、逆矩阵（验证 `A * A^-1 ≈ I`）与奇异矩阵报错测试；
  - `game-2048`：合并规则（如 `[2,2,2,2] → [4,4,0,0]`）、无移动判定；
  - `game-sudoku`：合法终盘校验与冲突检测；
  - 10 个新工具路由冒烟测试。
- `npm run build` 0 错误（全部工具独立代码分割，首页主包保持轻量）。


---

## WP-7：Phase 4 上半程 —— 日常效率与轻量实用工具组（9 项纯前端工具）

> 全部零后端离线运行，统一复用 `ToolLayout`、暗房光学极简双主题、12–13px 舒适字号、`tabular-nums` 与 `FluidSegmented`；有状态工具统一使用 `fengtools:` 前缀键名做安全 `localStorage` 持久化（含 try/catch 与坏 JSON 容错，便于 WP-8 全站备份中心统一扫描）；全部在 `src/registry/tools.ts` 中 `React.lazy` 注册为 `status: 'ready'`。

### 1. 工具清单与核心契约
1. **`habit-tracker`（习惯打卡与年度热力图，`runtime: 'local'`，`featured: true`）**：
   - 支持新建/编辑/归档习惯（名称、图标/色标、每日一键打卡与补签），纯逻辑模块计算当前连胜（current streak）、最长连胜（longest streak）、完成率与近 52 周热力图格子数据；持久化键 `fengtools:habit-tracker`。
2. **`anniversary-days`（纪念日与倒数日，`runtime: 'local'`）**：
   - 支持正数纪念日（已过 N 天）与倒数日（还有 N 天）、每年循环自动计算下一次触发日、置顶排序与分类标签；持久化键 `fengtools:anniversary-days`。
3. **`life-grid`（人生小格，`runtime: 'local'`）**：
   - 输入出生日期与预期寿命（默认 80 岁，可调 50–120），支持按「周（4160 格）」与「月（960 格）」双视图渲染已度过/剩余人生进度与里程碑百分比统计。
4. **`flip-clock`（全屏翻页时钟，`runtime: 'local'`，`featured: true`）**：
   - 极简暗房翻页时钟（12/24 小时制、显示秒与日期、主题配色、全屏显示，且兼容环境安全降级）。
5. **`led-marquee`（手持弹幕 / 应援灯牌，`runtime: 'local'`）**：
   - 自定义滚动文字、字号、速度、文字/背景色、LED 点阵纹理开关与全屏纯净播放（点击屏幕显隐控制条）。
6. **`metronome`（专业节拍器，`runtime: 'local'`）**：
   - `30–240 BPM` 调节 + Tap Tempo 点击测速（纯函数计算最近点击间隔平均 BPM）、拍号（`2/4`、`3/4`、`4/4`、`6/8`）、强弱拍区分、Web Audio API 精准节拍音合成与视觉节拍灯（无 AudioContext 时优雅降级）。
7. **`sleep-cycle`（睡眠周期与呼吸训练，`runtime: 'local'`）**：
   - 基于 90 分钟睡眠周期 + 可调入睡耗时（默认 15 分钟），支持「现在睡几点醒」与「几点起应该几点睡」双向推荐（4/5/6 周期标注最佳方案）；内置 4-7-8 / Box Breathing 引导呼吸节拍动画。
8. **`parking-card`（临时挪车立牌生成，`runtime: 'local'`）**：
   - 输入手机号、车牌号、礼貌标语，提供 3 套高审美立牌风格（暗黑轻奢 / 瑞士极简白 / 温馨警示黄），Canvas 实时生成高清 PNG 下载与一键打印。
9. **`scoreboard-light`（比赛记分牌与屏幕补光灯，`runtime: 'local'`）**：
   - 双模式切换（`FluidSegmented`）：**多队记分牌**（自定义队名/色标、+1/+2/+3/-1、局数/撤销/重置与全屏）+ **屏幕自拍补光灯**（色温 2700K–6500K 与自定义柔光色、亮度调节、全屏纯净补光）。

### 2. WP-7 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留既有 459 项测试全绿，并新增核心算法与路由冒烟单测：
  - `habit-tracker`：连胜计算（含跨月/跨年、今天未打卡但昨天已打卡的容错）与 52 周热力图生成；
  - `anniversary-days`：正数/倒数/每年循环天数精确计算（含闰年 2 月 29 日边界）；
  - `life-grid`：周/月网格数量与已度过百分比边界；
  - `metronome`：Tap Tempo BPM 计算与越界夹紧；
  - `sleep-cycle`：跨午夜双向睡眠时刻推算；
  - 9 个新工具路由冒烟测试。
- `npm run build` 0 错误（全部工具独立代码分割，首页主包保持轻量）。

---

## WP-8：Phase 4 下半程 —— 轻记账、理财/健康/时间计算、全站备份中心与 PWA 离线（5 项 + PWA）

> 全部纯前端零后端，统一复用 `ToolLayout`、暗房光学极简双主题与舒适字号；全部注册为 `status: 'ready'` 与 `React.lazy` 独立分包。

### 1. 工具清单与核心契约
1. **`mini-ledger`（极简轻记账，`runtime: 'local'`，`featured: true`）**：
   - 收支记账（收入/支出、分类、金额、日期、备注）、按月筛选、月度预算与剩余进度条、分类汇总排行、一键导出 UTF-8 BOM CSV（Excel 打开不乱码）；持久化键 `fengtools:mini-ledger`。
2. **`finance-calc`（理财复利、分期真实年化 APR 与比价/电费，`runtime: 'local'`）**：
   - 3 模式切换（`FluidSegmented`）：
     - **复利与定投收益**：一次性本金 + 每月定投 + 年化收益率 + 年限，计算期末总额、投入本金与总收益及逐年明细；
     - **分期真实年化 APR（IRR 反推）**：输入借款总额、每期还款额、期数，使用牛顿迭代 / 二分法高精度反推月利率并换算名义年化与有效年化利率；
     - **比价与电费估算**：多规格商品单价性价比自动标出最划算项 + 电器功率/时长/电价估算日/月/年电费。
3. **`bmi-bmr`（BMI、基础代谢 BMR 与每日热量测算，`runtime: 'local'`）**：
   - Mifflin-St Jeor 公式计算 BMR、按 5 档活动系数计算 TDEE、中国标准与 WHO 标准 BMI 分级与理想体重区间。
4. **`date-diff`（日期间隔、工作日推算与时间戳转换，`runtime: 'local'`）**：
   - 两日期精确相隔总天数/周数/工作日（排除周六日）、日期加减 N 天/工作日推算、Unix 秒/毫秒时间戳 ↔ ISO-8601/本地时间双向转换。
5. **`data-backup`（全站数据备份与恢复中心，`runtime: 'local'`）**：
   - 扫描并汇总 FengTools 全部本地持久化数据（主题/收藏/最近使用、习惯打卡、纪念日、轻记账、游戏最高分等），生成带 `schemaVersion`、`exportedAt` 的标准 JSON 备份文件并一键下载；
   - 支持拖放/点选备份 JSON 预览各模块条目数，选择「合并」或「覆盖」安全恢复，并支持按模块单独清空（含二次确认防误删）。
6. **PWA 离线增强**：
   - 完善 `public/manifest.webmanifest`（补全名称、short_name、theme_color、background_color、icons）；
   - 新增轻量 `public/sw.js`（仅缓存同源静态构建产物，采用 Network-First 对 HTML、Stale-While-Revalidate 对静态资源，不拦截 API/非 GET 请求），在 `src/main.tsx` 中仅于生产构建（`import.meta.env.PROD`）且支持 `serviceWorker` 时静默注册，不影响开发热更新与 Vitest 测试。

### 2. WP-8 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留既有全部测试无退化，并新增核心算法单测：
  - `mini-ledger`：月度汇总、分类统计、预算结余与 CSV 转义（含逗号/引号/换行）测试；
  - `finance-calc`：复利定投精度、分期 IRR/APR 已知案例反推精度（误差 < 0.01%）、比价与电费测试；
  - `bmi-bmr`：Mifflin-St Jeor 男女 BMR/TDEE 与 BMI 分级边界测试；
  - `date-diff`：跨闰年日期差、工作日计数、秒/毫秒时间戳互转测试；
  - `data-backup`：备份 JSON 序列化/反序列化、坏格式拦截、覆盖与合并恢复策略测试；
  - 5 个新工具路由冒烟测试。
- `npm run build` 0 错误（全部工具独立分包，首页主包保持轻量）。


---

## WP-9：首页信息架构与高审美 Bento + 分区目录重构

> 彻底解决 47+ 工具平铺在大网格中难以区分、寻找成本高的问题，全面贯彻 `ui-design-aesthetics.md`（暗房光学极简 × 瑞士高光编辑风、1px Rim Light、动态压暗玻璃、`FluidSegmented` 弹簧液态胶囊、`usePointerGlow` 微光联结）。

### 1. 首页信息架构升级 (`src/app/HomePage.tsx`, `src/app/ToolCard.tsx`, `src/app/HomeSidebar.tsx`)
1. **紧凑首屏 + 旗舰 Bento 展柜**（取代原巨型空白 Hero）：
   - 左侧：极简标题 + **内嵌实时搜索输入框**（输入即时过滤全站工具，也可点击/按 `⌘K` 打开命令面板）+ 热门场景快捷词胶囊（如 `EXIF 水印`、`PDF`、`压缩`、`房贷`、`2048`、`记账`）。
   - 右侧 Bento 展柜：
     - 主位卡：旗舰「EXIF 摄影外框水印」精装入口（带暗房微缩视觉徽记 + 跟手微光）；
     - 辅位卡 1：**「手气不错 · 发现有趣」**（从标记为趣味/创意的工具池如幻影坦克、拼豆、2048、数独、舒尔特、决定转盘、人生小格、手持弹幕中用 `crypto.getRandomValues` 随机直达一项）；
     - 辅位卡 2：**「离线就绪 · 数据备份」**（展示已上线工具总数、纯本地零上传宣言，点击直达 `/tool/data-backup`）。
2. **左侧粘性目录导航 (`HomeSidebar.tsx`)**：
   - 桌面端（`lg+`）主体采用 `lg:grid-cols-[220px_minmax(0,1fr)]`：左侧粘性目录包含：
     - **快捷视角**：`全部（按分类分节）`、`精选推荐`、`有趣好玩`、`我的收藏`（有值时）、`最近使用`（有值时）；
     - **8 大领域分类**：带 Lucide 图标与实时已上线数量角标，点击聚焦该分类或平滑滚动到对应分区。
   - 移动端自动收敛为顶部紧凑横向可滚动胶囊条。
3. **按 8 大领域分节展示 + 视图密度切换（彻底告别 47 张卡混排平铺！）**：
   - 在默认「全部」视角且无搜索词时，**严禁把全部工具混排成一个平铺大网格**——必须按 **8 大分类分节渲染**，每个分节具备清晰标题、领域图标、一句话简介、工具计数角标与充足的节间留白；
   - 提供 `FluidSegmented` 视图切换：**「卡片」**（精炼紧凑的 3 列卡片，去除冗余空白高度，带 `usePointerGlow` 局部跟手微光与 1px Rim Light）与 **「紧凑列表」**（高密度双列/三列单行条目，1 屏可扫 24+ 工具）；
   - 在 `ToolMeta` 中新增可选 `tags?: ('fun' | 'popular' | 'new')[]`（或 `fun?: boolean`），为趣味创意工具打标，支撑「有趣好玩」快捷聚合与「手气不错」随机发现。
   - 保持现有 `smoke.test.tsx` 全部核心断言兼容（首页 Hero、分类筛选、`Cmd+K`、收藏、最近使用）。

### 2. WP-9 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留既有 605 项测试全绿，新增单测覆盖首页分类分节渲染、实时搜索过滤、视图密度切换与「有趣好玩」筛选。
- `npm run build` 0 错误。

---

## WP-10：AI 创意与识图工坊（纯前端 BYOK + 一键智谱免费档预设，不接入百炼）

> 基于对话 `5cd9db95` 调研结论：**严禁接入阿里云百炼**；采用纯前端 BYOK（浏览器直连 OpenAI 兼容接口，不经作者服务器、零运维成本），内置**智谱 BigModel 免费档**一键预设（`GLM-4.7-Flash` 文本 / `GLM-4.6V-Flash` 识图，国内直连、限速不限量）以及本地 Ollama / 自定义 OpenAI 兼容端点。

### 1. 纯前端 AI 通用底座 (`src/shared/ai/`)
- **`src/shared/ai/providers.ts`**：内置预设配置（严禁硬编码任何真实密钥！）：
  - `zhipu-free-text`：智谱 BigModel 免费文本（`https://open.bigmodel.cn/api/paas/v4`，模型 `glm-4.7-flash`）
  - `zhipu-free-vision`：智谱 BigModel 免费识图（`https://open.bigmodel.cn/api/paas/v4`，模型 `glm-4.6v-flash`）
  - `ollama-local`：本地 Ollama（`http://localhost:11434/v1`，免 Key）
  - `custom`：任意自定义 OpenAI 兼容 Base URL + Model + API Key
- **`src/shared/ai/client.ts`**：纯客户端 OpenAI Chat Completions 封装，支持普通调用与 **SSE 流式输出（`stream: true` + `AbortSignal` 取消）**，清晰处理 401/429/CORS/网络错误提示；支持将图片转 `data:image/jpeg;base64,...` 组装为标准 `image_url` 多模态消息。
- **隐私与备份隔离红线**：
  - AI 配置（含用户自带 API Key）存放在独立键 `fengtools:ai-secret-config`；
  - 必须更新 `src/tools/data-backup/engine/backup.ts`，**显式排除 `fengtools:ai-secret-config` 不被纳入全站备份导出**，防止用户分享备份文件时意外泄露个人 API Key！

### 2. 2 项 AI 工具（注册为 `runtime: 'edge'`, `status: 'ready'`, `React.lazy`）
1. **`ai-ocr`（AI 识图 OCR 与表格提取）**：
   - 拖放或 `Ctrl+V` 粘贴截图/文档/票据/表格图片，支持 3 种提取模式（`纯文本 OCR` / `表格转 Markdown` / `结构化 JSON`），默认引导使用智谱免费 `GLM-4.6V-Flash`，支持流式输出、中断、一键复制与 `.md`/`.txt` 下载；
   - 未配置 Key 时在右侧展示清晰的「1 分钟免费获取智谱 Key」内联配置卡片（含一键切换预设、测试连接）。
2. **`ai-writer`（AI 文本工坊：翻译 / 摘要 / 藏头诗与对联 / 正则生成）**：
   - `FluidSegmented` 4 模式切换：多语种翻译、长文核心摘要、AI 藏头诗与对联、自然语言生成正则表达式（可一键复制测试）；默认引导使用智谱免费 `GLM-4.7-Flash`，支持流式输出与中断。

### 3. WP-10 验收标准
- `npx tsc --noEmit` 0 错误。
- `npm run test` 全绿（0 失败、0 跳过），保留既有全部测试全绿，新增覆盖：
  - `src/shared/ai/client.ts`：请求体构建（文本 & 多模态 `image_url`）、SSE 流式 chunk 解析（含分片跨包与 `[DONE]`）、401/429 错误语义化；
  - `backup.ts` 安全红线测试：确认 `fengtools:ai-secret-config` **绝对不会**出现在 `listFengToolsKeys` / `createBackup` 导出结果中；
  - `ai-ocr` 与 `ai-writer` 路由冒烟测试。
- `npm run build` 0 错误（严禁包含任何硬编码真实 Key 或百炼引用）。


---

## WP-11：边缘联网实用模块与用户留言板（天气 / 汇率 / 近期热闻 / 防敏感留言板 + Cloudflare Pages Functions & D1 + stats 打点）

> 为 `tools.ncxiaofeng.top` 补齐 4 个高频联网与互动模块，采用 **Cloudflare Pages Functions (`functions/api/*`) + D1 (`DB`)** 零运维边缘架构（纯客户端优雅降级与本地开发兜底），并接入 `https://stats.ncxiaofeng.top/t.js` 全站无 Cookie 流量统计。

### 1. 边缘后端与 D1 数据库 (`functions/`, `migrations/`, `wrangler.toml`)
- **`wrangler.toml`**：配置 Pages 项目名 `ncxiaofeng-tools`、`pages_build_output_dir = "dist"` 与 `[[d1_databases]]` 绑定 `DB`（`database_name = "ncxiaofeng-tools-db"`，`database_id` 预留占位待部署时填入）。
- **`migrations/0001_guestbook.sql`**：建表 `guestbook_messages`（`id INTEGER PRIMARY KEY AUTOINCREMENT`、`nickname TEXT NOT NULL`、`category TEXT NOT NULL`、`content TEXT NOT NULL`、`ip_hash TEXT NOT NULL`、`created_at INTEGER NOT NULL`）与索引 `idx_guestbook_created_at`、`idx_guestbook_ip_created`。
- **`functions/lib/moderation.ts`（防敏感与内容安全核心纯函数模块，可脱离 Cloudflare 运行时单测！）**：
  - `normalizeForModeration(text: string): string`：清除零宽字符（`\u200B-\u200F\uFEFF`）、控制字符、NFKC 全半角归一化、去干扰标点与多余空白，防止拆字/插符号绕过；
  - `moderateContent(nickname: string, content: string): { ok: boolean; reason?: string }`：
    - 校验昵称（1–20 字）、留言内容（2–300 字）；
    - 剥离潜在 HTML/Script 标签并拦截明显 XSS 载荷（`<script`、`javascript:`、`onerror=` 等）；
    - 拦截常见违规敏感词（政治违禁、色情低俗、赌博诈骗、违禁品、恶意引流广告/外链刷屏等），命中返回 `{ ok: false, reason: '内容包含不适宜发布的信息，请调整后再试' }`（HTTP 400）；
    - 拦截超密外链/微信号引流刷屏（如单条含 2 个以上 URL）。
  - `sanitizeText(text: string): string`：去除首尾空白、折叠异常连续换行、剥离控制字符。
- **4 个 Pages Functions 边缘接口 (`functions/api/*.ts`)**：
  1. **`GET /api/weather?city=<城市名>`**：调用免费免 Key 的 Open-Meteo Geocoding API（`language=zh`）与 Forecast API（当前温度、体感、湿度、风速、天气码 WMO、未来 24 小时与 7 天预报），设置 `Cache-Control: public, max-age=600`；支持经纬度直查（`lat`/`lon`）。
  2. **`GET /api/rates?base=CNY`**：调用免费免 Key 公开汇率源（`https://open.er-api.com/v6/latest/{base}`，并带 Frankfurter 兜底），设置 `Cache-Control: public, max-age=3600`，返回标准 JSON（`base`, `updatedAt`, `rates`）。
  3. **`GET /api/news?channel=tech|dev|zh`**：聚合公开免 Key 资讯源（如 Hacker News Top Stories、V2EX Hot Topics、少数派/36Kr RSS 解析），多源容错（单源超时 5s 不拖垮整体），设置 `Cache-Control: public, max-age=600`，返回统一结构 `{ channel, updatedAt, items: [{ id, title, url, source, score?, publishedAt? }] }`。
  4. **`GET / POST /api/guestbook`**：
     - `GET`：按 `created_at DESC` 分页返回留言列表（`page`, `pageSize <= 50`），**绝不返回 `ip_hash`**；
     - `POST`：校验蜜罐字段（非空静默拦截或 400）、运行 `moderateContent(nickname, content)`、使用 Web Crypto `SHA-256(ip + salt)` 计算 `ip_hash`（不存明文 IP）、检查同 `ip_hash` 近 60 秒内发帖数（≥ 2 条返回 HTTP 429 提示“发得太快啦，请稍后再试”），通过后写入 D1 并返回 HTTP 201 与新留言记录；若未绑定 `env.DB`（例如纯本地 `vite dev`）返回清晰的 503 提示而非未捕获异常。

### 2. 4 项前端工具页面（注册入 `src/registry/tools.ts`, `runtime: 'edge'`, `status: 'ready'`, `React.lazy`）
1. **`weather-query`（实时天气与 7 日预报，`category: 'query'`，`featured: true`）**：支持中文城市搜索与常用城市快捷胶囊（北京/上海/广州/深圳/杭州/成都/南昌/东京）、WMO 天气图标与中文描述映射、当前实况大卡、逐小时温度趋势条与 7 天预报列表；本地 `vite dev` 无 `/api/weather` 时支持自动直连 Open-Meteo（浏览器原生 CORS 友好）无缝可用！
2. **`currency-exchange`（实时汇率换算，`category: 'calc'`）**：支持 CNY/USD/EUR/JPY/GBP/HKD/KRW/AUD/CAD/SGD/TWD/CHF/THB 等主流币种双向即时换算 + 多币种基准对照表 + 汇率更新时间展示；本地 `vite dev` 无 `/api/rates` 时支持优雅回退直连公开接口。
3. **`hot-news`（近期热闻聚合，`category: 'query'`，`tags: ['popular']`）**：`FluidSegmented` 频道切换（`科技热点` / `开发者社区` / `综合精选`）、一键刷新、关键词本地过滤、外链安全新窗口打开（`rel="noopener noreferrer"`）。
4. **`guestbook`（留言板与新工具许愿池，`category: 'daily'`，`tags: ['fun']`）**：支持按分类筛选（`全部` / `许愿新工具` / `Bug 反馈` / `随便聊聊`）、发表留言表单（含字数实时计数 `0/300`、隐藏蜜罐字段、防敏感拦截清晰反馈、提交成功后即时刷新列表）、分页加载与纯文本安全渲染（严禁 `dangerouslySetInnerHTML`）。
5. **全站流量打点接入**：在 `index.html` `<head>` 中加入 `<script defer src="https://stats.ncxiaofeng.top/t.js"></script>`（与 `ncxiaofeng-home` 保持一致）。

### 3. WP-11 验收标准
- `npx tsc --noEmit` 0 错误（含 `functions/` 类型检查或无类型冲突）。
- `npm run test` 全绿（0 失败、0 跳过），保留既有 644 项测试全绿，并新增硬核单测覆盖：
  - `functions/lib/moderation.ts`：零宽字符/全角符号绕过归一化、敏感词拦截、XSS 标签拦截、外链刷屏拦截、字数边界与正常中文留言放行；
  - 天气 WMO 天气码映射与数据格式化、汇率交叉换算精度、热闻 RSS/JSON 归一化解析；
  - 4 个新工具路由冒烟测试。
- `npm run build` 0 错误（全部 53 项工具独立代码分割）。
