import { describe, expect, it } from 'vitest';
import { computeVerticalLines, drawFrame, SANS } from './draw';
import { computeFrameLayout } from './geometry';
import type { DisplayFields, LoadedLogo } from './types';

interface MockGradient {
  kind: 'radial' | 'linear';
  stops: [number, string][];
}

type Paint = string | MockGradient;

interface FillTextCall {
  text: string;
  x: number;
  y: number;
  font: string;
  fillStyle: Paint;
  textAlign: CanvasTextAlign;
  shadowColor: string;
  shadowBlur: number;
}

interface DrawImageCall {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface StrokeLineCall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lineWidth: number;
  strokeStyle: Paint;
}

interface PathBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface PathCall {
  kind: 'fill' | 'stroke';
  bounds: PathBounds;
  fillStyle: Paint;
  strokeStyle: Paint;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  lineWidth: number;
}

interface FillRectCall {
  x: number;
  y: number;
  width: number;
  height: number;
  fillStyle: Paint;
}

interface MockContext {
  calls: FillTextCall[];
  drawImageCalls: DrawImageCall[];
  strokeLines: StrokeLineCall[];
  pathCalls: PathCall[];
  fillRects: FillRectCall[];
  gradients: MockGradient[];
  filterLog: string[];
  font: string;
  fillStyle: Paint;
  strokeStyle: Paint;
  lineWidth: number;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  measureText: (text: string) => { width: number };
  fillText: (text: string, x: number, y: number) => void;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) => void;
  closePath: () => void;
  fill: () => void;
  stroke: () => void;
  drawImage: (...args: unknown[]) => void;
  createRadialGradient: (...args: number[]) => { addColorStop: (offset: number, color: string) => void };
  createLinearGradient: (...args: number[]) => { addColorStop: (offset: number, color: string) => void };
  save: () => void;
  restore: () => void;
  clip: () => void;
  filter?: string;
}

function createMockContext(): MockContext {
  let points: [number, number][] = [];
  const gradient = (kind: 'radial' | 'linear') => {
    const g: MockGradient = { kind, stops: [] };
    ctx.gradients.push(g);
    return { addColorStop: (offset: number, color: string) => g.stops.push([offset, color]) };
  };
  const bounds = (): PathBounds => {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    };
  };
  const ctx: MockContext = {
    calls: [],
    drawImageCalls: [],
    strokeLines: [],
    pathCalls: [],
    fillRects: [],
    gradients: [],
    filterLog: [],
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    textBaseline: 'alphabetic',
    textAlign: 'start',
    measureText(text: string) {
      const size = Number(ctx.font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? 12);
      const units = Array.from(text).reduce((sum, char) => sum + (char === ' ' ? 0.3 : 0.55), 0);
      return { width: units * size };
    },
    fillText(text, x, y) {
      ctx.calls.push({
        text,
        x,
        y,
        font: ctx.font,
        fillStyle: ctx.fillStyle,
        textAlign: ctx.textAlign,
        shadowColor: ctx.shadowColor,
        shadowBlur: ctx.shadowBlur,
      });
    },
    fillRect(x, y, width, height) {
      ctx.fillRects.push({ x, y, width, height, fillStyle: ctx.fillStyle });
    },
    beginPath() {
      points = [];
    },
    moveTo(x, y) {
      points.push([x, y]);
      ctx.strokeLines.push({ x1: x, y1: y, x2: x, y2: y, lineWidth: ctx.lineWidth, strokeStyle: ctx.strokeStyle });
    },
    lineTo(x, y) {
      points.push([x, y]);
      const last = ctx.strokeLines[ctx.strokeLines.length - 1];
      if (last) last.x2 = x;
      if (last) last.y2 = y;
    },
    quadraticCurveTo(_cpx, _cpy, x, y) {
      points.push([x, y]);
    },
    closePath() {},
    fill() {
      ctx.pathCalls.push({
        kind: 'fill',
        bounds: bounds(),
        fillStyle: ctx.fillStyle,
        strokeStyle: ctx.strokeStyle,
        shadowColor: ctx.shadowColor,
        shadowBlur: ctx.shadowBlur,
        shadowOffsetY: ctx.shadowOffsetY,
        lineWidth: ctx.lineWidth,
      });
    },
    stroke() {
      ctx.pathCalls.push({
        kind: 'stroke',
        bounds: bounds(),
        fillStyle: ctx.fillStyle,
        strokeStyle: ctx.strokeStyle,
        shadowColor: ctx.shadowColor,
        shadowBlur: ctx.shadowBlur,
        shadowOffsetY: ctx.shadowOffsetY,
        lineWidth: ctx.lineWidth,
      });
    },
    drawImage(...args: unknown[]) {
      // drawImage(source, x, y, width, height)
      ctx.drawImageCalls.push({
        x: Number(args[1]),
        y: Number(args[2]),
        width: Number(args[3]),
        height: Number(args[4]),
      });
    },
    createRadialGradient: () => gradient('radial'),
    createLinearGradient: () => gradient('linear'),
    save() {},
    restore() {},
    clip() {},
  };
  let currentFilter = 'none';
  Object.defineProperty(ctx, 'filter', {
    get: () => currentFilter,
    set: (value: string) => {
      currentFilter = value;
      ctx.filterLog.push(value);
    },
  });
  return ctx;
}

