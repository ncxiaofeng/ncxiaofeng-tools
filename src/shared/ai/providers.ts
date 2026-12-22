/**
 * 纯前端 BYOK AI 服务预设（浏览器直连 OpenAI 兼容接口）。
 * 严禁在此硬编码任何真实 API Key；密钥只由用户在浏览器内填写并保存在本机。
 */

export type AiProviderId = 'zhipu-free-text' | 'zhipu-free-vision' | 'ollama-local' | 'custom';

export type AiProviderModality = 'text' | 'vision' | 'auto';

export interface AiProviderPreset {
  id: AiProviderId;
  /** 配置卡中展示的名称 */
  name: string;
  /** 一句话说明（模型、免费额度、网络等注意事项） */
  description: string;
  /** OpenAI 兼容 Base URL（客户端会自动拼接 /chat/completions） */
  baseUrl: string;
  /** 默认模型名 */
  model: string;
  /** 是否必须填写 API Key 才能使用 */
  requiresKey: boolean;
  /** 是否允许携带 API Key（local 服务不发送，避免把云端 Key 泄露给本机服务） */
  supportsApiKey: boolean;
  /** 推荐的使用场景 */
  modality: AiProviderModality;
  /** 是否是免费档/本地免 Key 预设 */
  free: boolean;
  /** 获取 Key / 模型说明文档（仅 UI 展示） */
  consoleUrl?: string;
}

export const AI_PROVIDERS: readonly AiProviderPreset[] = [
  {
    id: 'zhipu-free-text',
    name: '智谱 BigModel 免费文本',
    description: 'GLM-4.7-Flash · 免费档限速不限量，国内直连',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.7-flash',
    requiresKey: true,
    supportsApiKey: true,
    modality: 'text',
    free: true,
    consoleUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
  },
  {
    id: 'zhipu-free-vision',
    name: '智谱 BigModel 免费识图',
    description: 'GLM-4.6V-Flash · 支持图片理解与 OCR，免费档限速不限量',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.6v-flash',
    requiresKey: true,
    supportsApiKey: true,
    modality: 'vision',
    free: true,
    consoleUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
  },
  {
    id: 'ollama-local',
    name: '本地 Ollama',
    description: '本机模型 · 免 Key · 需启动服务并允许浏览器跨域',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5vl:7b',
    requiresKey: false,
    supportsApiKey: false,
    modality: 'auto',
    free: true,
  },
  {
    id: 'custom',
    name: '自定义 OpenAI 兼容接口',
    description: '任意兼容 /chat/completions 的端点，Key 可留空（本地服务）',
    baseUrl: '',
    model: '',
    requiresKey: false,
    supportsApiKey: true,
    modality: 'auto',
    free: false,
  },
] as const;

export const AI_PROVIDER_MAP: Readonly<Record<AiProviderId, AiProviderPreset>> = Object.fromEntries(
  AI_PROVIDERS.map((provider) => [provider.id, provider]),
) as Record<AiProviderId, AiProviderPreset>;

/** 按 id 取预设；未知 id 回退到 fallback（默认智谱免费文本）。 */
export function getAiProviderPreset(
  id: string | undefined,
  fallback: AiProviderId = 'zhipu-free-text',
): AiProviderPreset {
  if (id && isAiProviderId(id)) return AI_PROVIDER_MAP[id];
  return AI_PROVIDER_MAP[fallback];
}

export function isAiProviderId(value: unknown): value is AiProviderId {
  return (
    value === 'zhipu-free-text' ||
    value === 'zhipu-free-vision' ||
    value === 'ollama-local' ||
    value === 'custom'
  );
}

/** 文本 / 识图工具各自的默认智谱免费档预设。 */
export function defaultProviderIdFor(modality: 'text' | 'vision'): AiProviderId {
  return modality === 'vision' ? 'zhipu-free-vision' : 'zhipu-free-text';
}

/** 判断某个预设是否仅用于文本 / 识图（用于跨工具默认预设纠正）。 */
export function isZhipuFreePreset(id: AiProviderId): boolean {
  return id === 'zhipu-free-text' || id === 'zhipu-free-vision';
}
