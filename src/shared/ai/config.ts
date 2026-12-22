/**
 * AI BYOK 配置的安全读写（独立存储键 `fengtools:ai-secret-config`）。
 *
 * 安全约定：
 * 1. 配置（含用户自带的 API Key）只保存在当前浏览器的 localStorage；
 * 2. 所有读写都有 try/catch 容错，存储不可用时回退到默认预设，绝不向调用方抛错；
 * 3. 全站数据备份显式排除本键（见 src/tools/data-backup/engine/backup.ts）；
 * 4. 对外展示 Key 时只使用 maskApiKey 脱敏结果，绝不把完整 Key 打到界面日志中。
 */

import {
  AI_PROVIDER_MAP,
  defaultProviderIdFor,
  getAiProviderPreset,
  isAiProviderId,
  isZhipuFreePreset,
  type AiProviderId,
} from './providers';

/** 独立存储键：刻意使用 `fengtools:` 前缀，但备份引擎会将其列入永久排除名单。 */
export const AI_CONFIG_STORAGE_KEY = 'fengtools:ai-secret-config';

export interface AiConfig {
  providerId: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 按预设生成默认配置（不带任何 Key）。 */
export function defaultAiConfig(providerId: AiProviderId = 'zhipu-free-text'): AiConfig {
  const preset = getAiProviderPreset(providerId);
  return {
    providerId: preset.id,
    baseUrl: preset.baseUrl,
    model: preset.model,
    apiKey: '',
  };
}

/** 把任意 unknown 收窄为合法配置（坏字段逐项回落默认值，Key 永远不会凭空产生）。 */
export function sanitizeAiConfig(
  raw: unknown,
  fallbackProviderId: AiProviderId = 'zhipu-free-text',
): AiConfig {
  const fallback = defaultAiConfig(fallbackProviderId);
  if (!isRecord(raw)) return fallback;
  const providerId: AiProviderId = isAiProviderId(raw.providerId)
    ? raw.providerId
    : fallbackProviderId;
  const preset = AI_PROVIDER_MAP[providerId];
  const baseUrl =
    typeof raw.baseUrl === 'string' && raw.baseUrl.trim() ? raw.baseUrl.trim() : preset.baseUrl;
  const model = typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : preset.model;
  const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '';
  return { providerId, baseUrl, model, apiKey };
}

/** 读取配置：无数据、坏 JSON、存储异常都回退到指定默认预设，不抛出任何异常。 */
export function loadAiConfig(fallbackProviderId: AiProviderId = 'zhipu-free-text'): AiConfig {
  try {
    if (typeof window === 'undefined') return defaultAiConfig(fallbackProviderId);
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return defaultAiConfig(fallbackProviderId);
    return sanitizeAiConfig(JSON.parse(raw) as unknown, fallbackProviderId);
  } catch {
    return defaultAiConfig(fallbackProviderId);
  }
}

/** 写入配置（含 Key）。存储不可用 / 配额不足时静默失败并返回 false。 */
export function saveAiConfig(config: AiConfig): boolean {
  try {
    if (typeof window === 'undefined') return false;
    window.localStorage.setItem(
      AI_CONFIG_STORAGE_KEY,
      JSON.stringify({
        providerId: config.providerId,
        baseUrl: config.baseUrl.trim(),
        model: config.model.trim(),
        apiKey: config.apiKey.trim(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/** 清除本机保存的 AI 配置与 Key。 */
export function clearAiConfig(): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(AI_CONFIG_STORAGE_KEY);
  } catch {
    // 忽略
  }
}

/**
 * 切换预设并填入预设的 Base URL / Model，沿用当前 Key（切换回智谱时无需重新粘贴）。
 * 自定义预设保留用户已填写的 URL / Model（因为 custom 预设本身为空）。
 */
export function withProviderPreset(config: AiConfig, providerId: AiProviderId): AiConfig {
  const preset = AI_PROVIDER_MAP[providerId];
  if (providerId === 'custom') {
    // 从其他预设切到自定义时清空 URL / 模型，避免误用智谱地址；本身就在自定义则保留输入。
    const wasCustom = config.providerId === 'custom';
    return {
      providerId,
      baseUrl: wasCustom ? config.baseUrl : '',
      model: wasCustom ? config.model : '',
      apiKey: config.apiKey,
    };
  }
  return {
    providerId,
    baseUrl: preset.baseUrl,
    model: preset.model,
    apiKey: config.apiKey,
  };
}

/**
 * 按工具场景读取配置并纠正跨工具带来的“智谱预设错配”：
 * 例如只在文本工具配置过智谱免费文本 Key 后打开识图工具，会自动切到 GLM-4.6V-Flash 并沿用同一 Key；
 * 自定义端点与 Ollama 不受影响。
 */
export function loadAiConfigFor(modality: 'text' | 'vision'): AiConfig {
  const preferred = defaultProviderIdFor(modality);
  const other = defaultProviderIdFor(modality === 'vision' ? 'text' : 'vision');
  const config = loadAiConfig(preferred);
  if (
    config.providerId === other &&
    isZhipuFreePreset(config.providerId) &&
    config.model === AI_PROVIDER_MAP[other].model
  ) {
    return withProviderPreset(config, preferred);
  }
  return config;
}

/** Key 脱敏展示：短 Key 全部遮蔽，较长 Key 仅保留前 3 位与后 4 位。 */
export function maskApiKey(apiKey: string | null | undefined): string {
  const key = (apiKey ?? '').trim();
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 3)}••••••${key.slice(-4)}`;
}

/** 配置是否可以发起请求：Base URL / Model 必填，预设强制要求 Key 时 Key 必填。 */
export function isAiConfigReady(config: AiConfig): boolean {
  const preset = getAiProviderPreset(config.providerId);
  if (!config.baseUrl.trim() || !config.model.trim()) return false;
  if (preset.requiresKey && !config.apiKey.trim()) return false;
  return true;
}

/** 实际随请求发送的 Key：不允许携带 Key 的预设（本地 Ollama）永远返回空串。 */
export function apiKeyForRequest(config: AiConfig): string {
  const preset = getAiProviderPreset(config.providerId);
  return preset.supportsApiKey ? config.apiKey.trim() : '';
}
