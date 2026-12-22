/** 单位换算引擎：纯 TypeScript，不依赖 React / DOM，可脱离浏览器单测。 */

export type UnitCategory =
  | 'length'
  | 'area'
  | 'volume'
  | 'mass'
  | 'temperature'
  | 'speed'
  | 'data'
  | 'time';

export interface UnitDef {
  id: string;
  name: string;
  symbol: string;
  /** 相对该类别基准单位的换算系数（温度类为占位值 1）。 */
  factor: number;
}

export interface UnitCategoryDef {
  id: UnitCategory;
  name: string;
  units: readonly UnitDef[];
}

export const UNIT_CATEGORIES: readonly UnitCategoryDef[] = [
  {
    id: 'length',
    name: '长度',
    units: [
      { id: 'm', name: '米', symbol: 'm', factor: 1 },
      { id: 'km', name: '千米', symbol: 'km', factor: 1000 },
      { id: 'cm', name: '厘米', symbol: 'cm', factor: 0.01 },
      { id: 'mm', name: '毫米', symbol: 'mm', factor: 0.001 },
      { id: 'li', name: '里', symbol: '里', factor: 500 },
      { id: 'ft', name: '英尺', symbol: 'ft', factor: 0.3048 },
      { id: 'in', name: '英寸', symbol: 'in', factor: 0.0254 },
      { id: 'mi', name: '英里', symbol: 'mi', factor: 1609.344 },
    ],
  },
  {
    id: 'area',
    name: '面积',
    units: [
      { id: 'm2', name: '平方米', symbol: 'm²', factor: 1 },
      { id: 'km2', name: '平方千米', symbol: 'km²', factor: 1_000_000 },
      { id: 'cm2', name: '平方厘米', symbol: 'cm²', factor: 0.0001 },
      { id: 'ha', name: '公顷', symbol: '公顷', factor: 10_000 },
      { id: 'mu', name: '亩', symbol: '亩', factor: 2000 / 3 },
    ],
  },
  {
    id: 'volume',
    name: '体积',
    units: [
      { id: 'L', name: '升', symbol: 'L', factor: 1 },
      { id: 'mL', name: '毫升', symbol: 'mL', factor: 0.001 },
      { id: 'm3', name: '立方米', symbol: 'm³', factor: 1000 },
      { id: 'gal', name: '加仑（美）', symbol: 'gal', factor: 3.785411784 },
    ],
  },
  {
    id: 'mass',
    name: '质量',
    units: [
      { id: 'kg', name: '千克', symbol: 'kg', factor: 1 },
      { id: 'g', name: '克', symbol: 'g', factor: 0.001 },
      { id: 't', name: '吨', symbol: 't', factor: 1000 },
      { id: 'jin', name: '斤', symbol: '斤', factor: 0.5 },
      { id: 'lb', name: '磅', symbol: 'lb', factor: 0.45359237 },
    ],
  },
  {
    id: 'temperature',
    name: '温度',
    units: [
      { id: 'C', name: '摄氏度', symbol: '°C', factor: 1 },
      { id: 'F', name: '华氏度', symbol: '°F', factor: 1 },
      { id: 'K', name: '开尔文', symbol: 'K', factor: 1 },
    ],
  },
  {
    id: 'speed',
    name: '速度',
    units: [
      { id: 'mps', name: '米每秒', symbol: 'm/s', factor: 1 },
      { id: 'kmh', name: '千米每小时', symbol: 'km/h', factor: 1 / 3.6 },
      { id: 'mph', name: '英里每小时', symbol: 'mph', factor: 0.44704 },
      { id: 'knot', name: '节', symbol: 'kn', factor: 1852 / 3600 },
    ],
  },
  {
    id: 'data',
    name: '数据',
    units: [
      { id: 'B', name: '字节', symbol: 'B', factor: 1 },
      { id: 'KB', name: '千字节（十进制）', symbol: 'KB', factor: 1000 },
      { id: 'MB', name: '兆字节（十进制）', symbol: 'MB', factor: 1000 ** 2 },
      { id: 'GB', name: '吉字节（十进制）', symbol: 'GB', factor: 1000 ** 3 },
      { id: 'TB', name: '太字节（十进制）', symbol: 'TB', factor: 1000 ** 4 },
      { id: 'KiB', name: '二进制千字节', symbol: 'KiB', factor: 1024 },
      { id: 'MiB', name: '二进制兆字节', symbol: 'MiB', factor: 1024 ** 2 },
      { id: 'GiB', name: '二进制吉字节', symbol: 'GiB', factor: 1024 ** 3 },
      { id: 'TiB', name: '二进制太字节', symbol: 'TiB', factor: 1024 ** 4 },
      { id: 'bit', name: '比特', symbol: 'bit', factor: 1 / 8 },
    ],
  },
  {
    id: 'time',
    name: '时间',
    units: [
      { id: 's', name: '秒', symbol: 's', factor: 1 },
      { id: 'min', name: '分钟', symbol: 'min', factor: 60 },
      { id: 'h', name: '小时', symbol: 'h', factor: 3600 },
      { id: 'd', name: '天', symbol: 'd', factor: 86400 },
      { id: 'week', name: '周', symbol: '周', factor: 604800 },
      { id: 'month', name: '月（约 30 天）', symbol: '月', factor: 2_592_000 },
      { id: 'year', name: '年（约 365 天）', symbol: '年', factor: 31_536_000 },
    ],
  },
];

/** 温度以摄氏度为中间量转换；其余类别按基准单位系数换算。 */
function toCelsius(value: number, unit: UnitDef): number {
  switch (unit.id) {
    case 'F':
      return ((value - 32) * 5) / 9;
    case 'K':
      return value - 273.15;
    default:
      return value;
  }
}

function fromCelsius(celsius: number, unit: UnitDef): number {
  switch (unit.id) {
    case 'F':
      return (celsius * 9) / 5 + 32;
    case 'K':
      return celsius + 273.15;
    default:
      return celsius;
  }
}

function categoryOf(unit: UnitDef): UnitCategory | undefined {
  for (const category of UNIT_CATEGORIES) {
    if (category.units.some((candidate) => candidate.id === unit.id)) return category.id;
  }
  return undefined;
}

export function convert(value: number, from: UnitDef, to: UnitDef, category: UnitCategory): number {
  if (categoryOf(from) !== category || categoryOf(to) !== category) {
    throw new Error('单位不属于同一类别');
  }
  if (category === 'temperature') {
    return fromCelsius(toCelsius(value, from), to);
  }
  return (value * from.factor) / to.factor;
}

export function findUnit(category: UnitCategory, id: string): UnitDef | undefined {
  const group = UNIT_CATEGORIES.find((candidate) => candidate.id === category);
  return group?.units.find((unit) => unit.id === id);
}
