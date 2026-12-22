import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PARKING_CONFIG,
  PARKING_STYLES,
  PARKING_STYLE_MAP,
  computeParkingCardLayout,
  formatPhoneForCard,
  sanitizeParkingConfig,
} from './parking';

describe('parking-card 纯逻辑', () => {
  it('三套风格齐全且对齐方式不同', () => {
    expect(PARKING_STYLES.map((style) => style.id)).toEqual(['dark-luxury', 'swiss-white', 'warm-yellow']);
    expect(PARKING_STYLE_MAP['dark-luxury'].align).toBe('center');
    expect(PARKING_STYLE_MAP['swiss-white'].align).toBe('left');
    expect(PARKING_STYLE_MAP['warm-yellow'].align).toBe('center');
  });

  it('1440 × 1920 基准布局按比例缩放', () => {
    const full = computeParkingCardLayout(1440, 1920, 'dark-luxury');
    expect(full.scale).toBe(1);
    expect(full.paddingX).toBe(120);
    expect(full.titleFont).toBe(118);
    expect(full.pillHeight).toBe(210);

    const half = computeParkingCardLayout(720, 960, 'swiss-white');
    expect(half.scale).toBe(0.5);
    expect(half.paddingX).toBe(60);
    expect(half.titleFont).toBe(59);
    expect(half.phoneY).toBe(475);
    expect(half.align).toBe('left');

    // 非法尺寸回落基准值
    expect(computeParkingCardLayout(0, -1, 'dark-luxury').scale).toBe(1);
  });

  it('手机号 3-4-4 格式化并兼容 +86', () => {
    expect(formatPhoneForCard('13800138000')).toBe('138 0013 8000');
    expect(formatPhoneForCard('138-0013-8000')).toBe('138 0013 8000');
    expect(formatPhoneForCard('+86 13800138000')).toBe('+86 138 0013 8000');
    expect(formatPhoneForCard('021-12345678')).toBe('021-12345678');
    expect(formatPhoneForCard('')).toBe('');
  });

  it('配置收敛对坏字段回落默认值', () => {
    expect(sanitizeParkingConfig(null)).toEqual(DEFAULT_PARKING_CONFIG);
    const sanitized = sanitizeParkingConfig({
      phone: ' 13900000000 ',
      plate: ' 京a12345 ',
      slogan: '',
      style: 'neon',
    });
    expect(sanitized.phone).toBe('13900000000');
    expect(sanitized.plate).toBe('京a12345');
    expect(sanitized.slogan).toBe(DEFAULT_PARKING_CONFIG.slogan);
    expect(sanitized.style).toBe('dark-luxury');
    expect(sanitizeParkingConfig({ phone: 123, plate: null, slogan: 42, style: 'swiss-white' }).style).toBe(
      'swiss-white',
    );
  });
});
