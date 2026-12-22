import { Copy, FileCode2, Minimize2, Sparkles, WandSparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Segmented } from '../../shared/ui/Segmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  diffJson,
  formatJson,
  jsonToTypeScript,
  minifyJson,
  parseJson,
  utf8ByteLength,
  type DiffKind,
  type JsonDiffRow,
} from './engine/json';

type Mode = 'format' | 'diff' | 'ts';

const MODE_OPTIONS: ReadonlyArray<{ value: Mode; label: string }> = [
  { value: 'format', label: '格式化' },
  { value: 'diff', label: 'Diff' },
  { value: 'ts', label: '转 TS' },
];

const INDENT_OPTIONS = [
  { value: '2', label: '2 空格' },
  { value: '4', label: '4 空格' },
] as const;

const SAMPLE_JSON = `{
  "name": "小枫工具箱",
  "version": 1,
  "featured": true,
  "tags": ["离线", "本地"],
  "user": {
    "id": 1001,
    "profile": { "city": "上海" }
  },
  "items": [
    { "id": 1, "title": "JSON 工作台" },
    { "id": 2, "title": "Markdown 预览", "extra": true }
  ]
}`;

const SAMPLE_DIFF_LEFT = `{
  "name": "小枫工具箱",
  "version": 1,
  "items": [{ "id": 1, "title": "旧标题" }]
}`;

const SAMPLE_DIFF_RIGHT = `{
  "name": "小枫工具箱",
  "version": 2,
  "items": [{ "id": 1, "title": "新标题", "extra": true }],
  "added": "新增字段"
}`;

const KIND_LABEL: Record<DiffKind, string> = {
  added: '新增',
  removed: '删除',
  changed: '修改',
  same: '相同',
};

const KIND_CLASS: Record<DiffKind, string> = {
  added: 'border-accent bg-accent-soft text-ink',
  removed: 'border-line-strong bg-elevated text-ink-faint line-through',
  changed: 'border-accent bg-accent-soft text-ink',
  same: 'border-line bg-surface text-ink-soft',
};

