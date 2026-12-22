/**
 * 纯客户端 OpenAI Chat Completions 封装（浏览器直连，BYOK）。
 * - 普通调用与 SSE 流式输出；
 * - `parseSseStream` 为纯函数：处理跨 chunk 拆包的 `data: {...}` 与 `[DONE]`；
 * - 401 / 403 / 429 / CORS / 网络异常转成清晰中文提示；
 * - 支持标准 `image_url` 多模态消息与 data URL 图片组装；
 * - 全程不经过作者服务器，也不会上报或记录用户 Key。
 */

export type AiRole = 'system' | 'user' | 'assistant';

export interface AiTextContentPart {
  type: 'text';
  text: string;
}

export interface AiImageUrlContentPart {
  type: 'image_url';
  image_url: {
    url: string;
    detail?: 'auto' | 'low' | 'high';
  };
}

export type AiMessageContentPart = AiTextContentPart | AiImageUrlContentPart;

export interface AiMessage {
  role: AiRole;
  content: string | AiMessageContentPart[];
}

export interface AiChatOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  messages: readonly AiMessage[];
  /** 默认 0.7 */
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** 便于单测注入；默认使用全局 fetch。 */
  fetchImpl?: typeof fetch;
}

export interface AiChatRequestBody {
  model: string;
  messages: AiMessage[];
  stream: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
}

export interface AiImageInput {
  /** 可以是 data URL，也可以是 https 图片地址。 */
  url: string;
  detail?: 'auto' | 'low' | 'high';
}

/**
 * AI 客户端错误码：
 * - config：配置缺失（Base URL / Key 等）
 * - http：服务端返回非 2xx（status 有效）
 * - network：网络不可达 / 被 CORS 拦截
 * - parse：响应无法解析
 * - server：服务端在响应体内返回 error 或流内 error 事件
 * - aborted：用户主动停止
 */
export type AiErrorCode = 'config' | 'http' | 'network' | 'parse' | 'server' | 'aborted';

export class AiClientError extends Error {
  readonly code: AiErrorCode;
  readonly status?: number;
  readonly detail?: string;

  constructor(code: AiErrorCode, message: string, status?: number, detail?: string) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 去掉末尾斜杠并拼接 /chat/completions；已包含完整路径时原样返回。 */
export function buildChatCompletionUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new AiClientError('config', '请先填写 AI 接口的 Base URL。');
  }
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

/** 构造请求头；空 Key 不发送 Authorization，避免把无用 / 过期头带给本地服务。 */
export function buildChatHeaders(options: {
  apiKey?: string;
  headers?: Record<string, string>;
  stream?: boolean;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: options.stream ? 'text/event-stream, application/json' : 'application/json',
  };
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    headers[name] = value;
  }
  const key = (options.apiKey ?? '').trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}

/** 只构造 OpenAI 兼容的请求体（纯函数，便于断言文本与多模态结构）。 */
export function buildChatCompletionBody(options: {
  model: string;
  messages: readonly AiMessage[];
  stream?: boolean;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
}): AiChatRequestBody {
  const messages: AiMessage[] = options.messages.map((message) => ({
    role: message.role,
    content: Array.isArray(message.content)
      ? message.content.map((part): AiMessageContentPart =>
          part.type === 'text'
            ? { type: 'text', text: part.text }
            : {
                type: 'image_url',
                image_url: part.image_url.detail
                  ? { url: part.image_url.url, detail: part.image_url.detail }
                  : { url: part.image_url.url },
              },
        )
      : message.content,
  }));
  const body: AiChatRequestBody = {
    model: options.model.trim(),
    messages,
    stream: options.stream ?? false,
  };
  if (options.temperature !== undefined) body.temperature = options.temperature;
  if (options.maxTokens !== undefined) body.max_tokens = options.maxTokens;
  if (options.topP !== undefined) body.top_p = options.topP;
  return body;
}

