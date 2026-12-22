import { describe, expect, it } from 'vitest';
import { drawFrame, SANS } from './draw';
import { computeFrameLayout } from './geometry';
import type { DisplayFields, LoadedLogo } from './types';

interface FillTextCall {
  text: string;
  x: number;
  y: number;
  font: string;
  fillStyle: string;
  textAlign: CanvasTextAlign;
}

interface MockContext {
  calls: FillTextCall[];
  drawImageCalls: { x: number; y: number; width: number; height: number }[];
  strokeLines: { x1: number; y1: number; x2: number; y2: number; lineWidth: number; strokeStyle: string }[];
  font: string;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  measureText: (text: string) => { width: number };
  fillText: (text: string, x: number, y: number) => void;
  fillRect: () => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  stroke: () => void;
  drawImage: (...args: unknown[]) => void;
  save: () => void;
  restore: () => void;
  clip: () => void;
}

function createMockContext(): MockContext {
  const ctx: MockContext = {
    calls: [],
    drawImageCalls: [],
    strokeLines: [],
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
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
      });
    },
    fillRect() {},
    beginPath() {},
    moveTo(x, y) {
      ctx.strokeLines.push({ x1: x, y1: y, x2: x, y2: y, lineWidth: ctx.lineWidth, strokeStyle: ctx.strokeStyle });
    },
    lineTo(x, y) {
      const last = ctx.strokeLines[ctx.strokeLines.length - 1];
      if (last) last.x2 = x;
      if (last) last.y2 = y;
    },
    stroke() {},
    drawImage(...args: unknown[]) {
      // drawImage(source, x, y, width, height)
      ctx.drawImageCalls.push({
        x: Number(args[1]),
        y: Number(args[2]),
        width: Number(args[3]),
        height: Number(args[4]),
      });
    },
    save() {},
    restore() {},
    clip() {},
  };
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
    expect(paramsCall!.y).toBeCloseTo(barTop + barH * 0.37, 5);
    expect(dateCall!.y).toBeCloseTo(barTop + barH * 0.67, 5);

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

    // 竖线位于右文字块左侧 gap 处，上下留白 22% / 78%
    const divider = ctx.strokeLines.find((line) => Math.abs(line.x1 - (rightTextX - gap)) < 0.01);
    expect(divider).toBeDefined();
    expect(divider!.y1).toBeCloseTo(barTop + barH * 0.22, 5);
    expect(divider!.y2).toBeCloseTo(barTop + barH * 0.78, 5);
    expect(divider!.lineWidth).toBeGreaterThanOrEqual(1.5);
    expect(divider!.strokeStyle).toBe('rgba(255,255,255,0.55)');

    // 官方标放在竖线左侧 gap 处，高度受 barH * 0.54 约束
    const logoMaxH = Math.round(barH * 0.54);
    const logoMaxW = Math.round(shortEdge * 0.16);
    const logoW = Math.min(logoMaxH * logo.aspectRatio, logoMaxW);
    const logoX = rightTextX - gap - gap - logoW;
    expect(ctx.drawImageCalls[1]?.width).toBe(logoW);
    expect(ctx.drawImageCalls[1]?.height).toBe(logoW / logo.aspectRatio);
    expect(ctx.drawImageCalls[1]?.x).toBeCloseTo(logoX, 5);
    expect(ctx.drawImageCalls[1]?.y).toBeCloseTo(
      barTop + barH * 0.52 - (logoW / logo.aspectRatio) / 2,
      5,
    );
    expect(logoX).toBeGreaterThan(inset);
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