const fields: DisplayFields = {
  modelLine: 'NIKON D5100',
  paramsLine: '315mm  f/9.5  1/180s  ISO100',
  lensLine: '',
  dateLine: '2023.01.08 00:05:55',
  signature: '',
  location: '',
  brand: 'NIKON',
  rawMake: 'NIKON CORPORATION',
};

const logo: LoadedLogo = {
  source: {} as CanvasImageSource,
  width: 200,
  height: 100,
  aspectRatio: 2,
};

describe('WP-2.3 computeVerticalLines 单行 / 双行严格垂直居中', () => {
  it('双行文本块几何中心精确等于 centerY', () => {
    const centerY = 3187.5;
    const topSize = 90;
    const bottomSize = 60;
    const lineGap = 24;
    const result = computeVerticalLines(centerY, true, true, topSize, bottomSize, lineGap);

    expect(result.blockHeight).toBe(topSize + lineGap + bottomSize);
    expect(result.topY).toBe(centerY - result.blockHeight / 2 + topSize / 2);
    expect(result.bottomY).toBe(centerY + result.blockHeight / 2 - bottomSize / 2);
    const blockTop = result.topY - topSize / 2;
    const blockBottom = result.bottomY + bottomSize / 2;
    expect((blockTop + blockBottom) / 2).toBe(centerY);
  });

  it('仅单行或无行时，该行中心（或空块）精确等于 centerY', () => {
    const centerY = 1420.25;
    const onlyTop = computeVerticalLines(centerY, true, false, 72, 57, 24);
    expect(onlyTop).toEqual({ topY: centerY, bottomY: centerY, blockHeight: 72 });

    const onlyBottom = computeVerticalLines(centerY, false, true, 72, 57, 24);
    expect(onlyBottom).toEqual({ topY: centerY, bottomY: centerY, blockHeight: 57 });

    const empty = computeVerticalLines(centerY, false, false, 72, 57, 24);
    expect(empty).toEqual({ topY: centerY, bottomY: centerY, blockHeight: 0 });
  });
});

