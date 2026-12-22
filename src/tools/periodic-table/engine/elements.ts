/**
 * 完整 118 种化学元素离线数据与纯检索逻辑。
 * 不依赖任何外部 API、网络请求或 DOM，可直接在 Node 环境单测。
 */

export type ElementCategory =
  | 'alkali-metal'
  | 'alkaline-earth-metal'
  | 'transition-metal'
  | 'post-transition-metal'
  | 'metalloid'
  | 'nonmetal'
  | 'halogen'
  | 'noble-gas'
  | 'lanthanide'
  | 'actinide';

export interface ChemicalElement {
  number: number;
  symbol: string;
  nameZh: string;
  nameEn: string;
  /** 其他常见英文拼写，仅用于检索 */
  aliases: readonly string[];
  /** 相对原子质量 */
  mass: number;
  group: number;
  period: number;
  category: ElementCategory;
  /** 电子排布式（惰性气体简写，ASCII 上标） */
  electronConfiguration: string;
}

export interface ElementCategoryMeta {
  id: ElementCategory;
  label: string;
}

export const ELEMENT_CATEGORIES: readonly ElementCategoryMeta[] = [
  { id: 'alkali-metal', label: '碱金属' },
  { id: 'alkaline-earth-metal', label: '碱土金属' },
  { id: 'transition-metal', label: '过渡金属' },
  { id: 'post-transition-metal', label: '后过渡金属' },
  { id: 'metalloid', label: '类金属' },
  { id: 'nonmetal', label: '非金属' },
  { id: 'halogen', label: '卤素' },
  { id: 'noble-gas', label: '稀有气体' },
  { id: 'lanthanide', label: '镧系元素' },
  { id: 'actinide', label: '锕系元素' },
] as const;

type RawElement = readonly [
  number,
  string,
  string,
  string,
  number,
];

