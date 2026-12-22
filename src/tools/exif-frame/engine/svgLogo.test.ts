import { describe, expect, it } from 'vitest';
import { ensureSvgDimensions } from './renderer';

describe('ensureSvgDimensions 官方 SVG 尺寸归一化', () => {
  it('为缺失 width / height 的 SVG 按 viewBox 注入整数尺寸并算出精确宽高比', () => {
    const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><path d="M0 0h100v40z"/></svg>';
    const result = ensureSvgDimensions(source);
    expect(result.svg).toContain('width="100"');
    expect(result.svg).toContain('height="40"');
    expect(result.width).toBe(100);
    expect(result.height).toBe(40);
    expect(result.aspectRatio).toBeCloseTo(2.5, 10);
    expect(result.svg).toContain('<path d="M0 0h100v40z"/>');
  });

  it('viewBox 含非零原点时只取 w/h，不受 minX/minY 干扰', () => {
    const source = '<svg viewBox="-12 -8 240 120"></svg>';
    const result = ensureSvgDimensions(source);
    expect(result.svg).toContain('width="240"');
    expect(result.svg).toContain('height="120"');
    expect(result.aspectRatio).toBeCloseTo(2, 10);
  });

  it('小数 viewBox 注入四舍五入整数宽高，但保留精确比例', () => {
    const source = '<svg viewBox="0 0 33.6 22.4"></svg>';
    const result = ensureSvgDimensions(source);
    expect(result.svg).toContain('width="34"');
    expect(result.svg).toContain('height="22"');
    expect(result.aspectRatio).toBeCloseTo(1.5, 10);
  });

  it('已带数值 width / height 的 SVG 不被改写', () => {
    const source = '<svg width="64" height="64" viewBox="0 0 64 64"></svg>';
    const result = ensureSvgDimensions(source);
    expect(result.svg).toBe(source);
    expect(result.aspectRatio).toBe(1);
  });

  it('自闭合根元素同样正确注入尺寸', () => {
    const source = '<svg viewBox="0 0 20 10" />';
    const result = ensureSvgDimensions(source);
    expect(result.svg).toContain('width="20"');
    expect(result.svg).toContain('height="10"');
    expect(result.svg.trimEnd().endsWith('/>')).toBe(true);
  });

  it('既无 viewBox 又无显式数值尺寸时抛出可诊断错误', () => {
    expect(() => ensureSvgDimensions('<svg></svg>')).toThrow(/缺少可用的 viewBox/);
    expect(() => ensureSvgDimensions('<div></div>')).toThrow(/根元素缺失/);
  });
});
