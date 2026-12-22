import type { LogoMode } from '../types';

/**
 * 官方矢量品牌标注册表。
 * 严禁手画 / 重绘 SVG：所有条目仅指向 public/brand-logos/ 下已入库的静态官方文件。
 * 来源：HiSeatown/Camera-Logos-SVG。
 */
export interface BrandLogo {
  id: string;
  label: string;
  aliases: string[];
  colorUrl?: string;
  whiteUrl?: string;
  blackUrl?: string;
}

const p = (file: string): string => `/brand-logos/${file}`;

export const BRAND_LOGOS: readonly BrandLogo[] = [
  {
    id: 'nikon',
    label: 'Nikon',
    aliases: ['nikon'],
    colorUrl: p('nikon-icon-color.svg'),
    whiteUrl: p('nikon-white.svg'),
    blackUrl: p('nikon-black.svg'),
  },
  {
    id: 'canon',
    label: 'Canon',
    aliases: ['canon'],
    colorUrl: p('canon-color.svg'),
    whiteUrl: p('canon-white.svg'),
    blackUrl: p('canon-black.svg'),
  },
  {
    id: 'sony',
    label: 'Sony',
    aliases: ['sony'],
    whiteUrl: p('sony-white.svg'),
    blackUrl: p('sony-black.svg'),
  },
  {
    id: 'sony-alpha',
    label: 'Sony Alpha',
    aliases: ['sony alpha', 'alpha', 'ilce'],
    whiteUrl: p('sony-alpha-white.svg'),
    blackUrl: p('sony-alpha-black.svg'),
  },
  {
    id: 'fujifilm',
    label: 'Fujifilm',
    aliases: ['fujifilm', 'fuji'],
    colorUrl: p('fujifilm-color.svg'),
    whiteUrl: p('fujifilm-white.svg'),
    blackUrl: p('fujifilm-black.svg'),
  },
  {
    id: 'leica',
    label: 'Leica',
    aliases: ['leica'],
    colorUrl: p('leica-color.svg'),
    whiteUrl: p('leica-white.svg'),
    blackUrl: p('leica-black.svg'),
  },
  {
    id: 'hasselblad',
    label: 'Hasselblad',
    aliases: ['hasselblad'],
    whiteUrl: p('hasselblad-white.svg'),
    blackUrl: p('hasselblad-black.svg'),
  },
  {
    id: 'apple',
    label: 'Apple',
    aliases: ['apple'],
    whiteUrl: p('apple-white.svg'),
    blackUrl: p('apple-black.svg'),
  },
  {
    id: 'xiaomi',
    label: 'Xiaomi',
    aliases: ['xiaomi', 'mi'],
    colorUrl: p('xiaomi-color.svg'),
    whiteUrl: p('xiaomi-white.svg'),
    blackUrl: p('xiaomi-black.svg'),
  },
  {
    id: 'panasonic',
    label: 'Panasonic / Lumix',
    aliases: ['panasonic', 'lumix'],
    colorUrl: p('panasonic-color.svg'),
    whiteUrl: p('lumix-white.svg'),
    blackUrl: p('lumix-black.svg'),
  },
  {
    id: 'ricoh',
    label: 'Ricoh',
    aliases: ['ricoh', 'pentax'],
    colorUrl: p('ricoh-color.svg'),
  },
  {
    id: 'sigma',
    label: 'Sigma',
    aliases: ['sigma'],
    whiteUrl: p('sigma-white.svg'),
    blackUrl: p('sigma-black.svg'),
  },
  {
    id: 'dji',
    label: 'DJI',
    aliases: ['dji'],
    whiteUrl: p('dji-white.svg'),
    blackUrl: p('dji-black.svg'),
  },
  {
    id: 'oppo',
    label: 'OPPO',
    aliases: ['oppo'],
    colorUrl: p('oppo-color.svg'),
    whiteUrl: p('oppo-white.svg'),
    blackUrl: p('oppo-black.svg'),
  },
  {
    id: 'vivo',
    label: 'vivo',
    aliases: ['vivo'],
    colorUrl: p('vivo-color.svg'),
    whiteUrl: p('vivo-white.svg'),
    blackUrl: p('vivo-black.svg'),
  },
  {
    id: 'huawei',
    label: 'HUAWEI',
    aliases: ['huawei'],
    colorUrl: p('huawei-color.svg'),
    whiteUrl: p('huawei-white.svg'),
    blackUrl: p('huawei-black.svg'),
  },
  {
    id: 'zeiss',
    label: 'ZEISS',
    aliases: ['zeiss'],
    colorUrl: p('zeiss-color.svg'),
    whiteUrl: p('zeiss-white.svg'),
    blackUrl: p('zeiss-black.svg'),
  },
  {
    id: 'oneplus',
    label: 'OnePlus',
    aliases: ['oneplus', 'one plus'],
    colorUrl: p('oneplus-color.svg'),
    whiteUrl: p('oneplus-white.svg'),
    blackUrl: p('oneplus-black.svg'),
  },
  {
    id: 'gopro',
    label: 'GoPro',
    aliases: ['gopro', 'go pro'],
    colorUrl: p('gopro-color.svg'),
    whiteUrl: p('gopro-white.svg'),
    blackUrl: p('gopro-black.svg'),
  },
  {
    id: 'insta360',
    label: 'Insta360',
    aliases: ['insta360', 'insta 360'],
    whiteUrl: p('insta360-white.svg'),
    blackUrl: p('insta360-black.svg'),
  },
];

export const NO_LOGO = 'none';

/** 大小写不敏感、模糊匹配 Make / Model，返回最合适的品牌标识。 */
export function matchBrandLogo(make: string, model: string): BrandLogo | null {
  const text = `${make} ${model}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  let best: BrandLogo | null = null;
  let bestLength = 0;
  for (const logo of BRAND_LOGOS) {
    for (const alias of logo.aliases) {
      const normalized = alias.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
      if (!normalized) continue;
      // 同分时靠后的细分品牌优先（如 Sony Alpha 的 ILCE 优先于泛化的 Sony）。
      if (text.includes(normalized) && normalized.length >= bestLength) {
        best = logo;
        bestLength = normalized.length;
      }
    }
  }
  return best;
}

export function findBrandLogo(id: string): BrandLogo | null {
  if (!id || id === 'auto' || id === NO_LOGO) return null;
  return BRAND_LOGOS.find((logo) => logo.id === id) ?? null;
}

/**
 * 按模式与底色选择真实 SVG 路径。
 * - brand：优先官方原色；无原色文件时按底色回退白/黑版本。
 * - mono：深底用白、浅底用黑；缺失时回退到任意可用版本。
 * - none：不显示。
 */
export function resolveLogoUrl(
  logo: BrandLogo,
  mode: LogoMode,
  darkBackground: boolean,
): string | null {
  if (mode === 'none') return null;
  if (mode === 'brand') {
    return logo.colorUrl ?? (darkBackground ? logo.whiteUrl : logo.blackUrl)
      ?? logo.whiteUrl ?? logo.blackUrl ?? null;
  }
  return (darkBackground ? logo.whiteUrl : logo.blackUrl)
    ?? logo.blackUrl ?? logo.whiteUrl ?? logo.colorUrl ?? null;
}

/** 品牌选择器预览用：优先官方原色，其次白/黑版本。 */
export function logoPreviewUrl(logo: BrandLogo): string | null {
  return logo.colorUrl ?? logo.blackUrl ?? logo.whiteUrl ?? null;
}