/** 118 种元素基础信息：序数、符号、中文名、英文名、相对原子质量。 */
const RAW_ELEMENTS: readonly RawElement[] = [
  [1, 'H', '氢', 'Hydrogen', 1.008],
  [2, 'He', '氦', 'Helium', 4.0026],
  [3, 'Li', '锂', 'Lithium', 6.94],
  [4, 'Be', '铍', 'Beryllium', 9.0122],
  [5, 'B', '硼', 'Boron', 10.81],
  [6, 'C', '碳', 'Carbon', 12.011],
  [7, 'N', '氮', 'Nitrogen', 14.007],
  [8, 'O', '氧', 'Oxygen', 15.999],
  [9, 'F', '氟', 'Fluorine', 18.998],
  [10, 'Ne', '氖', 'Neon', 20.18],
  [11, 'Na', '钠', 'Sodium', 22.99],
  [12, 'Mg', '镁', 'Magnesium', 24.305],
  [13, 'Al', '铝', 'Aluminum', 26.982],
  [14, 'Si', '硅', 'Silicon', 28.085],
  [15, 'P', '磷', 'Phosphorus', 30.974],
  [16, 'S', '硫', 'Sulfur', 32.06],
  [17, 'Cl', '氯', 'Chlorine', 35.45],
  [18, 'Ar', '氩', 'Argon', 39.948],
  [19, 'K', '钾', 'Potassium', 39.098],
  [20, 'Ca', '钙', 'Calcium', 40.078],
  [21, 'Sc', '钪', 'Scandium', 44.956],
  [22, 'Ti', '钛', 'Titanium', 47.867],
  [23, 'V', '钒', 'Vanadium', 50.942],
  [24, 'Cr', '铬', 'Chromium', 51.996],
  [25, 'Mn', '锰', 'Manganese', 54.938],
  [26, 'Fe', '铁', 'Iron', 55.845],
  [27, 'Co', '钴', 'Cobalt', 58.933],
  [28, 'Ni', '镍', 'Nickel', 58.693],
  [29, 'Cu', '铜', 'Copper', 63.546],
  [30, 'Zn', '锌', 'Zinc', 65.38],
  [31, 'Ga', '镓', 'Gallium', 69.723],
  [32, 'Ge', '锗', 'Germanium', 72.63],
  [33, 'As', '砷', 'Arsenic', 74.922],
  [34, 'Se', '硒', 'Selenium', 78.971],
  [35, 'Br', '溴', 'Bromine', 79.904],
  [36, 'Kr', '氪', 'Krypton', 83.798],
  [37, 'Rb', '铷', 'Rubidium', 85.468],
  [38, 'Sr', '锶', 'Strontium', 87.62],
  [39, 'Y', '钇', 'Yttrium', 88.906],
  [40, 'Zr', '锆', 'Zirconium', 91.224],
  [41, 'Nb', '铌', 'Niobium', 92.906],
  [42, 'Mo', '钼', 'Molybdenum', 95.95],
  [43, 'Tc', '锝', 'Technetium', 98],
  [44, 'Ru', '钌', 'Ruthenium', 101.07],
  [45, 'Rh', '铑', 'Rhodium', 102.91],
  [46, 'Pd', '钯', 'Palladium', 106.42],
  [47, 'Ag', '银', 'Silver', 107.87],
  [48, 'Cd', '镉', 'Cadmium', 112.41],
  [49, 'In', '铟', 'Indium', 114.82],
  [50, 'Sn', '锡', 'Tin', 118.71],
  [51, 'Sb', '锑', 'Antimony', 121.76],
  [52, 'Te', '碲', 'Tellurium', 127.6],
  [53, 'I', '碘', 'Iodine', 126.9],
  [54, 'Xe', '氙', 'Xenon', 131.29],
  [55, 'Cs', '铯', 'Cesium', 132.91],
  [56, 'Ba', '钡', 'Barium', 137.33],
  [57, 'La', '镧', 'Lanthanum', 138.91],
  [58, 'Ce', '铈', 'Cerium', 140.12],
  [59, 'Pr', '镨', 'Praseodymium', 140.91],
  [60, 'Nd', '钕', 'Neodymium', 144.24],
  [61, 'Pm', '钷', 'Promethium', 145],
  [62, 'Sm', '钐', 'Samarium', 150.36],
  [63, 'Eu', '铕', 'Europium', 151.96],
  [64, 'Gd', '钆', 'Gadolinium', 157.25],
  [65, 'Tb', '铽', 'Terbium', 158.93],
  [66, 'Dy', '镝', 'Dysprosium', 162.5],
  [67, 'Ho', '钬', 'Holmium', 164.93],
  [68, 'Er', '铒', 'Erbium', 167.26],
  [69, 'Tm', '铥', 'Thulium', 168.93],
  [70, 'Yb', '镱', 'Ytterbium', 173.05],
  [71, 'Lu', '镥', 'Lutetium', 174.97],
  [72, 'Hf', '铪', 'Hafnium', 178.49],
  [73, 'Ta', '钽', 'Tantalum', 180.95],
  [74, 'W', '钨', 'Tungsten', 183.84],
  [75, 'Re', '铼', 'Rhenium', 186.21],
  [76, 'Os', '锇', 'Osmium', 190.23],
  [77, 'Ir', '铱', 'Iridium', 192.22],
  [78, 'Pt', '铂', 'Platinum', 195.08],
  [79, 'Au', '金', 'Gold', 196.97],
  [80, 'Hg', '汞', 'Mercury', 200.59],
  [81, 'Tl', '铊', 'Thallium', 204.38],
  [82, 'Pb', '铅', 'Lead', 207.2],
  [83, 'Bi', '铋', 'Bismuth', 208.98],
  [84, 'Po', '钋', 'Polonium', 209],
  [85, 'At', '砹', 'Astatine', 210],
  [86, 'Rn', '氡', 'Radon', 222],
  [87, 'Fr', '钫', 'Francium', 223],
  [88, 'Ra', '镭', 'Radium', 226],
  [89, 'Ac', '锕', 'Actinium', 227],
  [90, 'Th', '钍', 'Thorium', 232.04],
  [91, 'Pa', '镤', 'Protactinium', 231.04],
  [92, 'U', '铀', 'Uranium', 238.03],
  [93, 'Np', '镎', 'Neptunium', 237],
  [94, 'Pu', '钚', 'Plutonium', 244],
  [95, 'Am', '镅', 'Americium', 243],
  [96, 'Cm', '锔', 'Curium', 247],
  [97, 'Bk', '锫', 'Berkelium', 247],
  [98, 'Cf', '锎', 'Californium', 251],
  [99, 'Es', '锿', 'Einsteinium', 252],
  [100, 'Fm', '镄', 'Fermium', 257],
  [101, 'Md', '钔', 'Mendelevium', 258],
  [102, 'No', '锘', 'Nobelium', 259],
  [103, 'Lr', '铹', 'Lawrencium', 266],
  [104, 'Rf', '𬬻', 'Rutherfordium', 267],
  [105, 'Db', '𬭊', 'Dubnium', 268],
  [106, 'Sg', '𬭳', 'Seaborgium', 269],
  [107, 'Bh', '𬭛', 'Bohrium', 270],
  [108, 'Hs', '𬭶', 'Hassium', 269],
  [109, 'Mt', '鿏', 'Meitnerium', 278],
  [110, 'Ds', '𫟼', 'Darmstadtium', 281],
  [111, 'Rg', '𬬭', 'Roentgenium', 282],
  [112, 'Cn', '鿔', 'Copernicium', 285],
  [113, 'Nh', '鿭', 'Nihonium', 286],
  [114, 'Fl', '𫓧', 'Flerovium', 289],
  [115, 'Mc', '镆', 'Moscovium', 290],
  [116, 'Lv', '𫟷', 'Livermorium', 293],
  [117, 'Ts', '鿬', 'Tennessine', 294],
  [118, 'Og', '鿫', 'Oganesson', 294],
] as const;

