import { buildJpegEncodeOptions } from './jpegOptions';

/** 主线程侧的 MozJPEG 编码入口：优先 ES Worker，环境不支持时安全回退主线程动态导入。 */

export interface RasterImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (value: Uint8Array) => void; reject: (error: Error) => void }>();
let fallbackPromise: Promise<typeof import('@jsquash/jpeg')> | null = null;

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./jpegWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ id: number; buffer?: ArrayBuffer; error?: string }>) => {
      const entry = pending.get(event.data.id);
      if (!entry) return;
      pending.delete(event.data.id);
      if (event.data.buffer) entry.resolve(new Uint8Array(event.data.buffer));
      else entry.reject(new Error(event.data.error ?? 'JPEG Worker 编码失败'));
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || 'JPEG Worker 运行异常');
      for (const entry of pending.values()) entry.reject(error);
      pending.clear();
      worker?.terminate();
      worker = null;
    };
    return worker;
  } catch {
    return null;
  }
}

async function encodeOnMainThread(image: RasterImage, quality: number): Promise<Uint8Array> {
  fallbackPromise ??= import('@jsquash/jpeg');
  const { encode } = await fallbackPromise;
  const result = await encode(image as ImageData, buildJpegEncodeOptions(quality));
  return new Uint8Array(result);
}

export async function encodeJpeg(image: RasterImage, quality: number): Promise<Uint8Array> {
  const activeWorker = getWorker();
  if (!activeWorker) return encodeOnMainThread(image, quality);

  const id = nextId++;
  const pixels = image.data.slice().buffer;
  return new Promise<Uint8Array>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    activeWorker.postMessage(
      { id, pixels, width: image.width, height: image.height, quality },
      [pixels],
    );
  });
}
