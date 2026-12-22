import {
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiConfigCard } from '../../shared/ai/AiConfigCard';
import {
  apiKeyForRequest,
  isAiConfigReady,
  loadAiConfigFor,
  saveAiConfig,
  type AiConfig,
} from '../../shared/ai/config';
import {
  getAiErrorMessage,
  isAiAbortError,
  streamChatCompletion,
} from '../../shared/ai/client';
import { getAiProviderPreset } from '../../shared/ai/providers';
import { EmptyState } from '../../shared/components/EmptyState';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  ACROSTIC_STYLES,
  SUMMARY_LANGUAGES,
  SUMMARY_STYLES,
  TARGET_LANGUAGES,
  WRITER_MODES,
  buildWriterSystemPrompt,
  buildWriterUserPrompt,
  validateWriterInput,
  type AcrosticStyle,
  type SummaryStyle,
  type WriterMode,
  type WriterPromptInput,
} from './engine/prompts';
import { extractRegexLiteral, testRegexLiteral, type RegexLiteral } from './engine/regex';

const WRITER_PRIVACY_NOTE =
  '你输入的文字仅从浏览器直接发送至自行配置的 AI 服务商，不经过本站服务器；API Key 仅保存在本机浏览器，且被全站数据备份显式排除。';

const MODE_OPTIONS = WRITER_MODES.map((option) => ({
  value: option.value,
  label: option.label,
}));

const MODE_ACTION_LABELS: Readonly<Record<WriterMode, string>> = {
  translate: '开始翻译',
  summary: '生成摘要',
  acrostic: '开始创作',
  regex: '生成正则',
};

const INPUT_CLASS =
  'h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-3 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong';

const TEXTAREA_CLASS =
  'w-full resize-y rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[12px] leading-relaxed text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong';

interface RegexPreview {
  literal: RegexLiteral;
  matches: { value: string; index: number }[];
  error: string;
  truncated: boolean;
}

