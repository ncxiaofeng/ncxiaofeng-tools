import {
  Check,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  RefreshCw,
  ScanText,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AiConfigCard } from '../../shared/ai/AiConfigCard';
import {
  apiKeyForRequest,
  isAiConfigReady,
  loadAiConfigFor,
  saveAiConfig,
  type AiConfig,
} from '../../shared/ai/config';
import {
  buildVisionUserMessage,
  getAiErrorMessage,
  imageFileToDataUrl,
  isAiAbortError,
  streamChatCompletion,
} from '../../shared/ai/client';
import { getAiProviderPreset } from '../../shared/ai/providers';
import { EmptyState } from '../../shared/components/EmptyState';
import { FileDropzone } from '../../shared/components/FileDropzone';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import { todayKey } from '../../shared/utils/dateKey';
import { downloadBlob, formatBytes } from '../../shared/utils/image';
import {
  MAX_OCR_IMAGE_BYTES,
  OCR_IMAGE_ACCEPT,
  OCR_MODES,
  OCR_SYSTEM_PROMPT,
  buildOcrPrompt,
  type OcrMode,
} from './engine/prompts';

const OCR_PRIVACY_NOTE =
  '图片仅从浏览器直接发送至你自行配置的 AI 服务商，不经过本站服务器；API Key 仅保存在本机浏览器，且被全站数据备份显式排除。';

const OCR_MODE_OPTIONS = OCR_MODES.map((option) => ({
  value: option.value,
  label: option.label,
}));

