# 小枫工具箱 · FengTools (`ncxiaofeng-tools`)

> 数据不出浏览器、即开即用、原画质无损的现代 Web 全能工具站（部署域：`tools.ncxiaofeng.top`）。

## 项目文档

- [架构与视觉设计规范](docs/ARCHITECTURE.md)
- [Phase 1（WP-1 底座 + WP-2 旗舰 EXIF 水印）产品规格](docs/SPEC.md)

## 技术栈与包管理

- **包管理器**：`npm`（Node.js v24+）
- **核心栈**：React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + React Router v7 + Zustand + Lucide Icons + Vitest
- **托管架构**：Cloudflare Pages（静态构建产物 `dist/`）+ `public/_headers` 局部 COOP/COEP 策略

## 开发命令（WP-1 建成后生效）

```bash
npm install
npm run dev
npm run test
npm run build
```