const CATEGORY_BY_NUMBER = new Map<number, ElementCategory>();
const addCategory = (numbers: readonly number[], category: ElementCategory) => {
  for (const number of numbers) CATEGORY_BY_NUMBER.set(number, category);
};
addCategory([1], 'nonmetal');
addCategory([2, 10, 18, 36, 54, 86, 118], 'noble-gas');
addCategory([3, 11, 19, 37, 55, 87], 'alkali-metal');
addCategory([4, 12, 20, 38, 56, 88], 'alkaline-earth-metal');
addCategory([5, 14, 32, 33, 51, 52], 'metalloid');
addCategory([9, 17, 35, 53, 85, 117], 'halogen');
addCategory([13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116], 'post-transition-metal');
addCategory([6, 7, 8, 15, 16, 34], 'nonmetal');
{
  const transition: number[] = [];
  for (let z = 21; z <= 30; z += 1) transition.push(z);
  for (let z = 39; z <= 48; z += 1) transition.push(z);
  for (let z = 72; z <= 80; z += 1) transition.push(z);
  for (let z = 104; z <= 112; z += 1) transition.push(z);
  addCategory(transition, 'transition-metal');
  const lanthanides: number[] = [];
  for (let z = 57; z <= 71; z += 1) lanthanides.push(z);
  addCategory(lanthanides, 'lanthanide');
  const actinides: number[] = [];
  for (let z = 89; z <= 103; z += 1) actinides.push(z);
  addCategory(actinides, 'actinide');
}

function periodOf(number: number): number {
  if (number <= 2) return 1;
  if (number <= 10) return 2;
  if (number <= 18) return 3;
  if (number <= 36) return 4;
  if (number <= 54) return 5;
  if (number <= 86) return 6;
  return 7;
}

function groupOf(number: number): number {
  if (number === 1) return 1;
  if (number === 2) return 18;
  if (number <= 4) return number - 2;
  if (number <= 10) return number + 8;
  if (number <= 12) return number - 10;
  if (number <= 18) return number;
  if (number <= 36) return number - 18;
  if (number <= 54) return number - 36;
  if (number <= 86) {
    if (number >= 57 && number <= 71) return 3;
    return number <= 56 ? number - 54 : number - 68;
  }
  if (number >= 89 && number <= 103) return 3;
  return number <= 88 ? number - 86 : number - 100;
}

