import { describe, expect, it } from 'vitest';
import {
  ELEMENT_CATEGORIES,
  ELEMENTS,
  ELEMENT_BY_SYMBOL,
  type ChemicalElement,
} from './elements';
import {
  CATEGORY_LABEL,
  elementsByCategory,
  electronConfigurationOf,
  getTablePosition,
  searchElements,
} from './elements';

describe('periodic-table 118 元素离线数据', () => {
  it('包含 1–118 连续完整的 118 种元素', () => {
    expect(ELEMENTS).toHaveLength(118);
    expect(ELEMENTS.map((element) => element.number)).toEqual(
      Array.from({ length: 118 }, (_, index) => index + 1),
    );
    expect(new Set(ELEMENTS.map((element) => element.symbol)).size).toBe(118);
  });

  it('每个元素的符号、名称、质量、族/周期、分类与电子排布均完整', () => {
    for (const element of ELEMENTS) {
      expect(element.symbol, `#${element.number}`).toMatch(/^[A-Z][a-z]?$/);
      expect(element.nameZh.length).toBeGreaterThan(0);
      expect(element.nameEn.length).toBeGreaterThan(0);
      expect(element.mass).toBeGreaterThan(0);
      expect(element.group).toBeGreaterThanOrEqual(1);
      expect(element.group).toBeLessThanOrEqual(18);
      expect(element.period).toBeGreaterThanOrEqual(1);
      expect(element.period).toBeLessThanOrEqual(7);
      expect(CATEGORY_LABEL[element.category]).toBeTruthy();
      expect(element.electronConfiguration.length).toBeGreaterThan(0);
    }
    expect(ELEMENT_CATEGORIES).toHaveLength(10);
  });

  it('关键元素数据与基态电子排布正确', () => {
    expect(ELEMENT_BY_SYMBOL.get('H')).toMatchObject({ number: 1, group: 1, period: 1 });
    expect(ELEMENT_BY_SYMBOL.get('Fe')).toMatchObject({
      number: 26,
      nameZh: '铁',
      nameEn: 'Iron',
      group: 8,
      period: 4,
      category: 'transition-metal',
      electronConfiguration: '[Ar] 3d6 4s2',
    });
    expect(ELEMENT_BY_SYMBOL.get('Cu')?.electronConfiguration).toBe('[Ar] 3d10 4s1');
    expect(ELEMENT_BY_SYMBOL.get('La')?.electronConfiguration).toBe('[Xe] 5d1 6s2');
    expect(ELEMENT_BY_SYMBOL.get('Og')).toMatchObject({ number: 118, category: 'noble-gas' });
    expect(electronConfigurationOf(2)).toBe('1s2');
    expect(electronConfigurationOf(10)).toBe('[He] 2s2 2p6');
    expect(() => electronConfigurationOf(0)).toThrow(/1–118/);
    expect(() => electronConfigurationOf(119)).toThrow();
  });

  it('镧系与锕系各 15 种，分类数量自洽', () => {
    expect(elementsByCategory('lanthanide')).toHaveLength(15);
    expect(elementsByCategory('actinide')).toHaveLength(15);
    const counted = ELEMENT_CATEGORIES.reduce(
      (sum, category) => sum + elementsByCategory(category.id).length,
      0,
    );
    expect(counted).toBe(118);
  });

  it('标准 18 列周期表位置：镧系/锕系独立成行，主表空位定位正确', () => {
    expect(getTablePosition(ELEMENT_BY_SYMBOL.get('La')!)).toEqual({ row: 8, column: 3, fBlock: true });
    expect(getTablePosition(ELEMENT_BY_SYMBOL.get('Lu')!)).toEqual({ row: 8, column: 17, fBlock: true });
    expect(getTablePosition(ELEMENT_BY_SYMBOL.get('Ac')!)).toEqual({ row: 9, column: 3, fBlock: true });
    expect(getTablePosition(ELEMENT_BY_SYMBOL.get('Lr')!)).toEqual({ row: 9, column: 17, fBlock: true });
    expect(getTablePosition(ELEMENT_BY_SYMBOL.get('Hf')!)).toEqual({ row: 6, column: 4, fBlock: false });
    expect(getTablePosition(ELEMENT_BY_SYMBOL.get('He')!)).toEqual({ row: 1, column: 18, fBlock: false });
    expect(getTablePosition(ELEMENT_BY_SYMBOL.get('Fr')!)).toEqual({ row: 7, column: 1, fBlock: false });
  });
});

describe('periodic-table 检索', () => {
  it('支持中文名、元素符号、英文名、原子序数即时检索', () => {
    expect(searchElements('铁').map((element) => element.symbol)).toContain('Fe');
    expect(searchElements('fe')[0]?.symbol).toBe('Fe');
    expect(searchElements('fe').map((element) => element.symbol)).toContain('Fe');
    expect(searchElements('IRON').map((element) => element.symbol)).toEqual(['Fe']);
    expect(searchElements('26').map((element) => element.symbol)).toEqual(['Fe']);
    expect(searchElements('氧').map((element) => element.symbol)).toEqual(['O']);
    expect(searchElements('aluminium').map((element) => element.symbol)).toEqual(['Al']);
    expect(searchElements('').length).toBe(118);
    expect(searchElements('不存在的元素')).toEqual([]);
  });

  it('自定义数组检索不修改原数据', () => {
    const custom: ChemicalElement[] = [ELEMENTS[0]!, ELEMENTS[1]!];
    expect(searchElements('he', custom).map((element) => element.number)).toEqual([2]);
    expect(searchElements('', custom)).toHaveLength(2);
  });
});
