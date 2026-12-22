import { describe, expect, it, vi } from 'vitest';
import {
  AiClientError,
  buildChatCompletionBody,
  buildChatCompletionUrl,
  buildChatHeaders,
  buildChatRequest,
  buildImageDataUrl,
  buildVisionUserMessage,
  createChatCompletion,
  extractCompletionText,
  imageFileToDataUrl,
  parseSseStream,
  streamChatCompletion,
  type AiChatOptions,
} from './client';
import {
  AI_CONFIG_STORAGE_KEY,
  apiKeyForRequest,
  defaultAiConfig,
  isAiConfigReady,
  loadAiConfig,
  loadAiConfigFor,
  maskApiKey,
  saveAiConfig,
} from './config';
import { AI_PROVIDER_MAP, AI_PROVIDERS, getAiProviderPreset } from './providers';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function sseResponse(chunks: readonly string[]): Response {
  const encoder = new TextEncoder();
  let index = 0;
  const reader = {
    read: async () => {
      if (index >= chunks.length) return { done: true, value: undefined };
      const value = encoder.encode(chunks[index]!);
      index += 1;
      return { done: false, value };
    },
    cancel: async () => undefined,
    releaseLock: () => undefined,
  };
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: { getReader: () => reader },
    text: async () => chunks.join(''),
    json: async () => {
      throw new Error('SSE 响应不是 JSON');
    },
  } as unknown as Response;
}

const BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';
const MODEL = 'glm-4.7-flash';

function baseOptions(overrides: Partial<AiChatOptions> = {}): AiChatOptions {
  return {
    baseUrl: BASE_URL,
    model: MODEL,
    apiKey: 'my-local-test-key',
    messages: [{ role: 'user', content: '你好' }],
    ...overrides,
  };
}

async function captureClientError(promise: Promise<unknown>): Promise<AiClientError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AiClientError);
    return error as AiClientError;
  }
  throw new Error('预期请求失败，但调用成功返回了');
}

describe('AI 预设', () => {
  it('内置 4 个预设：智谱免费文本 / 智谱免费识图 / Ollama / 自定义', () => {
    expect(AI_PROVIDERS.map((provider) => provider.id)).toEqual([
      'zhipu-free-text',
      'zhipu-free-vision',
      'ollama-local',
      'custom',
    ]);
    expect(AI_PROVIDER_MAP['zhipu-free-text']).toMatchObject({
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      model: 'glm-4.7-flash',
      requiresKey: true,
    });
    expect(AI_PROVIDER_MAP['zhipu-free-vision']).toMatchObject({
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      model: 'glm-4.6v-flash',
      requiresKey: true,
    });
    expect(AI_PROVIDER_MAP['ollama-local']).toMatchObject({
      baseUrl: 'http://localhost:11434/v1',
      requiresKey: false,
      supportsApiKey: false,
    });
    expect(getAiProviderPreset('unknown-id').id).toBe('zhipu-free-text');
  });

  it('预设里不存在任何真实 Key（均为空或由用户填写）', () => {
    const source = JSON.stringify(AI_PROVIDERS);
    expect(source).not.toMatch(/sk-[A-Za-z0-9]{16,}/);
    expect(AI_PROVIDERS.every((provider) => !/apiKey/.test(Object.keys(provider).join(',')))).toBe(true);
  });
});

describe('AI 配置读写（独立键 + 脱敏）', () => {
  it('保存到 fengtools:ai-secret-config，并可完整读回', () => {
    const config = {
      providerId: 'zhipu-free-vision' as const,
      baseUrl: BASE_URL,
      model: 'glm-4.6v-flash',
      apiKey: 'my-local-secret-key',
    };
    expect(saveAiConfig(config)).toBe(true);
    const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!) as unknown).toMatchObject({ providerId: 'zhipu-free-vision' });
    expect(loadAiConfig()).toEqual(config);
  });

  it('坏 JSON / 缺字段回落默认预设，且 Key 不会凭空产生', () => {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, '{broken');
    const fallback = loadAiConfig('zhipu-free-vision');
    expect(fallback).toEqual(defaultAiConfig('zhipu-free-vision'));
    localStorage.setItem(
      AI_CONFIG_STORAGE_KEY,
      JSON.stringify({ providerId: 'unknown', baseUrl: 123, model: '', apiKey: 42 }),
    );
    const sanitized = loadAiConfig('zhipu-free-text');
    expect(sanitized).toEqual(defaultAiConfig('zhipu-free-text'));
    expect(sanitized.apiKey).toBe('');
  });

  it('脱敏展示不泄露完整 Key；智谱文本/识图跨工具切换时沿用同一个 Key', () => {
    expect(maskApiKey('')).toBe('');
    expect(maskApiKey('short')).toBe('••••••••');
    const masked = maskApiKey('my-local-secret-key');
    expect(masked).not.toBe('my-local-secret-key');
    expect(masked).not.toContain('secret');
    expect(masked.startsWith('my-')).toBe(true);
    expect(masked.endsWith('-key')).toBe(true);

    saveAiConfig({
      providerId: 'zhipu-free-text',
      baseUrl: BASE_URL,
      model: 'glm-4.7-flash',
      apiKey: 'my-local-secret-key',
    });
    const vision = loadAiConfigFor('vision');
    expect(vision.providerId).toBe('zhipu-free-vision');
    expect(vision.model).toBe('glm-4.6v-flash');
    expect(vision.apiKey).toBe('my-local-secret-key');
  });

  it('isAiConfigReady 与 apiKeyForRequest 遵循预设要求（本地 Ollama 绝不发送 Key）', () => {
    const text = defaultAiConfig('zhipu-free-text');
    expect(isAiConfigReady(text)).toBe(false);
    expect(apiKeyForRequest({ ...text, apiKey: 'my-key' })).toBe('my-key');
    const ollama = { ...defaultAiConfig('ollama-local'), apiKey: 'my-key' };
    expect(isAiConfigReady(ollama)).toBe(true);
    expect(apiKeyForRequest(ollama)).toBe('');
  });
});