/** 构造完整请求（URL + init），供普通调用、流式调用与单测复用。 */
export function buildChatRequest(
  options: AiChatOptions,
  stream: boolean,
): { url: string; init: RequestInit } {
  if (!options.model.trim()) {
    throw new AiClientError('config', '请先填写模型名称。');
  }
  const url = buildChatCompletionUrl(options.baseUrl);
  const body = buildChatCompletionBody({
    model: options.model,
    messages: options.messages,
    stream,
    temperature: options.temperature,
    maxTokens: options.maxTokens,
    topP: options.topP,
  });
  const init: RequestInit = {
    method: 'POST',
    headers: buildChatHeaders({
      apiKey: options.apiKey,
      headers: options.headers,
      stream,
    }),
    body: JSON.stringify(body),
  };
  if (options.signal) init.signal = options.signal;
  return { url, init };
}

/** 把 base64 与 MIME 组装成 data URL（默认 image/jpeg）。 */
export function buildImageDataUrl(base64: string, mimeType = 'image/jpeg'): string {
  return `data:${mimeType};base64,${base64}`;
}

/**
 * 把图片文件转成 data URL 字符串：优先保留原始图片 MIME（image/jpeg、image/png 等），
 * 无类型时回落为 image/jpeg。使用 arrayBuffer + btoa，避免 FileReader 的事件时序差异。
 */
export async function imageFileToDataUrl(file: Blob & { type: string }): Promise<string> {
  const mime = file.type.startsWith('image/') ? file.type : 'image/jpeg';
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  let base64 = '';
  try {
    base64 = btoa(binary);
  } catch {
    throw new AiClientError('parse', '图片编码失败，请换一张较小的图片后重试。');
  }
  return buildImageDataUrl(base64, mime);
}

/** 组装带图片的标准多模态用户消息（先文字指令，再 image_url）。 */
export function buildVisionUserMessage(
  prompt: string,
  images: readonly AiImageInput[],
): AiMessage {
  const content: AiMessageContentPart[] = [{ type: 'text', text: prompt }];
  for (const image of images) {
    content.push({
      type: 'image_url',
      image_url: image.detail
        ? { url: image.url, detail: image.detail }
        : { url: image.url },
    });
  }
  return { role: 'user', content };
}

/** 常见 HTTP 状态码 → 清晰中文提示（详情会被截断后附上）。 */
export function describeHttpError(status: number, detail = ''): string {
  const trimmed = detail.trim();
  const suffix = trimmed ? `（服务端信息：${trimmed.slice(0, 200)}）` : '';
  if (status === 401) {
    return `API Key 无效或已过期（401）。请检查 Key 是否复制完整，或重新生成后再试。${suffix}`;
  }
  if (status === 403) {
    return `当前 API Key 无权访问该模型（403）。请确认账号已开通对应模型，或更换模型名称。${suffix}`;
  }
  if (status === 404) {
    return `接口或模型不存在（404）。请检查 Base URL 是否以 /v4 或 /v1 结尾，以及模型名称是否正确。${suffix}`;
  }
  if (status === 429) {
    return `请求过于频繁或免费额度已用尽（429）。请稍候片刻再试，并避免连续快速发送。${suffix}`;
  }
  if (status >= 500) {
    return `AI 服务暂时不可用（${status}）。请稍后重试，或更换模型 / 服务商。${suffix}`;
  }
  if (status === 400) {
    return `请求参数有误（400）。请检查模型名称、输入长度与图片格式。${suffix}`;
  }
  return `请求失败（${status}）${suffix || '，请稍后重试。'}`;
}

/** 从错误响应体里尽量提取一句可读的错误信息。 */
async function readErrorDetail(response: Response): Promise<string> {
  try {
    if (typeof response.text !== 'function') return '';
    const text = await response.text();
    if (!text) return '';
    try {
      const payload = JSON.parse(text) as unknown;
      return extractErrorMessage(payload) || text.slice(0, 200);
    } catch {
      return text.slice(0, 200);
    }
  } catch {
    return '';
  }
}

