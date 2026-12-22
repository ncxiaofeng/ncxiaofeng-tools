import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ExifSnapshot } from '../engine/exifParser';
import { defaultOverrides } from '../types';
import { FieldControls } from './FieldControls';

const exif: ExifSnapshot = {
  make: 'NIKON',
  rawMake: 'NIKON CORPORATION',
  model: 'NIKON D7000',
  lens: '',
  focalLength: '300mm',
  focalLength35: '450mm',
  aperture: 'f/11',
  shutter: '1/125s',
  iso: 'ISO100',
  dateTime: '2023.01.08 00:05',
  colorSpace: 'sRGB',
  hasP3Profile: false,
  hasGps: false,
  raw: {},
};

describe('FieldControls 标签唯一性', () => {
  it('35mm 等效焦距开关只渲染一个可见标签', () => {
    render(
      <FieldControls
        exif={exif}
        overrides={defaultOverrides()}
        use35mm={false}
        onChange={() => {}}
        onUse35mmChange={() => {}}
      />,
    );

    expect(screen.getAllByText('使用 35mm 等效焦距')).toHaveLength(1);
    expect(screen.getByRole('switch', { name: '使用 35mm 等效焦距' })).toBeInTheDocument();
  });

  it('每个字段标签只渲染一次，开关只通过 aria-label 命名', () => {
    render(
      <FieldControls
        exif={exif}
        overrides={defaultOverrides()}
        use35mm
        onChange={() => {}}
        onUse35mmChange={() => {}}
      />,
    );

    for (const label of ['品牌', '机型', '镜头', '焦距', '光圈', '快门', 'ISO', '拍摄日期']) {
      expect(screen.getAllByText(label), `${label} 不应重复渲染`).toHaveLength(1);
      expect(screen.getByRole('switch', { name: `显示${label}` })).toBeInTheDocument();
    }
    expect(screen.getByPlaceholderText('450mm')).toBeInTheDocument();
  });
});