describe('Chat Completions 请求体构造', () => {
  it('文本请求体包含 model / messages / stream / 可选参数', () => {
    const body = buildChatCompletionBody({
      model: MODEL,
      messages: [
        { role: 'system', content: '你是助手' },
        { role: 'user', content: '你好' },
      ],
      stream: true,
      temperature: 0.3,
      maxTokens: 128,
      topP: 0.9,
    });
    expect(body).toEqual({
      model: MODEL,
      messages: [
        { role: 'system', content: '你是助手' },
        { role: 'user', content: '你好' },
      ],
      stream: true,
      temperature: 0.3,
      max_tokens: 128,
      top_p: 0.9,
    });
  });

  it('多模态消息按标准 image_url 组装 data:image/jpeg;base64,...', () => {
    const dataUrl = buildImageDataUrl('QUJD', 'image/jpeg');
    expect(dataUrl).toBe('data:image/jpeg;base64,QUJD');
    const message = buildVisionUserMessage('请识别图片中的文字', [
      { url: dataUrl, detail: 'high' },
      { url: 'data:image/png;base64,REVG' },
    ]);
    expect(message.role).toBe('user');
    expect(Array.isArray(message.content)).toBe(true);
    const parts = message.content as Exclude<typeof message.content, string>;
    expect(parts[0]).toEqual({ type: 'text', text: '请识别图片中的文字' });
    expect(parts[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,QUJD', detail: 'high' },
    });
    expect(parts[2]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,REVG' },
    });

    const body = buildChatCompletionBody({
      model: 'glm-4.6v-flash',
      messages: [message],
      stream: true,
    });
    expect(body.messages[0]!.content).toEqual(parts);
    expect(JSON.stringify(body)).toContain('image_url');
    expect(JSON.stringify(body)).toContain('data:image/jpeg;base64,QUJD');
  });

  it('图片文件转 data URL 时保留图片 MIME，缺失类型回落 image/jpeg', async () => {
    const bytes = new TextEncoder().encode('abc');
    const png = {
      type: 'image/png',
      arrayBuffer: async () => bytes.buffer,
    } as unknown as Blob & { type: string };
    expect(await imageFileToDataUrl(png)).toBe('data:image/png;base64,YWJj');
    const unknown = {
      type: '',
      arrayBuffer: async () => bytes.buffer,
    } as unknown as Blob & { type: string };
    expect(await imageFileToDataUrl(unknown)).toBe('data:image/jpeg;base64,YWJj');
  });

  it('URL 规范化、请求头与流式标志', () => {
    expect(buildChatCompletionUrl('https://example.com/v1/')).toBe(
      'https://example.com/v1/chat/completions',
    );
    expect(buildChatCompletionUrl('https://example.com/v1/chat/completions')).toBe(
      'https://example.com/v1/chat/completions',
    );
    expect(() => buildChatCompletionUrl('   ')).toThrow(/Base URL/);

    expect(buildChatHeaders({ apiKey: 'my-key' })).toMatchObject({
      'Content-Type': 'application/json',
      Authorization: 'Bearer my-key',
    });
    expect(buildChatHeaders({ apiKey: '' }).Authorization).toBeUndefined();
    expect(buildChatHeaders({ stream: true }).Accept).toContain('text/event-stream');

    const { url, init } = buildChatRequest(baseOptions(), true);
    expect(url).toBe(`${BASE_URL}/chat/completions`);
    expect(init.method).toBe('POST');
    const parsed = JSON.parse(String(init.body)) as { stream: boolean; model: string };
    expect(parsed.stream).toBe(true);
    expect(parsed.model).toBe(MODEL);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer my-local-test-key');
  });
});