export default function AiWriter() {
  const [mode, setMode] = useState<WriterMode>('translate');
  const [sourceText, setSourceText] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('英语');
  const [summaryStyle, setSummaryStyle] = useState<SummaryStyle>('bullets');
  const [summaryLanguage, setSummaryLanguage] = useState('跟随原文');
  const [keyword, setKeyword] = useState('');
  const [theme, setTheme] = useState('');
  const [acrosticStyle, setAcrosticStyle] = useState<AcrosticStyle>('poem7');
  const [regexDescription, setRegexDescription] = useState('');
  const [regexSample, setRegexSample] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedTarget, setCopiedTarget] = useState<'result' | 'regex' | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfigFor('text'));
  const abortRef = useRef<AbortController | null>(null);

  const activeMode = WRITER_MODES.find((option) => option.value === mode) ?? WRITER_MODES[0]!;
  const provider = getAiProviderPreset(config.providerId);

  const updateConfig = useCallback((next: AiConfig) => {
    setConfig(next);
    saveAiConfig(next);
  }, []);

  const resetOutput = useCallback(() => {
    setResult('');
    setError('');
    setNotice('');
    setCopiedTarget(null);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const regexPreview = useMemo<RegexPreview | null>(() => {
    if (mode !== 'regex' || !result) return null;
    const literal = extractRegexLiteral(result);
    if (!literal) return null;
    const tested = testRegexLiteral(literal, regexSample);
    return {
      literal,
      matches: tested.matches,
      error: tested.error,
      truncated: tested.truncated,
    };
  }, [mode, result, regexSample]);

  const handleModeChange = (next: WriterMode) => {
    if (isStreaming || next === mode) return;
    setMode(next);
    resetOutput();
  };

  const buildPromptInput = (): WriterPromptInput => ({
    mode,
    sourceText,
    targetLanguage,
    summaryStyle,
    summaryLanguage,
    keyword,
    theme,
    acrosticStyle,
    regexDescription,
    regexSample,
  });

  const handleRun = async () => {
    if (isStreaming) return;
    setError('');
    setNotice('');
    const input = buildPromptInput();
    const validationError = validateWriterInput(input);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!isAiConfigReady(config)) {
      setError(
        provider.requiresKey
          ? '请先在右侧「AI 服务配置」中填写 API Key（智谱免费档 1 分钟即可获取），再开始生成。'
          : '请先在右侧「AI 服务配置」中完善 Base URL 与模型名称，再开始生成。',
      );
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setResult('');
    setNotice('');
    setCopiedTarget(null);
    const runMode = mode;

    try {
      await streamChatCompletion(
        {
          baseUrl: config.baseUrl,
          model: config.model,
          apiKey: apiKeyForRequest(config),
          messages: [
            { role: 'system', content: buildWriterSystemPrompt(runMode) },
            { role: 'user', content: buildWriterUserPrompt(input) },
          ],
          temperature: runMode === 'regex' ? 0 : 0.7,
          maxTokens: 4096,
          signal: controller.signal,
        },
        (delta) => setResult((previous) => previous + delta),
      );
    } catch (runError) {
      if (isAiAbortError(runError)) {
        setNotice('已停止生成，以上为已输出的部分。');
      } else {
        setError(getAiErrorMessage(runError));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsStreaming(false);
      }
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async (text: string, target: 'result' | 'regex') => {
    if (!text) return;
    const ok = await copyText(text);
    if (ok) {
      setCopiedTarget(target);
      setError('');
      window.setTimeout(() => setCopiedTarget(null), 1800);
    } else {
      setError('复制失败，请手动选择右侧结果文本进行复制。');
    }
  };

  return (
    <ToolLayout
      toolId="ai-writer"
      title="AI 文本工坊"
      description="多语种翻译、长文核心摘要、藏头诗与对联、自然语言生成正则，BYOK 直连智谱免费档"
      runtime="edge"
      category="text"
      icon="Sparkles"
      privacyNote={WRITER_PRIVACY_NOTE}
    >
      <div className="flex flex-col gap-4">
        <PanelSection title="创作模式" hint="4 种模式">
          <FluidSegmented
            layoutId="ai-writer-mode"
            ariaLabel="创作模式"
            options={MODE_OPTIONS}
            value={mode}
            onChange={handleModeChange}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">{activeMode.description}</p>
        </PanelSection>

        <PanelSection title={activeMode.label} hint={config.model || '未设置模型'}>
          {mode === 'translate' && (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="writer-target-language" className="text-[11px] font-medium text-ink-soft">
                  目标语言
                </label>
                <select
                  id="writer-target-language"
                  value={targetLanguage}
                  onChange={(event) => setTargetLanguage(event.target.value)}
                  className={INPUT_CLASS}
                >
                  {TARGET_LANGUAGES.map((language) => (
                    <option key={language} value={language}>
                      {language}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="writer-source" className="text-[11px] font-medium text-ink-soft">
                    原文
                  </label>
                  <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                    {sourceText.length} 字符
                  </span>
                </div>
                <textarea
                  id="writer-source"
                  value={sourceText}
                  onChange={(event) => setSourceText(event.target.value)}
                  rows={10}
                  spellCheck={false}
                  placeholder="粘贴需要翻译的文本，自动识别原文语言…"
                  className={TEXTAREA_CLASS}
                />
              </div>
            </>
          )}

          {mode === 'summary' && (
            <>
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-ink-soft">摘要风格</span>
                <FluidSegmented
                  layoutId="ai-writer-summary-style"
                  ariaLabel="摘要风格"
                  options={SUMMARY_STYLES}
                  value={summaryStyle}
                  onChange={setSummaryStyle}
                  compact
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="writer-summary-language" className="text-[11px] font-medium text-ink-soft">
                  输出语言
                </label>
                <select
                  id="writer-summary-language"
                  value={summaryLanguage}
                  onChange={(event) => setSummaryLanguage(event.target.value)}
                  className={INPUT_CLASS}
                >
                  {SUMMARY_LANGUAGES.map((language) => (
                    <option key={language} value={language}>
                      {language}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="writer-summary-source" className="text-[11px] font-medium text-ink-soft">
                    长文原文
                  </label>
                  <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                    {sourceText.length} 字符
                  </span>
                </div>
                <textarea
                  id="writer-summary-source"
                  value={sourceText}
                  onChange={(event) => setSourceText(event.target.value)}
                  rows={12}
                  spellCheck={false}
                  placeholder="粘贴需要提炼核心观点的长文、报告或文章…"
                  className={TEXTAREA_CLASS}
                />
              </div>
            </>
          )}

          {mode === 'acrostic' && (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="writer-keyword" className="text-[11px] font-medium text-ink-soft">
                  藏头关键词
                </label>
                <input
                  id="writer-keyword"
                  type="text"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  maxLength={12}
                  spellCheck={false}
                  placeholder="如：新年快乐 / 姓名 / 节日"
                  className={INPUT_CLASS}
                />
                <span className="font-mono text-[10px] text-ink-faint">
                  {[...keyword.trim()].length}/12 字 · 每个字都会依次藏在句首
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="writer-theme" className="text-[11px] font-medium text-ink-soft">
                  主题或补充要求（可选）
                </label>
                <input
                  id="writer-theme"
                  type="text"
                  value={theme}
                  onChange={(event) => setTheme(event.target.value)}
                  maxLength={80}
                  spellCheck={false}
                  placeholder="如：送给朋友的新年祝福，温暖积极"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="writer-acrostic-style" className="text-[11px] font-medium text-ink-soft">
                  体裁
                </label>
                <select
                  id="writer-acrostic-style"
                  value={acrosticStyle}
                  onChange={(event) => setAcrosticStyle(event.target.value as AcrosticStyle)}
                  className={INPUT_CLASS}
                >
                  {ACROSTIC_STYLES.map((style) => (
                    <option key={style.value} value={style.value}>
                      {style.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {mode === 'regex' && (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="writer-regex-description" className="text-[11px] font-medium text-ink-soft">
                  用自然语言描述匹配规则
                </label>
                <textarea
                  id="writer-regex-description"
                  value={regexDescription}
                  onChange={(event) => setRegexDescription(event.target.value)}
                  rows={5}
                  spellCheck={false}
                  placeholder="如：匹配中国大陆 11 位手机号，忽略空格和短横线；或提取 Markdown 链接中的 URL…"
                  className={TEXTAREA_CLASS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="writer-regex-sample" className="text-[11px] font-medium text-ink-soft">
                  测试文本（可选）
                </label>
                <textarea
                  id="writer-regex-sample"
                  value={regexSample}
                  onChange={(event) => setRegexSample(event.target.value)}
                  rows={4}
                  spellCheck={false}
                  placeholder="粘贴一段待匹配文本，生成后会自动试匹配并显示结果…"
                  className={TEXTAREA_CLASS}
                />
              </div>
            </>
          )}
        </PanelSection>

        <div className="surface-card flex flex-col gap-2 rounded-[var(--radius-card)] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              icon={
                isStreaming ? (
                  <Loader2 size={15} strokeWidth={1.8} className="animate-spin" />
                ) : result ? (
                  <RefreshCw size={15} strokeWidth={1.8} />
                ) : (
                  <Sparkles size={15} strokeWidth={1.8} />
                )
              }
              onClick={() => void handleRun()}
              disabled={isStreaming}
            >
              {isStreaming ? '正在生成…' : result ? '重新生成' : MODE_ACTION_LABELS[mode]}
            </Button>
            {isStreaming && (
              <Button icon={<Square size={14} strokeWidth={1.8} />} onClick={handleStop}>
                停止生成
              </Button>
            )}
          </div>
          <p className="font-mono text-[10px] leading-relaxed text-ink-faint">
            当前模型：{config.model || '未设置'}
            {provider.requiresKey && !config.apiKey.trim()
              ? ' · 尚未填写 API Key，右上方配置卡会自动展开'
              : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <AiConfigCard config={config} onChange={updateConfig} />

        <PanelSection
          title="生成结果"
          hint={isStreaming ? '流式输出中…' : result ? `${result.length} 字符` : '等待生成'}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              icon={
                copiedTarget === 'result' ? (
                  <Check size={14} strokeWidth={1.8} />
                ) : (
                  <Copy size={14} strokeWidth={1.8} />
                )
              }
              onClick={() => void handleCopy(result, 'result')}
              disabled={!result}
            >
              {copiedTarget === 'result' ? '已复制' : '一键复制'}
            </Button>
            {regexPreview && (
              <Button
                size="sm"
                icon={
                  copiedTarget === 'regex' ? (
                    <Check size={14} strokeWidth={1.8} />
                  ) : (
                    <Copy size={14} strokeWidth={1.8} />
                  )
                }
                onClick={() => void handleCopy(regexPreview.literal.literal, 'regex')}
              >
                {copiedTarget === 'regex' ? '已复制正则' : '复制正则'}
              </Button>
            )}
            {result && !isStreaming && (
              <Button
                size="sm"
                variant="ghost"
                icon={<X size={14} strokeWidth={1.8} />}
                onClick={resetOutput}
              >
                清空
              </Button>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-[var(--radius-control)] border border-line bg-accent-soft px-3 py-2 text-[12px] leading-relaxed text-ink"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[12px] leading-relaxed text-ink-soft"
            >
              {notice}
            </p>
          )}

          {regexPreview && !isStreaming && (
            <div className="rounded-[var(--radius-card)] border border-line bg-elevated/50 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[11px] font-semibold text-ink">检测到正则表达式</span>
                <code className="rounded-[var(--radius-control)] bg-surface px-2 py-0.5 font-mono text-[11px] text-ink">
                  {regexPreview.literal.literal}
                </code>
              </div>
              {regexPreview.error ? (
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-soft">
                  无法用于 JavaScript：{regexPreview.error}
                </p>
              ) : regexSample.trim() ? (
                <div className="mt-1.5 flex flex-col gap-1">
                  <p className="font-mono text-[10px] text-ink-faint">
                    示例文本命中 {regexPreview.matches.length} 处
                    {regexPreview.truncated ? '（仅显示前 50 处）' : ''}
                  </p>
                  {regexPreview.matches.length > 0 && (
                    <div className="flex max-h-28 flex-wrap gap-1 overflow-auto">
                      {regexPreview.matches.map((match, index) => (
                        <code
                          key={`${match.index}-${index}`}
                          className="rounded-[var(--radius-control)] border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-soft"
                        >
                          @{match.index} {match.value || '(空匹配)'}
                        </code>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">
                  填入左侧「测试文本」后可自动试匹配；也可点击「复制正则」直接用于代码中。
                </p>
              )}
            </div>
          )}

          {result ? (
            <pre
              aria-label="生成结果"
              aria-busy={isStreaming}
              className="max-h-[60vh] min-h-64 overflow-auto whitespace-pre-wrap break-words rounded-[var(--radius-card)] border border-line bg-elevated/60 p-3 font-mono text-[12px] leading-relaxed text-ink"
            >
              {result}
              {isStreaming && <span className="ml-0.5 inline-block animate-pulse text-accent">▍</span>}
            </pre>
          ) : (
            <EmptyState
              icon={<Sparkles size={26} strokeWidth={1.5} />}
              title={isStreaming ? 'AI 正在创作…' : '生成结果会显示在这里'}
              description={
                isStreaming
                  ? '内容会逐步流式出现，可随时点击「停止生成」。'
                  : '选择模式并填写左侧内容后点击生成。所有请求由浏览器直连你配置的 AI 服务商。'
              }
              compact
            />
          )}

          <p className="text-[10px] leading-relaxed text-ink-faint">
            提示：AI 生成内容仅供参考，请对译文、摘要、诗词与正则表达式的准确性自行复核；正则试匹配在浏览器内使用 new RegExp 完成，不会执行生成的正则代码。
          </p>
        </PanelSection>
      </div>
    </ToolLayout>
  );
}