export default function AiOcr() {
  const [mode, setMode] = useState<OcrMode>('text');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfigFor('vision'));
  const abortRef = useRef<AbortController | null>(null);

  const activeMode = OCR_MODES.find((option) => option.value === mode) ?? OCR_MODES[0]!;
  const provider = getAiProviderPreset(config.providerId);

  const updateConfig = useCallback((next: AiConfig) => {
    setConfig(next);
    saveAiConfig(next);
  }, []);

  const resetOutput = useCallback(() => {
    setResult('');
    setError('');
    setNotice('');
    setCopied(false);
  }, []);

  const handleFiles = useCallback(
    (files: File[]) => {
      const next = files.find((candidate) => candidate.type.startsWith('image/'));
      if (!next) {
        setError('请选择图片文件（JPG / PNG / WebP / GIF / BMP / AVIF）。');
        return;
      }
      if (next.size > MAX_OCR_IMAGE_BYTES) {
        setError('图片较大（超过 20 MB），请压缩后再试，避免识别请求过慢或超出接口限制。');
        return;
      }
      setError('');
      setFile(next);
      resetOutput();
    },
    [resetOutput],
  );

  useClipboardPaste({
    onFiles: handleFiles,
    accept: OCR_IMAGE_ACCEPT,
    multiple: false,
    disabled: isStreaming,
  });

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const handleModeChange = (next: OcrMode) => {
    if (isStreaming || next === mode) return;
    setMode(next);
    resetOutput();
  };

  const handleRun = async () => {
    if (isStreaming) return;
    setError('');
    setNotice('');
    if (!file) {
      setError('请先拖放、粘贴或选择一张图片。');
      return;
    }
    if (!isAiConfigReady(config)) {
      setError(
        provider.requiresKey
          ? '请先在右侧「AI 服务配置」中填写 API Key（智谱免费档 1 分钟即可获取），再开始识别。'
          : '请先在右侧「AI 服务配置」中完善 Base URL 与模型名称，再开始识别。',
      );
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setResult('');
    setNotice('');
    setCopied(false);
    const runMode = mode;

    try {
      const dataUrl = await imageFileToDataUrl(file);
      if (controller.signal.aborted) {
        setNotice('已停止生成。');
        return;
      }
      const userMessage = buildVisionUserMessage(buildOcrPrompt(runMode), [
        { url: dataUrl, detail: 'high' },
      ]);
      await streamChatCompletion(
        {
          baseUrl: config.baseUrl,
          model: config.model,
          apiKey: apiKeyForRequest(config),
          messages: [
            { role: 'system', content: OCR_SYSTEM_PROMPT },
            userMessage,
          ],
          temperature: runMode === 'json' ? 0 : 0.2,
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

  const handleCopy = async () => {
    if (!result) return;
    const ok = await copyText(result);
    if (ok) {
      setCopied(true);
      setError('');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setError('复制失败，请手动选择右侧结果文本进行复制。');
    }
  };

  const handleDownload = (extension: 'md' | 'txt') => {
    if (!result) return;
    const type =
      extension === 'md'
        ? 'text/markdown;charset=utf-8'
        : 'text/plain;charset=utf-8';
    downloadBlob(new Blob([result], { type }), `ai-ocr-${todayKey()}.${extension}`);
  };

  const removeFile = () => {
    if (isStreaming) return;
    setFile(null);
    resetOutput();
  };

  return (
    <ToolLayout
      toolId="ai-ocr"
      title="AI 识图 OCR 与表格提取"
      description="拖放或粘贴截图，用自带 API Key 直连多模态模型，提取纯文本 / 表格 Markdown / 结构化 JSON"
      runtime="edge"
      category="image"
      icon="ScanText"
      privacyNote={OCR_PRIVACY_NOTE}
    >
      <div className="flex flex-col gap-4">
        <PanelSection title="识图模式" hint="3 种提取方式">
          <FluidSegmented
            layoutId="ai-ocr-mode"
            ariaLabel="识图模式"
            options={OCR_MODE_OPTIONS}
            value={mode}
            onChange={handleModeChange}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">{activeMode.description}</p>
        </PanelSection>

        <PanelSection title="上传图片" hint="截图 / 文档 / 票据 / 表格">
          {file ? (
            <div className="flex flex-col gap-2">
              <div className="flex max-h-64 items-center justify-center overflow-hidden rounded-[var(--radius-card)] border border-line bg-elevated/40">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={`待识别图片：${file.name}`}
                    className="max-h-64 w-full object-contain"
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 flex-1 truncate font-mono text-[10px] text-ink-faint">
                  {file.name} · {formatBytes(file.size)}
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 size={13} strokeWidth={1.8} />}
                  onClick={removeFile}
                  disabled={isStreaming}
                >
                  移除
                </Button>
              </div>
            </div>
          ) : (
            <FileDropzone
              onFiles={handleFiles}
              accept={OCR_IMAGE_ACCEPT}
              title="拖放图片到这里，或点击选择"
              hint="也可直接 Ctrl / ⌘ + V 粘贴截图"
              disabled={isStreaming}
            >
              <span className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-ink-faint">
                <ImagePlus size={13} strokeWidth={1.7} />
                支持 JPG / PNG / WebP / GIF / BMP / AVIF，单张不超过 20 MB
              </span>
            </FileDropzone>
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
              {isStreaming ? '正在识别…' : result ? '重新识别' : '开始识别'}
            </Button>
            {isStreaming && (
              <Button
                icon={<Square size={14} strokeWidth={1.8} />}
                onClick={handleStop}
              >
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
          title="识别结果"
          hint={isStreaming ? '流式输出中…' : result ? `${result.length} 字符` : '等待识别'}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              icon={
                copied ? (
                  <Check size={14} strokeWidth={1.8} />
                ) : (
                  <Copy size={14} strokeWidth={1.8} />
                )
              }
              onClick={() => void handleCopy()}
              disabled={!result}
            >
              {copied ? '已复制' : '一键复制'}
            </Button>
            <Button
              size="sm"
              icon={<Download size={14} strokeWidth={1.8} />}
              onClick={() => handleDownload('md')}
              disabled={!result}
            >
              下载 .md
            </Button>
            <Button
              size="sm"
              icon={<Download size={14} strokeWidth={1.8} />}
              onClick={() => handleDownload('txt')}
              disabled={!result}
            >
              下载 .txt
            </Button>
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

          {result ? (
            <pre
              aria-label="识别结果"
              aria-busy={isStreaming}
              className="max-h-[60vh] min-h-64 overflow-auto whitespace-pre-wrap break-words rounded-[var(--radius-card)] border border-line bg-elevated/60 p-3 font-mono text-[12px] leading-relaxed text-ink"
            >
              {result}
              {isStreaming && <span className="ml-0.5 inline-block animate-pulse text-accent">▍</span>}
            </pre>
          ) : (
            <EmptyState
              icon={<ScanText size={26} strokeWidth={1.5} />}
              title={isStreaming ? '正在识别图片…' : '识别结果会显示在这里'}
              description={
                isStreaming
                  ? '结果会随模型生成逐步出现，可随时点击「停止生成」。'
                  : '上传图片并选择提取模式后点击「开始识别」。支持纯文本、Markdown 表格与结构化 JSON。'
              }
              compact
            />
          )}

          <p className="text-[10px] leading-relaxed text-ink-faint">
            提示：识图模型只依据图片内容作答，复杂表格与手写文字可能存在识别误差，重要信息请人工复核；图片会以 data URL 形式直接发送给你选择的 AI 服务商。
          </p>
        </PanelSection>
      </div>
    </ToolLayout>
  );
}
