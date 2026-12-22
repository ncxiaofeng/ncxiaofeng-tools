import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRAND_LOGOS,
  findBrandLogo,
  logoPreviewUrl,
  matchBrandLogo,
  resolveLogoUrl,
} from './brandLogos';

const logoDir = resolve(process.cwd(), 'public/brand-logos');

describe('官方品牌 SVG 注册表', () => {
  it('每个品牌条目指向的文件都真实存在于 public/brand-logos/', () => {
    expect(BRAND_LOGOS.length).toBeGreaterThanOrEqual(16);
    for (const logo of BRAND_LOGOS) {
      const urls = [logo.colorUrl, logo.whiteUrl, logo.blackUrl].filter(
        (url): url is string => Boolean(url),
      );
      expect(urls.length, `${logo.id} 至少需要一个官方 SVG`).toBeGreaterThan(0);
      for (const url of urls) {
        expect(url.startsWith('/brand-logos/'), `${logo.id} 必须使用静态官方路径`).toBe(true);
        expect(existsSync(resolve(logoDir, basename(url))), `${url} 不存在`).toBe(true);
      }
    }
  });

  it('Nikon 使用经典黄底方标，并具备白/黑单色版本', () => {
    const nikon = findBrandLogo('nikon');
    expect(nikon?.colorUrl).toBe('/brand-logos/nikon-icon-color.svg');
    expect(nikon?.whiteUrl).toBe('/brand-logos/nikon-white.svg');
    expect(nikon?.blackUrl).toBe('/brand-logos/nikon-black.svg');
  });

  it('brand 模式优先原色，缺失原色时按底色回退；mono 模式深白浅黑', () => {
    const nikon = findBrandLogo('nikon')!;
    expect(resolveLogoUrl(nikon, 'brand', true)).toBe('/brand-logos/nikon-icon-color.svg');
    expect(resolveLogoUrl(nikon, 'mono', true)).toBe('/brand-logos/nikon-white.svg');
    expect(resolveLogoUrl(nikon, 'mono', false)).toBe('/brand-logos/nikon-black.svg');
    expect(resolveLogoUrl(nikon, 'none', true)).toBeNull();

    const sony = findBrandLogo('sony')!;
    expect(resolveLogoUrl(sony, 'brand', true)).toBe('/brand-logos/sony-white.svg');
    expect(resolveLogoUrl(sony, 'brand', false)).toBe('/brand-logos/sony-black.svg');
    expect(logoPreviewUrl(sony)).toBe('/brand-logos/sony-black.svg');
  });

  it('按 Make / Model 模糊匹配，Sony Alpha 比 Sony 更精确', () => {
    expect(matchBrandLogo('NIKON CORPORATION', 'NIKON D5100')?.id).toBe('nikon');
    expect(matchBrandLogo('FUJIFILM', 'X-T5')?.id).toBe('fujifilm');
    expect(matchBrandLogo('SONY', 'ILCE-7M4')?.id).toBe('sony-alpha');
    expect(matchBrandLogo('', '')).toBeNull();
  });
});