function extractErrorMessage(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return '';
  if (value.error !== undefined) {
    const nested = extractErrorMessage(value.error);
    if (nested) return nested;
  }
  const message = value.message ?? value.msg ?? value.detail;
  if (typeof message === 'string') return message;
  const code = value.code;
  if (typeof code === 'string') return code;
  return '';
}

function isAbortLike(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return error instanceof Error && error.name === 'AbortError';
}

function toRequestError(error: unknown, signal?: AbortSignal): AiClientError {
  if (isAbortLike(error, signal)) {
    return new AiClientError('aborted', '已停止生成。');
  }
  if (error instanceof AiClientError) return error;
  return new AiClientError(
    'network',
    '网络请求失败：请检查网络连接与 Base URL 是否正确，并确认服务端允许浏览器跨域访问（CORS）。本地 Ollama 需保持运行并允许跨域。',
  );
}

async function ensureResponseOk(response: Response): Promise<void> {
  if (response.ok) return;
  const detail = await readErrorDetail(response);
  throw new AiClientError('http', describeHttpError(response.status, detail), response.status, detail);
}

function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  let text = '';
  for (const part of content) {
    if (typeof part === 'string') {
      text += part;
    } else if (isRecord(part) && typeof part.text === 'string') {
      text += part.text;
    }
  }
  return text;
}

/** 非流式响应 / 流式 delta 的文本提取。 */
export function extractCompletionText(payload: unknown): string {
  if (!isRecord(payload)) return '';
  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const choice = choices[0];
  if (!isRecord(choice)) return '';
  if (isRecord(choice.message)) return contentToText(choice.message.content);
  return contentToText(choice.text);
}

function extractDeltaText(payload: Record<string, unknown>): string {
  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const choice = choices[0];
  if (!isRecord(choice)) return '';
  if (isRecord(choice.delta)) {
    const delta = contentToText(choice.delta.content);
    if (delta) return delta;
  }
  if (isRecord(choice.message)) {
    const text = contentToText(choice.message.content);
    if (text) return text;
  }
  return contentToText(choice.text);
}

export interface SseParseResult {
  /** 本次从缓冲区解析出的增量文本片段（按顺序）。 */
  deltas: string[];
  /** 流内 error 事件的消息（若有）。 */
  errors: string[];
  /** 是否遇到 [DONE]。 */
  done: boolean;
  /** 尚未以换行结束、需要与下一个 chunk 拼接的残余文本。 */
  remainder: string;
}

/**
 * 纯函数 SSE 解析器：接收「累计缓冲区」，返回可消费的增量与剩余未完成片段。
 * - 以 `data:` 开头的行解析为 OpenAI 流式 JSON；
 * - 支持 `[DONE]`；
 * - 行尾恰好落在 chunk 边界时，完整 JSON / [DONE] 会被立即消费，不完整的保留在 remainder 中，
 *   调用方只需 `buffer = result.remainder`，再拼接下一 chunk 即可正确应对任意分片。
 */
export function parseSseStream(text: string): SseParseResult {
  const result: SseParseResult = { deltas: [], errors: [], done: false, remainder: '' };

  const consumeLine = (line: string): boolean => {
    const clean = line.endsWith('\r') ? line.slice(0, -1) : line;
    if (!clean || clean.startsWith(':') || !clean.startsWith('data:')) return false;
    const payload = clean.slice(5).trim();
    if (!payload) return false;
    if (payload === '[DONE]') {
      result.done = true;
      return true;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(payload) as unknown;
    } catch {
      // 可能是跨 chunk 的未完成 JSON，保留给下一次拼接
      return false;
    }
    if (!isRecord(parsed)) return true;
    if (parsed.error !== undefined) {
      result.errors.push(extractErrorMessage(parsed.error) || '未知错误');
      return true;
    }
    const delta = extractDeltaText(parsed);
    if (delta) result.deltas.push(delta);
    return true;
  };

  const lines = text.split('\n');
  let remainder = lines.pop() ?? '';
  for (const line of lines) {
    consumeLine(line);
  }
  if (remainder) {
    // 末尾没有换行：若已是完整的 data 事件则立即消费，否则保留等待后续 chunk
    if (consumeLine(remainder)) remainder = '';
  }

  result.remainder = remainder;
  return result;
}

