/**
 * 16 个主流相机品牌纯矢量 SVG 标识。
 * 所有路径使用 currentColor，渲染前由 tintLogo() 替换为模板前景色，自动适配浅/深底。
 */

export interface BrandLogo {
  id: string;
  label: string;
  svg: string;
  aliases: string[];
}

function wordmark(label: string, mark: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 32" fill="none"><g fill="currentColor">${mark}<text x="42" y="23" font-family="Arial,Helvetica,sans-serif" font-size="19" font-weight="700" letter-spacing="1.2">${label}</text></g></svg>`;
}

export const BRAND_LOGOS: readonly BrandLogo[] = [
  { id: 'nikon', label: 'Nikon', aliases: ['nikon'], svg: wordmark('NIKON', '<circle cx="20" cy="16" r="12" stroke="currentColor" stroke-width="3"/><circle cx="20" cy="16" r="5"/>') },
  { id: 'canon', label: 'Canon', aliases: ['canon'], svg: wordmark('Canon', '<rect x="6" y="6" width="28" height="20" rx="6" stroke="currentColor" stroke-width="3"/><path d="M12 22 26 10" stroke="currentColor" stroke-width="3"/>') },
  { id: 'sony', label: 'SONY', aliases: ['sony'], svg: wordmark('SONY', '<path d="M6 6h28v4H10v6h20v4H10v6h24v4H6z"/>') },
  { id: 'fujifilm', label: 'FUJIFILM', aliases: ['fujifilm', 'fuji'], svg: wordmark('FUJIFILM', '<circle cx="20" cy="16" r="12" stroke="currentColor" stroke-width="3"/><circle cx="20" cy="16" r="3"/>') },
  { id: 'leica', label: 'Leica', aliases: ['leica'], svg: wordmark('Leica', '<circle cx="20" cy="16" r="11" stroke="currentColor" stroke-width="4"/><circle cx="20" cy="16" r="3"/>') },
  { id: 'apple', label: 'Apple', aliases: ['apple'], svg: wordmark('Apple', '<path d="M22 7c-4 0-6 3-6 6 0 4 3 5 3 9 0 2-2 4-4 4-1 0-2-1-3-2-2 3 0 6 3 6 4 0 7-4 7-8 0-3-2-5-2-8 0-3 2-4 2-7z"/><path d="M22 5c0-2 2-3 4-3 0 2-2 4-4 4z"/>') },
  { id: 'xiaomi', label: 'Xiaomi', aliases: ['xiaomi', 'mi'], svg: wordmark('Xiaomi', '<rect x="5" y="5" width="30" height="22" rx="7" stroke="currentColor" stroke-width="3"/><path d="M13 11v10M27 11v10" stroke="currentColor" stroke-width="3"/>') },
  { id: 'hasselblad', label: 'Hasselblad', aliases: ['hasselblad'], svg: wordmark('Hasselblad', '<circle cx="20" cy="16" r="12" stroke="currentColor" stroke-width="3"/><path d="M14 8v16M26 8v16M14 16h12" stroke="currentColor" stroke-width="3"/>') },
  { id: 'olympus', label: 'OLYMPUS', aliases: ['olympus', 'om system', 'om'], svg: wordmark('OLYMPUS', '<circle cx="20" cy="16" r="12" stroke="currentColor" stroke-width="3"/><path d="M12 19c4-9 12-9 16 0" stroke="currentColor" stroke-width="3"/>') },
  { id: 'panasonic', label: 'Panasonic', aliases: ['panasonic', 'lumix'], svg: wordmark('Panasonic', '<rect x="6" y="7" width="28" height="18" stroke="currentColor" stroke-width="3"/><path d="M12 16h16" stroke="currentColor" stroke-width="3"/>') },
  { id: 'pentax', label: 'PENTAX', aliases: ['pentax', 'ricoh'], svg: wordmark('PENTAX', '<path d="M8 24 20 7l12 17" stroke="currentColor" stroke-width="3"/><circle cx="20" cy="18" r="3"/>') },
  { id: 'sigma', label: 'SIGMA', aliases: ['sigma'], svg: wordmark('SIGMA', '<path d="M8 24 16 8h8l8 16" stroke="currentColor" stroke-width="3"/><path d="M13 18h14" stroke="currentColor" stroke-width="3"/>') },
  { id: 'dji', label: 'DJI', aliases: ['dji'], svg: wordmark('DJI', '<path d="M20 4v24M8 16h24" stroke="currentColor" stroke-width="4"/><circle cx="20" cy="16" r="5" fill="currentColor"/>') },
  { id: 'oppo', label: 'OPPO', aliases: ['oppo'], svg: wordmark('OPPO', '<circle cx="20" cy="16" r="12" stroke="currentColor" stroke-width="3"/><path d="M12 16h16" stroke="currentColor" stroke-width="3"/>') },
  { id: 'vivo', label: 'vivo', aliases: ['vivo'], svg: wordmark('vivo', '<path d="M6 8h10c8 0 8 16 0 16H6V8z" stroke="currentColor" stroke-width="3"/><path d="M26 8h8v16h-8" stroke="currentColor" stroke-width="3"/>') },
  { id: 'huawei', label: 'HUAWEI', aliases: ['huawei'], svg: wordmark('HUAWEI', '<path d="M20 4 34 12v8L20 28 6 20v-8z" stroke="currentColor" stroke-width="3"/><path d="M20 11 27 16l-7 5-7-5z"/>') },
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
      if (text.includes(normalized) && normalized.length > bestLength) {
        best = logo;
        bestLength = normalized.length;
      }
    }
  }
  return best;
}

/** 将 currentColor 替换为具体前景色，生成可直接用作 data URL 的 SVG。 */
export function tintLogo(logo: BrandLogo, color: string): string {
  return logo.svg.replaceAll('currentColor', color);
}

export function logoDataUrl(logo: BrandLogo, color: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(tintLogo(logo, color))}`;
}