describe('WP-2.2 pro-bar-dark 黄金三段式右侧左对齐排版', () => {
  it('右侧参数与日期以左对齐从同一起点绘制，竖线紧贴左缘且无 MONO 字体', () => {
    const origW = 4000;
    const shortEdge = 3000;
    const layout = computeFrameLayout('pro-bar-dark', origW, shortEdge);
    const ctx = createMockContext();
    drawFrame(ctx as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, layout, {
      fields,
      logo,
      showLogo: true,
      logoColor: '#ffffff',
    });

    // 原图严格 1:1 贴图，零重采样
    expect(ctx.drawImageCalls[0]).toEqual({
      x: layout.imageX,
      y: layout.imageY,
      width: origW,
      height: shortEdge,
    });

    const barTop = layout.imageY + layout.imageH;
    const barH = layout.padBottom;
    const barMidY = barTop + barH / 2;
    const lineGap = Math.max(4, Math.round(shortEdge * 0.008));
    const rightLines = computeVerticalLines(
      barMidY, true, true, layout.paramFontSize, layout.dateFontSize, lineGap,
    );
    const leftLines = computeVerticalLines(
      barMidY, true, true, layout.titleFontSize, layout.subFontSize, lineGap,
    );
    const inset = Math.round(shortEdge * 0.028);
    const gap = Math.round(shortEdge * 0.016);
    const params = fields.paramsLine.replace(/\s+/g, ' ');
    const measureWidth = (text: string, size: number) =>
      Array.from(text).reduce((sum, char) => sum + (char === ' ' ? 0.3 : 0.55), 0) * size;
    const rightBlockW = Math.max(
      measureWidth(params, layout.paramFontSize),
      measureWidth(fields.dateLine, layout.dateFontSize),
    );
    const rightTextX = layout.outW - inset - rightBlockW;

    const paramsCall = ctx.calls.find((call) => call.text === params);
    const dateCall = ctx.calls.find((call) => call.text === fields.dateLine);
    expect(paramsCall).toBeDefined();
    expect(dateCall).toBeDefined();
    expect(paramsCall!.textAlign).toBe('left');
    expect(dateCall!.textAlign).toBe('left');
    expect(paramsCall!.x).toBeCloseTo(rightTextX, 5);
    expect(dateCall!.x).toBeCloseTo(rightTextX, 5);
    expect(paramsCall!.y).toBeCloseTo(rightLines.topY, 5);
    expect(dateCall!.y).toBeCloseTo(rightLines.bottomY, 5);
    expect((rightLines.topY - layout.paramFontSize / 2 + rightLines.bottomY + layout.dateFontSize / 2) / 2).toBe(barMidY);

    // 全部使用现代无衬线体，主行 500 / 副行 400，绝不出现 monospace
    for (const call of ctx.calls) {
      expect(call.font).not.toMatch(/monospace|mono/i);
    }
    expect(paramsCall!.font).toBe(`500 ${layout.paramFontSize}px ${SANS}`);
    expect(dateCall!.font).toBe(`400 ${layout.dateFontSize}px ${SANS}`);
    expect(dateCall!.fillStyle).toBe('rgba(255,255,255,0.75)');

    const mainCall = ctx.calls.find((call) => call.text === fields.modelLine);
    const subCall = ctx.calls.find((call) => call.text === fields.rawMake);
    expect(mainCall!.font).toBe(`500 ${layout.titleFontSize}px ${SANS}`);
    expect(subCall!.font).toBe(`400 ${layout.subFontSize}px ${SANS}`);
    expect(subCall!.fillStyle).toBe('rgba(255,255,255,0.78)');
    expect(mainCall!.x).toBe(inset);
    expect(subCall!.x).toBe(inset);
    expect(mainCall!.y).toBeCloseTo(leftLines.topY, 5);
    expect(subCall!.y).toBeCloseTo(leftLines.bottomY, 5);

    // 竖线上下对称于 barMidY，高度贴合右侧内容 / 底栏比例
    const dividerHalf = Math.min(
      barH * 0.38,
      Math.max(barH * 0.28, rightLines.blockHeight / 2 + lineGap / 2),
    );
    const divider = ctx.strokeLines.find((line) => Math.abs(line.x1 - (rightTextX - gap)) < 0.01);
    expect(divider).toBeDefined();
    expect(divider!.y1).toBeCloseTo(barMidY - dividerHalf, 5);
    expect(divider!.y2).toBeCloseTo(barMidY + dividerHalf, 5);
    expect((divider!.y1 + divider!.y2) / 2).toBeCloseTo(barMidY, 5);
    expect(divider!.lineWidth).toBeGreaterThanOrEqual(1.5);
    expect(divider!.strokeStyle).toBe('rgba(255,255,255,0.55)');

    // 官方标放在竖线左侧 gap 处，中心严格为 barMidY，高度受 barH * 0.54 约束
    const logoMaxH = Math.round(barH * 0.54);
    const logoMaxW = Math.round(shortEdge * 0.16);
    const logoW = Math.min(logoMaxH * logo.aspectRatio, logoMaxW);
    const logoX = rightTextX - gap - gap - logoW;
    expect(ctx.drawImageCalls[1]?.width).toBe(logoW);
    expect(ctx.drawImageCalls[1]?.height).toBe(logoW / logo.aspectRatio);
    expect(ctx.drawImageCalls[1]?.x).toBeCloseTo(logoX, 5);
    expect(ctx.drawImageCalls[1]?.y).toBeCloseTo(barMidY - (logoW / logo.aspectRatio) / 2, 5);
    expect(logoX).toBeGreaterThan(inset);
  });
});