function resolveFetch(fetchImpl: typeof fetch | undefined): typeof fetch {
  const impl = fetchImpl ?? globalThis.fetch;
  if (typeof impl !== 'function') {
    throw new AiClientError('network', '当前运行环境不支持 fetch，请使用现代浏览器。');
  }
  return impl;
}

/** 普通（非流式）Chat Completions 调用，返回完整文本。 */
export async function createChatCompletion(options: AiChatOptions): Promise<string> {
  const { url, init } = buildChatRequest(options, false);
  let response: Response;
  try {
    response = await resolveFetch(options.fetchImpl)(url, init);
  } catch (error) {
    throw toRequestError(error, options.signal);
  }
  await ensureResponseOk(response);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AiClientError('parse', 'AI 返回的内容不是合法 JSON，无法解析。');
  }
  if (isRecord(payload) && payload.error !== undefined) {
    const message = extractErrorMessage(payload.error) || '未知错误';
    throw new AiClientError('server', `AI 服务返回错误：${message}`, undefined, message);
  }
  return extractCompletionText(payload);
}

/**
 * SSE 流式 Chat Completions 调用：
 * 每次收到增量都会回调 onDelta，并返回累计的完整文本；调用方可通过 AbortSignal 停止。
 */
export async function streamChatCompletion(
  options: AiChatOptions,
  onDelta?: (delta: string) => void,
): Promise<string> {
  const { url, init } = buildChatRequest(options, true);
  let response: Response;
  try {
    response = await resolveFetch(options.fetchImpl)(url, init);
  } catch (error) {
    throw toRequestError(error, options.signal);
  }
  await ensureResponseOk(response);

  let buffer = '';
  let content = '';
  let done = false;
  const decoder = new TextDecoder();

  const consume = (text: string): void => {
    buffer += text;
    const parsed = parseSseStream(buffer);
    buffer = parsed.remainder;
    for (const delta of parsed.deltas) {
      content += delta;
      onDelta?.(delta);
    }
    if (parsed.errors.length > 0) {
      throw new AiClientError('server', `AI 服务返回错误：${parsed.errors[0]}`);
    }
    if (parsed.done) done = true;
  };

  try {
    if (response.body) {
      const reader = response.body.getReader();
      try {
        while (!done) {
          const chunk = await reader.read();
          if (chunk.done) break;
          if (chunk.value) consume(decoder.decode(chunk.value, { stream: true }));
        }
      } finally {
        if (done) {
          try {
            await reader.cancel();
          } catch {
            // 忽略取消失败
          }
        } else {
          try {
            reader.releaseLock();
          } catch {
            // 忽略释放失败
          }
        }
      }
      const tail = decoder.decode();
      if (tail) consume(tail);
      if (!done && buffer.trim()) consume('\n');
    } else {
      const text = await response.text();
      consume(text);
      if (!done && buffer.trim()) consume('\n');
    }
  } catch (error) {
    if (error instanceof AiClientError) throw error;
    throw toRequestError(error, options.signal);
  }

  if (options.signal?.aborted && !done) {
    throw new AiClientError('aborted', '已停止生成。');
  }
  return content;
}

/** 是否为用户主动取消（供 UI 区分「已停止」与真正的错误）。 */
export function isAiAbortError(error: unknown): boolean {
  return error instanceof AiClientError && error.code === 'aborted';
}

/** 把客户端错误转成可直接展示的中文提示。 */
export function getAiErrorMessage(error: unknown): string {
  if (error instanceof AiClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return '发生未知错误，请稍后重试。';
}
