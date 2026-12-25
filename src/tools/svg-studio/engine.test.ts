import { describe, expect, it } from 'vitest';
import {
  applySvgMonochrome,
  buildIcoFromPngs,
  optimizeSvg,
  parseSvgMetrics,
  sanitizeSvg,
} from './engine';

function makeFakePng(payloadLen: number, fillByte: number): Uint8Array {
  const bytes = new Uint8Array(8 + payloadLen);
  // 标准 8 字节 PNG 文件头
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.fill(fillByte, 8);
  return bytes;
}

describe('svg-studio 纯逻辑与二进制封装引擎', () => {
  it('正确解析 viewBox、width/height 单双边比例及图元计数，并拦截无效 SVG', () => {
    const m1 = parseSvgMetrics(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60" width="240"><rect width="120" height="60"/><circle cx="60" cy="30" r="10"/></svg>',
    );
    expect(m1.valid).toBe(true);
    expect(m1.width).toBe(240);
    expect(m1.height).toBe(120);
    expect(m1.viewBox).toBe('0 0 120 60');
    expect(m1.elementCount).toBe(2);
    expect(m1.bytes).toBeGreaterThan(0);

    const m2 = parseSvgMetrics('<svg viewBox="0 0 64 64"><path d="M0 0h64v64H0z"/></svg>');
    expect(m2.valid).toBe(true);
    expect(m2.width).toBe(64);
    expect(m2.height).toBe(64);

    expect(parseSvgMetrics('').valid).toBe(false);
    expect(parseSvgMetrics('<div>not svg</div>').valid).toBe(false);
  });

  it('SVG 清理压缩去除注释、XML 声明、元数据与多余空白并统计压缩率', () => {
    const raw = `<?xml version="1.0" encoding="UTF-8"?>
<!-- 编辑器导出注释 -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:version="1.3" viewBox="0 0 100 100">
  <metadata>author: feng</metadata>
  <title>Demo Icon</title>
  <path d="M 10.123456 20.987654 L 80.0001 90.5555" fill="#111318" />
</svg>`;

    const result = optimizeSvg(raw);
    expect(result.output).not.toContain('<?xml');
    expect(result.output).not.toContain('<!--');
    expect(result.output).not.toContain('<metadata>');
    expect(result.output).not.toContain('<title>');
    expect(result.output).not.toContain('inkscape:');
    expect(result.output).toContain('d="M 10.12 20.99 L 80 90.56"');
    expect(result.optimizedBytes).toBeLessThan(result.originalBytes);
    expect(result.savedBytes).toBe(result.originalBytes - result.optimizedBytes);
    expect(result.ratioPercent).toBeGreaterThan(20);
  });

  it('安全净化剥离脚本与事件属性，单色覆写保留 none 与 url 渐变', () => {
    const dirty =
      '<svg onload="alert(1)"><script>evil()</script><a xlink:href="javascript:alert(1)"></a><circle r="10"/></svg>';
    const clean = sanitizeSvg(dirty);
    expect(clean).not.toContain('<script>');
    expect(clean).not.toContain('onload');
    expect(clean).not.toContain('javascript:');

    const multi =
      '<svg viewBox="0 0 24 24"><rect fill="none" stroke="#000"/><circle fill="#ff0000"/><path fill="url(#g1)"/></svg>';
    const mono = applySvgMonochrome(multi, '#D93829');
    expect(mono).toContain('fill="none"');
    expect(mono).toContain('stroke="#D93829"');
    expect(mono).toContain('fill="#D93829"');
    expect(mono).toContain('fill="url(#g1)"');
  });

  it('buildIcoFromPngs 严格校验 ICONDIR 头部、目录表偏移、256→0 编码与 PNG 载荷完整性', () => {
    const png16 = makeFakePng(24, 0x11);
    const png32 = makeFakePng(40, 0x22);
    const png256 = makeFakePng(64, 0x33);

    const ico = buildIcoFromPngs([
      { size: 16, pngBytes: png16 },
      { size: 32, pngBytes: png32 },
      { size: 256, pngBytes: png256 },
    ]);

    const expectedTotal = 6 + 3 * 16 + png16.length + png32.length + png256.length;
    expect(ico.byteLength).toBe(expectedTotal);

    const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);
    // ICONDIR 6 字节头
    expect(view.getUint16(0, true)).toBe(0); // idReserved
    expect(view.getUint16(2, true)).toBe(1); // idType = ICO
    expect(view.getUint16(4, true)).toBe(3); // idCount = 3

    // Entry 0: 16px
    const e0 = 6;
    expect(view.getUint8(e0 + 0)).toBe(16);
    expect(view.getUint8(e0 + 1)).toBe(16);
    expect(view.getUint16(e0 + 4, true)).toBe(1); // wPlanes
    expect(view.getUint16(e0 + 6, true)).toBe(32); // wBitCount
    expect(view.getUint32(e0 + 8, true)).toBe(png16.length);
    const off0 = view.getUint32(e0 + 12, true);
    expect(off0).toBe(6 + 3 * 16);
    expect(ico.slice(off0, off0 + png16.length)).toEqual(png16);

    // Entry 1: 32px
    const e1 = 6 + 16;
    expect(view.getUint8(e1 + 0)).toBe(32);
    expect(view.getUint8(e1 + 1)).toBe(32);
    const off1 = view.getUint32(e1 + 12, true);
    expect(off1).toBe(off0 + png16.length);
    expect(ico.slice(off1, off1 + png32.length)).toEqual(png32);

    // Entry 2: 256px（规范要求宽高字节写 0）
    const e2 = 6 + 32;
    expect(view.getUint8(e2 + 0)).toBe(0);
    expect(view.getUint8(e2 + 1)).toBe(0);
    expect(view.getUint32(e2 + 8, true)).toBe(png256.length);
    const off2 = view.getUint32(e2 + 12, true);
    expect(off2).toBe(off1 + png32.length);
    expect(ico.slice(off2, off2 + png256.length)).toEqual(png256);
  });

  it('buildIcoFromPngs 拦截空输入、越界尺寸与非 PNG 数据', () => {
    expect(() => buildIcoFromPngs([])).toThrow();
    expect(() => buildIcoFromPngs([{ size: 512, pngBytes: makeFakePng(10, 1) }])).toThrow();
    expect(() => buildIcoFromPngs([{ size: 32, pngBytes: new Uint8Array([1, 2, 3, 4]) }])).toThrow();
  });
});