function stringify(value: unknown): string {
  if (value === undefined) return '—';
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function truncate(text: string, max = 120): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export default function JsonStudio() {
  const [mode, setMode] = useState<Mode>('format');
  const [indent, setIndent] = useState<2 | 4>(2);
  const [input, setInput] = useState(SAMPLE_JSON);
  const [leftInput, setLeftInput] = useState(SAMPLE_DIFF_LEFT);
  const [rightInput, setRightInput] = useState(SAMPLE_DIFF_RIGHT);
  const [minified, setMinified] = useState(false);
  const [copied, setCopied] = useState(false);

  const source = mode === 'diff' ? leftInput : input;
  const stats = useMemo(() => {
    const bytes = utf8ByteLength(source);
    return {
      chars: source.length,
      bytes,
      lines: source.length === 0 ? 0 : source.split('\n').length,
    };
  }, [source]);

  const formatResult = useMemo(
    () => (mode === 'diff' ? null : minified ? minifyJson(input) : formatJson(input, indent)),
    [mode, minified, input, indent],
  );

  const tsResult = useMemo(() => {
    if (mode !== 'ts') return null;
    const parsed = parseJson(input);
    return parsed.ok ? jsonToTypeScript(parsed.value) : '';
  }, [mode, input]);

  const diffRows = useMemo<JsonDiffRow[]>(() => {
    if (mode !== 'diff') return [];
    const left = parseJson(leftInput);
    const right = parseJson(rightInput);
    if (!left.ok || !right.ok) return [];
    return diffJson(left.value, right.value);
  }, [mode, leftInput, rightInput]);

  const leftError = useMemo(() => (mode === 'diff' ? parseJson(leftInput) : null), [mode, leftInput]);
  const rightError = useMemo(() => (mode === 'diff' ? parseJson(rightInput) : null), [mode, rightInput]);

  const currentError =
    mode === 'diff'
      ? leftError && !leftError.ok
        ? leftError.error
        : rightError && !rightError.ok
          ? rightError.error
          : null
      : formatResult && !formatResult.ok
        ? formatResult.error
        : null;

  const copyTarget = useMemo(() => {
    if (mode === 'ts') return tsResult ?? '';
    if (mode === 'diff') {
      return diffRows
        .map((row) => `${row.path}\t${KIND_LABEL[row.kind]}\t${stringify(row.left)} → ${stringify(row.right)}`)
        .join('\n');
    }
    return formatResult?.ok ? formatResult.value : input;
  }, [mode, tsResult, diffRows, formatResult, input]);

  const handleCopy = async () => {
    const ok = await copyText(copyTarget);
    setCopied(ok);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleSample = () => {
    if (mode === 'diff') {
      setLeftInput(SAMPLE_DIFF_LEFT);
      setRightInput(SAMPLE_DIFF_RIGHT);
    } else {
      setInput(SAMPLE_JSON);
      setMinified(false);
    }
  };

  const errorAlert = currentError ? (
    <div
      role="alert"
      className="rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3 py-2 text-[12px] leading-relaxed text-ink"
    >
      <span className="font-semibold">语法错误：</span>
      <span className="tabular-nums">
        行 {currentError.line} 列 {currentError.column}
      </span>
      <span className="mx-1.5 text-ink-faint">·</span>
      <span className="break-all">{currentError.message}</span>
    </div>
  ) : null;

  return (
    <ToolLayout
      toolId="json-tool"
      title="JSON 格式化工具"
      description="格式化、压缩、结构化 Diff 与一键生成干净的 TypeScript 接口"
      runtime="local"
      category="text"
      icon="Braces"
      layout="split"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="工作模式">
          <FluidSegmented
            layoutId="json-studio-mode"
            ariaLabel="工作模式"
            options={MODE_OPTIONS}
            value={mode}
            onChange={setMode}
          />
        </PanelSection>

        <PanelSection title="格式化选项" hint="仅格式化模式">
          <Segmented
            ariaLabel="缩进宽度"
            options={INDENT_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            value={String(indent) as '2' | '4'}
            onChange={(value) => setIndent(value === '4' ? 4 : 2)}
          />
          <p className="text-[12px] leading-relaxed text-ink-faint">
            缩进仅影响格式化输出；压缩模式固定去除所有空白。
          </p>
        </PanelSection>

        <PanelSection title="操作">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              icon={<WandSparkles size={14} />}
              onClick={() => {
                setMinified(false);
                if (mode === 'diff') setMode('format');
              }}
            >
              格式化
            </Button>
            <Button
              size="sm"
              icon={<Minimize2 size={14} />}
              onClick={() => {
                setMinified(true);
                if (mode === 'diff') setMode('format');
              }}
            >
              压缩
            </Button>
            <Button size="sm" icon={<Sparkles size={14} />} onClick={handleSample}>
              示例
            </Button>
            <Button size="sm" icon={<Copy size={14} />} onClick={handleCopy}>
              {copied ? '已复制' : '复制'}
            </Button>
          </div>
        </PanelSection>

        <PanelSection title="统计" hint="当前输入">
          <dl className="grid grid-cols-3 gap-2 text-[12px]">
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2 py-2">
              <dt className="text-ink-faint">字符</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-ink">{stats.chars}</dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2 py-2">
              <dt className="text-ink-faint">字节</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-ink">{stats.bytes}</dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2 py-2">
              <dt className="text-ink-faint">行数</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-ink">{stats.lines}</dd>
            </div>
          </dl>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {mode === 'format' && (
          <>
            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">输入 JSON</h2>
                <span className="font-mono text-[11px] text-ink-faint">{minified ? '压缩输出' : `${indent} 空格缩进`}</span>
              </div>
              <textarea
                aria-label="输入 JSON"
                spellCheck={false}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                className="min-h-64 w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
                placeholder="在此粘贴或输入 JSON…"
              />
              {errorAlert}
            </section>

            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">输出结果</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {formatResult?.ok ? formatResult.value.length : 0} 字符
                </span>
              </div>
              <pre className="min-h-48 overflow-auto rounded-[var(--radius-control)] border border-line bg-elevated p-3 font-mono text-[12px] leading-relaxed text-ink">
                {formatResult?.ok ? formatResult.value : '—'}
              </pre>
            </section>
          </>
        )}

        {mode === 'diff' && (
          <>
            <section className="surface-card grid gap-4 rounded-[var(--radius-card)] p-4 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <label className="text-[13px] font-semibold text-ink" htmlFor="json-diff-left">
                  左侧 JSON
                </label>
                <textarea
                  id="json-diff-left"
                  spellCheck={false}
                  value={leftInput}
                  onChange={(event) => setLeftInput(event.target.value)}
                  className="min-h-52 w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
                />
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <label className="text-[13px] font-semibold text-ink" htmlFor="json-diff-right">
                  右侧 JSON
                </label>
                <textarea
                  id="json-diff-right"
                  spellCheck={false}
                  value={rightInput}
                  onChange={(event) => setRightInput(event.target.value)}
                  className="min-h-52 w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
                />
              </div>
              {errorAlert}
            </section>

            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">结构差异</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">{diffRows.length} 项</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {diffRows.map((row, index) => (
                  <div
                    key={`${row.path}-${index}`}
                    className={`grid gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-[12px] ${KIND_CLASS[row.kind]}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-mono">{row.path}</span>
                      <span className="shrink-0 rounded-[var(--radius-pill)] border border-current px-2 py-0.5 font-mono text-[11px]">
                        {KIND_LABEL[row.kind]}
                      </span>
                    </div>
                    <div className="grid gap-1 font-mono tabular-nums sm:grid-cols-2">
                      <span className="break-all">左：{truncate(stringify(row.left))}</span>
                      <span className="break-all">右：{truncate(stringify(row.right))}</span>
                    </div>
                  </div>
                ))}
                {diffRows.length === 0 && (
                  <p className="py-8 text-center text-[12px] text-ink-faint">两侧 JSON 均为空或存在语法错误</p>
                )}
              </div>
            </section>
          </>
        )}

        {mode === 'ts' && (
          <>
            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">来源 JSON</h2>
                <span className="font-mono text-[11px] text-ink-faint">生成接口定义</span>
              </div>
              <textarea
                aria-label="来源 JSON"
                spellCheck={false}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                className="min-h-52 w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
              />
              {errorAlert}
            </section>

            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">TypeScript 接口</h2>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<FileCode2 size={14} />}
                  onClick={handleCopy}
                >
                  复制代码
                </Button>
              </div>
              <pre className="min-h-48 overflow-auto rounded-[var(--radius-control)] border border-line bg-elevated p-3 font-mono text-[12px] leading-relaxed text-ink">
                {tsResult || '—'}
              </pre>
            </section>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