describe('WP-2.3 单行 / 双行底栏严格垂直居中', () => {
  it('pro-bar-dark 关闭日期仅剩单行参数时，该行 fillText 的 y 严格等于底栏中线 barMidY', () => {
    const shortEdge = 3000;
    const layout = computeFrameLayout('pro-bar-dark', 4000, shortEdge);
    const ctx = createMockContext();
    drawFrame(ctx as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, layout, {
      fields: { ...fields, dateLine: '' },
      logo,
      showLogo: true,
      logoColor: '#ffffff',
    });

    const barTop = layout.imageY + layout.imageH;
    const barMidY = barTop + layout.padBottom / 2;
    const params = fields.paramsLine.replace(/\s+/g, ' ');
    const paramsCall = ctx.calls.find((call) => call.text === params);
    expect(paramsCall).toBeDefined();
    expect(paramsCall!.y).toBe(barMidY);
    expect(ctx.calls.some((call) => call.text === fields.dateLine)).toBe(false);

    // 左侧双行仍以 barMidY 居中；竖线与官方标对称于 barMidY
    const lineGap = Math.max(4, Math.round(shortEdge * 0.008));
    const leftLines = computeVerticalLines(
      barMidY, true, true, layout.titleFontSize, layout.subFontSize, lineGap,
    );
    expect(ctx.calls.find((call) => call.text === fields.modelLine)!.y).toBe(leftLines.topY);
    expect(ctx.calls.find((call) => call.text === fields.rawMake)!.y).toBe(leftLines.bottomY);

    const divider = ctx.strokeLines.find((line) => line.strokeStyle === 'rgba(255,255,255,0.55)');
    expect(divider).toBeDefined();
    expect((divider!.y1 + divider!.y2) / 2).toBe(barMidY);
    const logoCall = ctx.drawImageCalls[1];
    expect(logoCall.y + logoCall.height / 2).toBeCloseTo(barMidY, 5);
  });

  it('classic-white 顶部细线下方区域中线为 barMidY，左右单行均严格居中', () => {
    const shortEdge = 3000;
    const layout = computeFrameLayout('classic-white', 4000, shortEdge);
    const ctx = createMockContext();
    drawFrame(ctx as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, layout, {
      fields: { ...fields, dateLine: '', lensLine: '', rawMake: '', brand: '' },
      logo: null,
      showLogo: false,
      logoColor: '#ffffff',
    });

    const barTop = layout.imageY + layout.imageH;
    const barH = layout.padBottom;
    const topRuleY = barTop + barH * 0.16;
    const barMidY = (topRuleY + barTop + barH) / 2;
    const params = fields.paramsLine.replace(/\s+/g, ' ');

    expect(ctx.calls.find((call) => call.text === fields.modelLine)!.y).toBe(barMidY);
    expect(ctx.calls.find((call) => call.text === params)!.y).toBe(barMidY);
  });
});