const ORBITALS: readonly { name: string; n: number; l: number; capacity: number }[] = [
  { name: '1s', n: 1, l: 0, capacity: 2 },
  { name: '2s', n: 2, l: 0, capacity: 2 },
  { name: '2p', n: 2, l: 1, capacity: 6 },
  { name: '3s', n: 3, l: 0, capacity: 2 },
  { name: '3p', n: 3, l: 1, capacity: 6 },
  { name: '4s', n: 4, l: 0, capacity: 2 },
  { name: '3d', n: 3, l: 2, capacity: 10 },
  { name: '4p', n: 4, l: 1, capacity: 6 },
  { name: '5s', n: 5, l: 0, capacity: 2 },
  { name: '4d', n: 4, l: 2, capacity: 10 },
  { name: '5p', n: 5, l: 1, capacity: 6 },
  { name: '6s', n: 6, l: 0, capacity: 2 },
  { name: '4f', n: 4, l: 3, capacity: 14 },
  { name: '5d', n: 5, l: 2, capacity: 10 },
  { name: '6p', n: 6, l: 1, capacity: 6 },
  { name: '7s', n: 7, l: 0, capacity: 2 },
  { name: '5f', n: 5, l: 3, capacity: 14 },
  { name: '6d', n: 6, l: 2, capacity: 10 },
  { name: '7p', n: 7, l: 1, capacity: 6 },
];

const NOBLE_GASES: readonly { number: number; symbol: string }[] = [
  { number: 2, symbol: 'He' },
  { number: 10, symbol: 'Ne' },
  { number: 18, symbol: 'Ar' },
  { number: 36, symbol: 'Kr' },
  { number: 54, symbol: 'Xe' },
  { number: 86, symbol: 'Rn' },
];

/** 少数不遵循简单构造原理的基态电子排布（常见教材取值）。 */
const CONFIG_OVERRIDES: Readonly<Record<number, string>> = {
  24: '[Ar] 3d5 4s1',
  29: '[Ar] 3d10 4s1',
  41: '[Kr] 4d4 5s1',
  42: '[Kr] 4d5 5s1',
  44: '[Kr] 4d7 5s1',
  45: '[Kr] 4d8 5s1',
  46: '[Kr] 4d10',
  47: '[Kr] 4d10 5s1',
  57: '[Xe] 5d1 6s2',
  58: '[Xe] 4f1 5d1 6s2',
  64: '[Xe] 4f7 5d1 6s2',
  78: '[Xe] 4f14 5d9 6s1',
  79: '[Xe] 4f14 5d10 6s1',
  89: '[Rn] 6d1 7s2',
  90: '[Rn] 6d2 7s2',
  91: '[Rn] 5f2 6d1 7s2',
  92: '[Rn] 5f3 6d1 7s2',
  93: '[Rn] 5f4 6d1 7s2',
  96: '[Rn] 5f7 6d1 7s2',
  103: '[Rn] 5f14 7s2 7p1',
};

/** 由原子序数推导电子排布；显式覆盖少数特例，再按能级排序输出。 */
export function electronConfigurationOf(number: number): string {
  if (!Number.isInteger(number) || number < 1 || number > 118) {
    throw new RangeError(`原子序数必须在 1–118 之间，收到 ${number}`);
  }
  const override = CONFIG_OVERRIDES[number];
  if (override) return override;

  let remaining = number;
  const occupancies: { name: string; n: number; l: number; electrons: number }[] = [];
  for (const orbital of ORBITALS) {
    if (remaining <= 0) break;
    const electrons = Math.min(orbital.capacity, remaining);
    remaining -= electrons;
    if (electrons > 0) {
      occupancies.push({ name: orbital.name, n: orbital.n, l: orbital.l, electrons });
    }
  }
  // 按主量子数、角量子数排序，输出标准教材顺序（如 [Ar] 3d6 4s2）。
  occupancies.sort((a, b) => a.n - b.n || a.l - b.l);

  const noble = [...NOBLE_GASES].reverse().find((candidate) => candidate.number < number);
  if (!noble) {
    return occupancies.map((orbital) => `${orbital.name}${orbital.electrons}`).join(' ');
  }
  const coreNames = coreOrbitalNames(noble.number);
  const rest = occupancies
    .filter((orbital) => !coreNames.has(orbital.name))
    .map((orbital) => `${orbital.name}${orbital.electrons}`)
    .join(' ');
  return rest ? `[${noble.symbol}] ${rest}` : `[${noble.symbol}]`;
}

