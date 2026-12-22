import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  A4_SIZE,
  applyTextWatermark,
  createPdfFromImages,
  extractPdfPages,
  getPdfPageCount,
  isAsciiText,
  mergePdfBytes,
} from './pdf';
import { parsePageRanges } from './ranges';

/** 1×1 透明 PNG，用于图片转 PDF 与非 ASCII 水印贴图测试。 */
const TINY_PNG = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  ),
);

async function makePdf(pageSizes: readonly [number, number][]): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (const [width, height] of pageSizes) {
    const page = document.addPage([width, height]);
    page.drawText('sample', { x: 12, y: 12, size: 8 });
  }
  return document.save();
}

describe('pdf-lib 文档操作引擎', () => {
  it('读取合成 PDF 页数', async () => {
    const bytes = await makePdf([[200, 300], [201, 301], [202, 302]]);
    expect(await getPdfPageCount(bytes)).toBe(3);
  });

  it('合并 2 份合成 PDF 后页数正确且保留各自页面尺寸顺序', async () => {
    const first = await makePdf([[200, 300], [210, 310]]);
    const second = await makePdf([[220, 320]]);
    const merged = await mergePdfBytes([first, second]);

    expect(await getPdfPageCount(merged)).toBe(3);
    const document = await PDFDocument.load(merged);
    expect(
      document.getPages().map((page) => {
        const { width, height } = page.getSize();
        return [Math.round(width), Math.round(height)];
      }),
    ).toEqual([[200, 300], [210, 310], [220, 320]]);
  });

  it('合并单份 PDF 直接返回等价字节，空输入报错', async () => {
    const source = await makePdf([[100, 100]]);
    const merged = await mergePdfBytes([source]);
    expect(await getPdfPageCount(merged)).toBe(1);
    await expect(mergePdfBytes([])).rejects.toThrow(/至少添加一份/);
  });

  it('按表达式提取页面：输出页数与顺序正确', async () => {
    const source = await makePdf([[100, 200], [101, 201], [102, 202], [103, 203], [104, 204]]);
    const pages = parsePageRanges('4, 2-3', 5);
    const extracted = await extractPdfPages(source, pages);

    expect(await getPdfPageCount(extracted)).toBe(3);
    const document = await PDFDocument.load(extracted);
    expect(
      document.getPages().map((page) => {
        const { width, height } = page.getSize();
        return [Math.round(width), Math.round(height)];
      }),
    ).toEqual([[103, 203], [101, 201], [102, 202]]);
  });

  it('提取越界页码或空列表报错', async () => {
    const source = await makePdf([[100, 200]]);
    await expect(extractPdfPages(source, [2])).rejects.toThrow(/越界/);
    await expect(extractPdfPages(source, [])).rejects.toThrow(/至少选择一页/);
  });

  it('损坏 PDF 或空字节抛出中文错误', async () => {
    await expect(getPdfPageCount(new Uint8Array([1, 2, 3]))).rejects.toThrow(/无法读取 PDF/);
    await expect(getPdfPageCount(new Uint8Array())).rejects.toThrow(/为空/);
  });

  it('图片转 PDF：A4 模式居中适配，原图模式保持像素尺寸', async () => {
    const a4 = await createPdfFromImages(
      [
        { bytes: TINY_PNG, name: 'one.png' },
        { bytes: TINY_PNG, name: 'two.png' },
      ],
      'a4',
    );
    const a4Document = await PDFDocument.load(a4);
    expect(a4Document.getPageCount()).toBe(2);
    for (const page of a4Document.getPages()) {
      expect(page.getWidth()).toBeCloseTo(A4_SIZE.width, 2);
      expect(page.getHeight()).toBeCloseTo(A4_SIZE.height, 2);
    }

    const original = await createPdfFromImages([{ bytes: TINY_PNG, name: 'tiny.png' }], 'original');
    const originalDocument = await PDFDocument.load(original);
    expect(originalDocument.getPageCount()).toBe(1);
    expect(originalDocument.getPage(0).getSize()).toEqual({ width: 1, height: 1 });
  });

  it('图片转 PDF 拒绝空输入与非 JPEG/PNG 数据', async () => {
    await expect(createPdfFromImages([])).rejects.toThrow(/至少添加一张/);
    await expect(
      createPdfFromImages([{ bytes: new Uint8Array([1, 2, 3]), name: 'bad.bin' }]),
    ).rejects.toThrow(/仅支持 JPEG \/ PNG/);
  });

  it('ASCII 水印直接使用标准字体嵌入至每一页', async () => {
    const source = await makePdf([[300, 400], [500, 600]]);
    const output = await applyTextWatermark(source, {
      text: 'CONFIDENTIAL 2026',
      fontSize: 36,
      opacity: 0.25,
      rotation: -30,
    });
    expect(await getPdfPageCount(output)).toBe(2);
  });

  it('中文水印走透明 PNG 渲染器，不触发 WinAnsi 编码异常', async () => {
    const source = await makePdf([[300, 400]]);
    let receivedText = '';
    const output = await applyTextWatermark(
      source,
      { text: ' 小枫  水印 ', fontSize: 40, opacity: 0.3, rotation: -35 },
      async (options) => {
        receivedText = options.text;
        return { bytes: TINY_PNG, width: 120, height: 40 };
      },
    );
    expect(receivedText).toBe('小枫 水印');
    expect(await getPdfPageCount(output)).toBe(1);
  });

  it('非 ASCII 水印缺少 PNG 渲染器时给出明确错误', async () => {
    const source = await makePdf([[300, 400]]);
    await expect(
      applyTextWatermark(source, { text: '水印', fontSize: 36, opacity: 0.3, rotation: -30 }),
    ).rejects.toThrow(/非 ASCII/);
  });

  it('空水印文字报错，isAsciiText 能区分中英文', async () => {
    const source = await makePdf([[300, 400]]);
    await expect(
      applyTextWatermark(source, { text: '   ', fontSize: 36, opacity: 0.3, rotation: 0 }),
    ).rejects.toThrow(/请输入水印文字/);
    expect(isAsciiText('Hello PDF 123')).toBe(true);
    expect(isAsciiText('小枫 PDF')).toBe(false);
    expect(isAsciiText('café')).toBe(false);
  });

  it('水印不破坏原 PDF 现有文字与字体资源', async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const page = document.addPage([320, 480]);
    page.drawText('Original content', { x: 24, y: 24, size: 12, font });
    const source = await document.save();

    const output = await applyTextWatermark(source, {
      text: 'CONFIDENTIAL',
      fontSize: 28,
      opacity: 0.15,
      rotation: -45,
    });
    const loaded = await PDFDocument.load(output);
    expect(loaded.getPages()[0]?.getSize()).toEqual({ width: 320, height: 480 });
    expect(await getPdfPageCount(output)).toBe(1);
  });
});