describe('WP-2.3 glass-float 毛玻璃悬浮卡片（无底部黑胶囊）', () => {
  it('通透模糊背景 + 暗角 + 1:1 悬浮圆角原图 + 底部双行白字，无任何胶囊底框', () => {
    const origW = 4000;
    const shortEdge = 3000;
    const layout = computeFrameLayout('glass-float', origW, shortEdge);
    const ctx = createMockContext();
    drawFrame(ctx as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, layout, {
      fields,
      logo: null,
      showLogo: false,
      logoColor: '#ffffff',
    });

    // 原图严格 1:1 零重采样，且带柔和立体阴影与 1px 高光描边
    expect(ctx.drawImageCalls).toContainEqual({
      x: layout.imageX,
      y: layout.imageY,
      width: origW,
      height: shortEdge,
    });
    const shadowFill = ctx.pathCalls.find((path) => path.kind === 'fill' && path.shadowBlur > 0);
    expect(shadowFill).toBeDefined();
    expect(shadowFill!.shadowColor).toBe('rgba(0,0,0,0.52)');
    expect(shadowFill!.shadowBlur).toBe(Math.round(shortEdge * 0.045));
    expect(shadowFill!.shadowOffsetY).toBe(Math.round(shortEdge * 0.014));
    expect(ctx.pathCalls.some((path) => path.kind === 'stroke' && path.strokeStyle === 'rgba(255,255,255,0.16)' && path.lineWidth === 1)).toBe(true);

    // 背景强模糊但保持通透亮度，四周暗角与底部渐暗平滑过渡
    expect(ctx.filterLog).toContain(`blur(${Math.round(shortEdge * 0.055)}px) brightness(0.88) saturate(1.12)`);
    expect(ctx.filterLog[ctx.filterLog.length - 1]).toBe('none');
    expect(ctx.gradients.map((g) => g.kind)).toEqual(['radial', 'linear']);
    expect(ctx.gradients[0]!.stops[0]).toEqual([0, 'rgba(0,0,0,0)']);
    expect(ctx.gradients[0]!.stops[ctx.gradients[0]!.stops.length - 1]![1]).toBe('rgba(0,0,0,0.52)');
    expect(ctx.gradients[1]!.stops[ctx.gradients[1]!.stops.length - 1]![1]).toBe('rgba(0,0,0,0.60)');

    // 彻底无底部胶囊底框：底栏内没有圆角路径填充，也没有旧胶囊色
    const barTop = layout.imageY + layout.imageH;
    expect(ctx.pathCalls.filter((path) => path.kind === 'fill' && path.bounds.minY >= barTop)).toEqual([]);
    expect(ctx.fillRects.some((rect) => rect.fillStyle === 'rgba(11,13,17,0.72)')).toBe(false);
    expect(ctx.pathCalls.some((path) => path.fillStyle === 'rgba(11,13,17,0.72)')).toBe(false);

    // 底部两行无衬线白字，直接落在模糊暗角上并按中线严格垂直居中
    const params = fields.paramsLine.replace(/\s+/g, ' ');
    const lineGap = Math.max(4, Math.round(layout.padBottom * 0.08));
    const lines = computeVerticalLines(
      barTop + layout.padBottom * 0.50,
      true,
      true,
      layout.titleFontSize,
      layout.metaFontSize,
      lineGap,
    );
    expect(ctx.calls).toHaveLength(2);
    const modelCall = ctx.calls.find((call) => call.text === fields.modelLine);
    const paramsCall = ctx.calls.find((call) => call.text === params);
    expect(modelCall).toBeDefined();
    expect(paramsCall).toBeDefined();
    expect(modelCall!.font).toBe(`700 ${layout.titleFontSize}px ${SANS}`);
    expect(modelCall!.fillStyle).toBe('#ffffff');
    expect(modelCall!.textAlign).toBe('center');
    expect(modelCall!.x).toBe(layout.outW / 2);
    expect(modelCall!.y).toBe(lines.topY);
    expect(paramsCall!.font).toBe(`400 ${layout.metaFontSize}px ${SANS}`);
    expect(paramsCall!.fillStyle).toBe('rgba(255,255,255,0.88)');
    expect(paramsCall!.textAlign).toBe('center');
    expect(paramsCall!.x).toBe(layout.outW / 2);
    expect(paramsCall!.y).toBe(lines.bottomY);
    expect((lines.topY - layout.titleFontSize / 2 + lines.bottomY + layout.metaFontSize / 2) / 2)
      .toBe(barTop + layout.padBottom * 0.50);
    for (const call of ctx.calls) {
      expect(call.shadowColor).toBe('rgba(0,0,0,0.45)');
      expect(call.shadowBlur).toBe(6);
      expect(call.font).not.toMatch(/monospace|mono/i);
    }
  });
});

describe('WP-2.2 dark-gallery 居中双行无衬线排版', () => {
  it('品牌加粗 + 机型常规 + 细竖线 + 品牌常规，参数行无衬线 400', () => {
    const layout = computeFrameLayout('dark-gallery', 4000, 3000);
    const ctx = createMockContext();
    drawFrame(ctx as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, layout, {
      fields,
      logo: null,
      showLogo: false,
      logoColor: '#ffffff',
    });

    const brandCall = ctx.calls.find((call) => call.text === 'NIKON');
    const dividerCall = ctx.calls.find((call) => call.text === '  |  ');
    const paramsCall = ctx.calls.find((call) => call.text === '315mm   f/9.5   1/180s   ISO100');
    expect(brandCall?.font).toMatch(/^700 /);
    expect(dividerCall?.fillStyle).toBe('rgba(255,255,255,0.55)');
    expect(paramsCall?.font).toBe(`400 ${layout.metaFontSize}px ${SANS}`);
    expect(paramsCall?.fillStyle).toBe('rgba(255,255,255,0.85)');
    expect(paramsCall?.textAlign).toBe('center');
    for (const call of ctx.calls) {
      expect(call.font).not.toMatch(/monospace|mono/i);
    }
  });
});