/** 某惰性气体原子核内部包含的轨道名集合（按构造原理填充顺序）。 */
function coreOrbitalNames(nobleNumber: number): Set<string> {
  const names = new Set<string>();
  let remaining = nobleNumber;
  for (const orbital of ORBITALS) {
    if (remaining <= 0) break;
    const electrons = Math.min(orbital.capacity, remaining);
    remaining -= electrons;
    names.add(orbital.name);
  }
  return names;
}

function aliasesFor(number: number): readonly string[] {
  switch (number) {
    case 13:
      return ['Aluminium'];
    case 16:
      return ['Sulphur'];
    case 55:
      return ['Caesium'];
    default:
      return [];
  }
}

export const ELEMENTS: readonly ChemicalElement[] = RAW_ELEMENTS.map(([number, symbol, nameZh, nameEn, mass]) => ({
  number,
  symbol,
  nameZh,
  nameEn,
  aliases: aliasesFor(number),
  mass,
  group: groupOf(number),
  period: periodOf(number),
  category: CATEGORY_BY_NUMBER.get(number) ?? 'nonmetal',
  electronConfiguration: electronConfigurationOf(number),
}));

export const ELEMENT_BY_SYMBOL: ReadonlyMap<string, ChemicalElement> = new Map(
  ELEMENTS.map((element) => [element.symbol, element]),
);
export const ELEMENT_BY_NUMBER: ReadonlyMap<number, ChemicalElement> = new Map(
  ELEMENTS.map((element) => [element.number, element]),
);

export const CATEGORY_LABEL: Readonly<Record<ElementCategory, string>> = Object.fromEntries(
  ELEMENT_CATEGORIES.map((category) => [category.id, category.label]),
) as Record<ElementCategory, string>;

export interface TablePosition {
  /** 标准 18 列周期表行号：1–7 主表，8 镧系，9 锕系。 */
  row: number;
  /** 1–18 列。 */
  column: number;
  fBlock: boolean;
}

/** 计算元素在 18 列标准周期表中的位置（含镧系 / 锕系独立行）。 */
export function getTablePosition(element: Pick<ChemicalElement, 'number' | 'group' | 'period'>): TablePosition {
  const { number } = element;
  if (number >= 57 && number <= 71) {
    return { row: 8, column: number - 57 + 3, fBlock: true };
  }
  if (number >= 89 && number <= 103) {
    return { row: 9, column: number - 89 + 3, fBlock: true };
  }
  return { row: element.period, column: element.group, fBlock: false };
}

const normalize = (value: string): string => value.trim().toLowerCase();

/** 关键词检索：支持原子序数、元素符号、中英文名与常见英文别名。 */
export function searchElements(query: string, elements: readonly ChemicalElement[] = ELEMENTS): ChemicalElement[] {
  const needle = normalize(query);
  if (!needle) return [...elements];
  return elements.filter((element) => {
    const haystack = [
      String(element.number),
      element.symbol,
      element.nameZh,
      element.nameEn,
      ...element.aliases,
    ];
    return haystack.some((value) => normalize(value).includes(needle));
  });
}

/** 返回某分类下的元素（按原子序数）。 */
export function elementsByCategory(
  category: ElementCategory,
  elements: readonly ChemicalElement[] = ELEMENTS,
): ChemicalElement[] {
  return elements.filter((element) => element.category === category);
}
