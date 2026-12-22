import { ArrowLeftRight, Check, Copy, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  base64ToUtf8,
  fromUnicodeEscape,
  toUnicodeEscape,
  urlDecode,
  urlEncode,
  utf8ToBase64,
} from './engine/codec';
import { md5, sha1, sha256, sha512 } from './engine/hash';

type MainMode = 'codec' | 'hash';
type CodecKind = 'base64' | 'url' | 'unicode';
type Direction = 'encode' | 'decode';
type HashName = 'SHA-1' | 'SHA-256' | 'SHA-512' | 'MD5';

type Digests = Record<HashName, string>;

const EMPTY_DIGESTS: Digests = { 'SHA-1': '', 'SHA-256': '', 'SHA-512': '', MD5: '' };
const HASH_NAMES: readonly HashName[] = ['SHA-1', 'SHA-256', 'SHA-512', 'MD5'];

const TEXTAREA_CLASS =
  'w-full resize-y rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong';

export default function CodecHash() {
  const [mainMode, setMainMode] = useState<MainMode>('codec');
  const [codecKind, setCodecKind] = useState<CodecKind>('base64');
  const [direction, setDirection] = useState<Direction>('encode');
  const [input, setInput] = useState('');
  const [hashInput, setHashInput] = useState('');
  const [digests, setDigests] = useState<Digests>(EMPTY_DIGESTS);
  const [visible, setVisible] = useState<Record<HashName, boolean>>({
    'SHA-1': true,
    'SHA-256': true,
    'SHA-512': true,
    MD5: true,
  });
  const [copied, setCopied] = useState<string | null>(null);

  const codec = useMemo(() => {
    try {
      const value =
        codecKind === 'base64'
          ? direction === 'encode'
            ? utf8ToBase64(input)
            : base64ToUtf8(input)
          : codecKind === 'url'
            ? direction === 'encode'
              ? urlEncode(input)
              : urlDecode(input)
            : direction === 'encode'
              ? toUnicodeEscape(input)
              : fromUnicodeEscape(input);
      return { value, error: '' };
    } catch (error) {
      return { value: '', error: error instanceof Error ? error.message : '转换失败' };
    }
  }, [codecKind, direction, input]);

  useEffect(() => {
    let cancelled = false;
    if (!hashInput) {
      setDigests(EMPTY_DIGESTS);
      return;
    }
    Promise.all([sha1(hashInput), sha256(hashInput), sha512(hashInput)])
      .then(([sha1Value, sha256Value, sha512Value]) => {
        if (cancelled) return;
        setDigests({
          'SHA-1': sha1Value ?? '',
          'SHA-256': sha256Value ?? '',
          'SHA-512': sha512Value ?? '',
          MD5: md5(hashInput),
        });
      })
      .catch(() => {
        if (!cancelled) setDigests(EMPTY_DIGESTS);
      });
    return () => {
      cancelled = true;
    };
  }, [hashInput]);

  const byteLength = useMemo(() => {
    try {
      return new TextEncoder().encode(hashInput).length;
    } catch {
      return hashInput.length;
    }
  }, [hashInput]);

  const copy = async (key: string, value: string) => {
    if (!value) return;
    if (await copyText(value)) {
      setCopied(key);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1400);
    }
  };

  const swap = () => {
    if (codec.error || !codec.value) return;
    setInput(codec.value);
    setDirection((prev) => (prev === 'encode' ? 'decode' : 'encode'));
  };

  const loadSample = () => {
    if (direction === 'encode') {
      setInput('中文测试 Hello 😀');
      return;
    }
    const samples: Record<CodecKind, string> = {
      base64: '5Lit5paH5rWL6K+V',
      url: '%E4%B8%AD%E6%96%87%20%E6%B5%8B%E8%AF%95',
      unicode: '\\u4F60\\u597D\\uD83D\\uDE00',
    };
    setInput(samples[codecKind]);
  };

  return (
    <ToolLayout
      toolId="codec-hash"
      title="编码与哈希工具"
      description="Base64 / URL / Unicode 双向编解码，以及 SHA-1、SHA-256、SHA-512 与 MD5 实时摘要"
      runtime="local"
      category="query"
      icon="ScanSearch"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="工作模式">
          <FluidSegmented
            layoutId="codec-hash-main-mode"
            ariaLabel="工作模式"
            options={[
              { value: 'codec', label: '编码解码' },
              { value: 'hash', label: '哈希' },
            ]}
            value={mainMode}
            onChange={setMainMode}
          />
        </PanelSection>

        {mainMode === 'codec' ? (
          <>
            <PanelSection title="编码方式">
              <FluidSegmented
                layoutId="codec-hash-kind"
                ariaLabel="编码方式"
                options={[
                  { value: 'base64', label: 'Base64' },
                  { value: 'url', label: 'URL' },
                  { value: 'unicode', label: 'Unicode' },
                ]}
                value={codecKind}
                onChange={setCodecKind}
                compact
              />
              <FluidSegmented
                layoutId="codec-hash-direction"
                ariaLabel="转换方向"
                options={[
                  { value: 'encode', label: '编码' },
                  { value: 'decode', label: '解码' },
                ]}
                value={direction}
                onChange={setDirection}
                compact
              />
              <p className="text-[12px] leading-relaxed text-ink-faint">
                Base64 完整支持中文与 emoji；所有转换均在浏览器本地完成。
              </p>
            </PanelSection>

            <PanelSection title="快捷操作">
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" icon={<ArrowLeftRight size={14} />} onClick={swap}>
                  交换
                </Button>
                <Button size="sm" icon={<Copy size={14} />} onClick={() => copy('codec', codec.value)}>
                  复制结果
                </Button>
                <Button size="sm" icon={<Trash2 size={14} />} onClick={() => setInput('')}>
                  清空
                </Button>
                <Button size="sm" icon={<Sparkles size={14} />} onClick={loadSample}>
                  示例
                </Button>
              </div>
            </PanelSection>
          </>
        ) : (
          <PanelSection title="摘要算法" hint="4 种">
            <div className="flex flex-wrap gap-1.5">
              {HASH_NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={visible[name]}
                  onClick={() => setVisible((prev) => ({ ...prev, [name]: !prev[name] }))}
                  className={`rounded-[var(--radius-pill)] border px-2.5 py-1 font-mono text-[12px] tabular-nums transition-natural ${
                    visible[name]
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-faint hover:border-line-strong'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className="text-[12px] leading-relaxed text-ink-faint">
              四种摘要始终实时计算；点击算法标签可显示或隐藏对应结果。
            </p>
          </PanelSection>
        )}
      </div>

      {mainMode === 'codec' ? (
        <div className="surface-card flex flex-col gap-4 rounded-[var(--radius-card)] p-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="codec-input" className="text-[12px] font-medium text-ink-soft">
              输入文本
            </label>
            <textarea
              id="codec-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={direction === 'encode' ? '在此输入待编码文本，支持中文与 emoji' : '在此输入待解码内容'}
              rows={10}
              spellCheck={false}
              className={TEXTAREA_CLASS}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="codec-output" className="text-[12px] font-medium text-ink-soft">
                输出结果
              </label>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {codec.value.length} 字符
              </span>
            </div>
            <textarea
              id="codec-output"
              value={codec.value}
              readOnly
              rows={10}
              spellCheck={false}
              className={TEXTAREA_CLASS}
            />
          </div>
          {codec.error && (
            <p role="alert" className="rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3 py-2 text-[12px] text-ink">
              转换失败：{codec.error}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="surface-card flex flex-col gap-2 rounded-[var(--radius-card)] p-4">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="hash-input" className="text-[12px] font-medium text-ink-soft">
                待计算文本
              </label>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {byteLength} 字节
              </span>
            </div>
            <textarea
              id="hash-input"
              value={hashInput}
              onChange={(event) => setHashInput(event.target.value)}
              placeholder="输入任意文本，实时计算四种摘要"
              rows={6}
              spellCheck={false}
              className={TEXTAREA_CLASS}
            />
          </div>

          <div className="flex flex-col gap-2">
            {HASH_NAMES.filter((name) => visible[name]).map((name) => (
              <div key={name} className="surface-card rounded-[var(--radius-card)] p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold text-ink">{name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={copied === name ? <Check size={13} /> : <Copy size={13} />}
                    onClick={() => copy(name, digests[name])}
                    disabled={!digests[name]}
                  >
                    {copied === name ? '已复制' : '复制'}
                  </Button>
                </div>
                <input
                  readOnly
                  aria-label={`${name} 摘要`}
                  value={digests[name]}
                  className={`${TEXTAREA_CLASS} resize-none truncate`}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </ToolLayout>
  );
}