describe('SSE 流式解析', () => {
  it('完整 SSE 文本：增量拼接并识别 [DONE]', () => {
    const sse =
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"好"}}]}\n\n' +
      'data: [DONE]\n\n';
    const result = parseSseStream(sse);
    expect(result.deltas.join('')).toBe('你好');
    expect(result.done).toBe(true);
    expect(result.remainder).toBe('');
    expect(result.errors).toEqual([]);
  });

  it('跨 chunk 分片（含拆开的 data: / JSON / [DONE]）仍能正确增量输出', () => {
    const chunks = ['data: {"choices":[{"delta":{"con', 'tent":"你"}}]}\n\ndata: {"choices":[{"del', 'ta":{"content":"好，世界"}}]}\n\ndata: [DO', 'NE]\n\n'];

    let buffer = '';
    const deltas: string[] = [];
    let done = false;
    for (const chunk of chunks) {
      buffer += chunk;
      const result = parseSseStream(buffer);
      deltas.push(...result.deltas);
      done = done || result.done;
      buffer = result.remainder;
    }
    expect(deltas.join('')).toBe('你好，世界');
    expect(done).toBe(true);
    expect(buffer).toBe('');
  });

  it('末尾没有换行的完整事件会立即消费；半截 JSON 留在 remainder', () => {
    const tail = parseSseStream('data: {"choices":[{"delta":{"content":"x"}}]}');
    expect(tail.deltas).toEqual(['x']);
    expect(tail.remainder).toBe('');

    const partial = parseSseStream('data: {"choices":[{"delta":{"content":"还');
    expect(partial.deltas).toEqual([]);
    expect(partial.remainder).toBe('data: {"choices":[{"delta":{"content":"还');

    const joined = parseSseStream(
      `${partial.remainder}未完成"}}]}\n\n`,
    );
    expect(joined.deltas).toEqual(['还未完成']);
  });

  it('流内 error 事件会被收集，普通注释行与空白行被忽略', () => {
    const result = parseSseStream(
      ': keep-alive\n\ndata: {"error":{"message":"quota exceeded"}}\n\ndata: [DONE]\n',
    );
    expect(result.errors).toEqual(['quota exceeded']);
    expect(result.done).toBe(true);
    expect(result.deltas).toEqual([]);
  });
});

describe('流式与非流式调用（注入 fetchImpl，不访问网络）', () => {
  it('streamChatCompletion 逐片回调 onDelta 并返回完整文本', async () => {
    const fetchMock = vi.fn(async () =>
      sseResponse([
        'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"好"}}]}\n\n',
        'data: [DONE]\n\n',
      ]),
    );
    const fetchImpl = fetchMock as unknown as typeof fetch;
    const received: string[] = [];
    const streamed = await streamChatCompletion(
      baseOptions({ fetchImpl }),
      (delta) => received.push(delta),
    );
    expect(streamed).toBe('你好');
    expect(received).toEqual(['你', '好']);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/chat/completions`);
    const body = JSON.parse(String(init.body)) as { stream: boolean };
    expect(body.stream).toBe(true);
    expect(init.signal).toBeUndefined();
  });

  it('createChatCompletion 解析普通 JSON 响应', async () => {
    const fetchImpl = (async () =>
      jsonResponse(200, {
        choices: [{ message: { role: 'assistant', content: '你好，我是助手' } }],
      })) as unknown as typeof fetch;
    const content = await createChatCompletion(baseOptions({ fetchImpl }));
    expect(content).toBe('你好，我是助手');
    expect(extractCompletionText({ choices: [{ text: 'legacy' }] })).toBe('legacy');
  });

  it('401 → 语义化中文提示（含 401 与 API Key 字样）', async () => {
    const fetchImpl = (async () =>
      jsonResponse(401, { error: { message: 'invalid api key' } })) as unknown as typeof fetch;
    const error = await captureClientError(createChatCompletion(baseOptions({ fetchImpl })));
    expect(error.code).toBe('http');
    expect(error.status).toBe(401);
    expect(error.message).toContain('401');
    expect(error.message).toContain('API Key');
  });

  it('429 → 语义化中文提示（含 429 与稍候重试）', async () => {
    const fetchImpl = (async () =>
      jsonResponse(429, { error: { message: 'rate limit exceeded' } })) as unknown as typeof fetch;
    const error = await captureClientError(createChatCompletion(baseOptions({ fetchImpl })));
    expect(error.code).toBe('http');
    expect(error.status).toBe(429);
    expect(error.message).toContain('429');
    expect(error.message).toContain('稍候');
  });

  it('网络 / CORS 失败 → 清晰中文提示', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const error = await captureClientError(createChatCompletion(baseOptions({ fetchImpl })));
    expect(error.code).toBe('network');
    expect(error.message).toContain('网络请求失败');
    expect(error.message).toContain('跨域');
  });

  it('AbortSignal 被传入 fetch；主动取消归类为 aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.signal).toBe(controller.signal);
      throw Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });
    }) as unknown as typeof fetch;
    const error = await captureClientError(
      createChatCompletion(baseOptions({ fetchImpl, signal: controller.signal })),
    );
    expect(error.code).toBe('aborted');
    expect(error.message).toContain('停止生成');
  });
});
