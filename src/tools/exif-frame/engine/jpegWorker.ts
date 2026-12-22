import { encode } from '@jsquash/jpeg';
import { buildJpegEncodeOptions } from './jpegOptions';

/**
 * ES Module Web Worker：在后台线程用 MozJPEG WASM 编码，杜绝主线程卡顿。
 * 编码与二进制元数据回写完全解耦：Worker 只返回纯 JPEG 字节流。
 */

interface EncodeRequest {
  id: number;
  pixels: ArrayBuffer;
  width: number;
  height: number;
  quality: number;
}

interface EncodeSuccess {
  id: number;
  buffer: ArrayBuffer;
}

interface EncodeFailure {
  id: number;
  error: string;
}

type EncodeResponse = EncodeSuccess | EncodeFailure;

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<EncodeRequest>) => void) | null;
  postMessage: (message: EncodeResponse, transfer?: Transferable[]) => void;
};

scope.onmessage = async (event: MessageEvent<EncodeRequest>) => {
  const { id, pixels, width, height, quality } = event.data;
  try {
    // jsquash 只读取 data / width / height，无需依赖 worker 中的 ImageData 构造器。
    const image = {
      data: new Uint8ClampedArray(pixels),
      width,
      height,
    } as ImageData;
    const result = await encode(image, buildJpegEncodeOptions(quality));
    const buffer: ArrayBuffer = result;
    const response: EncodeSuccess = { id, buffer };
    scope.postMessage(response, [buffer]);
  } catch (error) {
    const response: EncodeFailure = { id, error: error instanceof Error ? error.message : String(error) };
    scope.postMessage(response);
  }
};
