import {
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '../ui/Button';
import { createChatCompletion, getAiErrorMessage } from './client';
import {
  apiKeyForRequest,
  isAiConfigReady,
  maskApiKey,
  withProviderPreset,
  type AiConfig,
} from './config';
import {
  AI_PROVIDERS,
  getAiProviderPreset,
  isZhipuFreePreset,
  type AiProviderId,
} from './providers';

const INPUT_CLASS =
  'h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-3 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong';

export interface AiConfigCardProps {
  config: AiConfig;
  onChange: (config: AiConfig) => void;
  /** 缺省按「当前配置不可用（缺 Key）」自动展开，配置可用时折叠。 */
  defaultOpen?: boolean;
  className?: string;
}

/**
 * 共享 BYOK 配置卡：
 * - 一键切换智谱免费文本 / 智谱免费识图 / 本地 Ollama / 自定义端点；
 * - API Key 密码框 + 显隐切换 + 脱敏展示；
 * - 测试连接（直接调用当前配置的 /chat/completions）；
 * - 1 分钟免费获取智谱 Key 指引与本地安全说明。
 */
export function AiConfigCard({ config, onChange, defaultOpen, className = '' }: AiConfigCardProps) {
  const provider = getAiProviderPreset(config.providerId);
  const [open, setOpen] = useState<boolean>(() => defaultOpen ?? !isAiConfigReady(config));
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const uid = useId();
  const panelId = `${uid}-ai-config-panel`;

  const update = (patch: Partial<AiConfig>) => {
    setTestResult(null);
    onChange({ ...config, ...patch });
  };

  const selectProvider = (providerId: AiProviderId) => {
    setTestResult(null);
    onChange(withProviderPreset(config, providerId));
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await createChatCompletion({
        baseUrl: config.baseUrl,
        model: config.model,
        apiKey: apiKeyForRequest(config),
        messages: [{ role: 'user', content: '请只回复 ok' }],
        maxTokens: 8,
        temperature: 0,
      });
      const preview = reply.trim().replace(/\s+/g, ' ').slice(0, 24);
      setTestResult({
        ok: true,
        message: `连接成功，模型 ${config.model} 已响应${preview ? `：${preview}` : '。'}`,
      });
    } catch (error) {
      setTestResult({ ok: false, message: getAiErrorMessage(error) });
    } finally {
      setTesting(false);
    }
  };

  const keyReady = !provider.requiresKey || Boolean(config.apiKey.trim());
  const canTest = Boolean(config.baseUrl.trim() && config.model.trim()) && keyReady && !testing;

  return (
    <section
      className={`surface-card overflow-hidden rounded-[var(--radius-card)] ${className}`}
      aria-label="AI 服务配置"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-natural hover:bg-elevated/60"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-card)] bg-elevated text-ink-soft">
          <KeyRound size={17} strokeWidth={1.7} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold tracking-tight text-ink">AI 服务配置</span>
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-0.5 text-[10px] font-medium text-ink-soft">
              {provider.name}
            </span>
            {provider.free && (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent">
                <Sparkles size={10} strokeWidth={1.8} />
                免费
              </span>
            )}
          </span>
          <span className="mt-1 block truncate font-mono text-[10px] text-ink-faint">
            {config.apiKey
              ? `已保存 Key ${maskApiKey(config.apiKey)}`
              : provider.requiresKey
                ? '尚未填写 API Key'
                : '当前预设无需 API Key'}
            {' · '}
            {config.model || '未设置模型'}
          </span>
        </span>
        <ChevronDown
          size={16}
          strokeWidth={1.8}
          className={`shrink-0 text-ink-faint transition-natural ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3 border-t border-line px-4 pb-4 pt-3">
          <div className="grid grid-cols-2 gap-1.5">
            {AI_PROVIDERS.map((preset) => {
              const active = preset.id === config.providerId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectProvider(preset.id)}
                  className={`rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-natural ${
                    active
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                  title={preset.description}
                >
                  <span className="block text-[11px] font-medium leading-tight">{preset.name}</span>
                  <span className="mt-0.5 block truncate font-mono text-[9px] leading-tight text-ink-faint">
                    {preset.model || '自定义模型'}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-[10px] leading-relaxed text-ink-faint">{provider.description}</p>

          <div className="flex flex-col gap-1">
            <label htmlFor={`${uid}-base-url`} className="text-[11px] font-medium text-ink-soft">
              Base URL
            </label>
            <input
              id={`${uid}-base-url`}
              type="url"
              spellCheck={false}
              autoComplete="off"
              value={config.baseUrl}
              onChange={(event) => update({ baseUrl: event.target.value })}
              placeholder="https://your-endpoint/v1"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor={`${uid}-model`} className="text-[11px] font-medium text-ink-soft">
              模型名称
            </label>
            <input
              id={`${uid}-model`}
              type="text"
              spellCheck={false}
              autoComplete="off"
              value={config.model}
              onChange={(event) => update({ model: event.target.value })}
              placeholder="glm-4.7-flash"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={`${uid}-api-key`} className="text-[11px] font-medium text-ink-soft">
                API Key
              </label>
              {config.apiKey && (
                <button
                  type="button"
                  onClick={() => update({ apiKey: '' })}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-control)] px-1.5 py-0.5 text-[10px] text-ink-faint transition-natural hover:text-accent"
                >
                  <Trash2 size={11} strokeWidth={1.8} />
                  清除 Key
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id={`${uid}-api-key`}
                type={showKey ? 'text' : 'password'}
                spellCheck={false}
                autoComplete="off"
                value={config.apiKey}
                onChange={(event) => update({ apiKey: event.target.value })}
                placeholder={
                  provider.requiresKey ? '粘贴你的 API Key（仅保存在本机浏览器）' : '可留空（本地服务无需 Key）'
                }
                className={`${INPUT_CLASS} pr-10 font-mono`}
              />
              <button
                type="button"
                aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                aria-pressed={showKey}
                onClick={() => setShowKey((value) => !value)}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-surface hover:text-ink"
              >
                {showKey ? <EyeOff size={14} strokeWidth={1.7} /> : <Eye size={14} strokeWidth={1.7} />}
              </button>
            </div>
            {config.apiKey && (
              <p className="font-mono text-[10px] text-ink-faint">
                当前已保存：{maskApiKey(config.apiKey)}
              </p>
            )}
            {!provider.supportsApiKey && (
              <p className="text-[10px] leading-relaxed text-ink-faint">
                本地 Ollama 不发送 API Key；如切换回智谱预设，原 Key 会继续沿用。
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => void handleTest()}
              disabled={!canTest}
              icon={
                testing ? (
                  <Loader2 size={14} strokeWidth={1.8} className="animate-spin" />
                ) : (
                  <PlugZap size={14} strokeWidth={1.8} />
                )
              }
            >
              {testing ? '正在测试…' : '测试连接'}
            </Button>
            <span className="font-mono text-[10px] text-ink-faint">配置自动保存在本机</span>
          </div>

          {testResult && (
            <p
              role={testResult.ok ? 'status' : 'alert'}
              className={`rounded-[var(--radius-control)] border px-3 py-2 text-[11px] leading-relaxed ${
                testResult.ok
                  ? 'border-line bg-elevated text-ink'
                  : 'border-line bg-accent-soft text-ink'
              }`}
            >
              {testResult.message}
            </p>
          )}

          {isZhipuFreePreset(config.providerId) && (
            <div className="rounded-[var(--radius-card)] border border-line bg-elevated/60 p-3">
              <p className="text-[11px] font-semibold text-ink">1 分钟免费获取智谱 Key</p>
              <ol className="mt-1.5 flex list-decimal flex-col gap-1 pl-4 text-[10px] leading-relaxed text-ink-soft">
                <li>打开智谱 BigModel 开放平台并注册 / 登录。</li>
                <li>进入「API Keys」页面创建 Key，复制生成的密钥。</li>
                <li>粘贴到上方 API Key 输入框，点击「测试连接」。</li>
                <li>
                  免费档 GLM-4.7-Flash（文本）与 GLM-4.6V-Flash（识图）限速不限量，可随时切换预设。
                </li>
              </ol>
              {provider.consoleUrl && (
                <a
                  href={provider.consoleUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-2 inline-flex items-center gap-1 text-[10px] font-medium text-accent transition-natural hover:underline"
                >
                  打开智谱 BigModel 开放平台
                  <ExternalLink size={11} strokeWidth={1.8} />
                </a>
              )}
            </div>
          )}

          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-ink-faint">
            <ShieldCheck size={12} strokeWidth={1.7} className="mt-0.5 shrink-0" />
            <span>
              Key 仅保存在当前浏览器的 localStorage（独立键）中，请求由浏览器直连你配置的服务商，不经过本站服务器；全站数据备份已自动排除该配置，分享备份文件不会泄露 Key。
            </span>
          </p>
        </div>
      )}
    </section>
  );
}
