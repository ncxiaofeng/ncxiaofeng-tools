import {
  ArrowDownAZ,
  ArrowUpAZ,
  Copy,
  Eraser,
  ListFilter,
  Replace,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  analyzeText,
  dedupeLines,
  regexReplace,
  removeEmptyLines,
  sortLines,
} from './engine/stats';

type ActionMode = 'lines' | 'regex';

const SAMPLE_TEXT = [
  '小枫工具箱，全程本地离线运行。',
  'Hello world! It\'s fast and private.',
  '',
  '小枫工具箱，全程本地离线运行。',
  '文本统计与整理可以实时计算中文字数、英文词数与阅读时间。',
  'Hello world! It\'s fast and private.',
  '   ',
  '按行去重、升降序排列、去空行与正则批量替换，一键完成。',
].join('\n');

const FIELD_CLASS =
  'w-full rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 font-mono text-[12px] text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none';

export default function TextStats() {
  const [text, setText] = useState('');
  const [processed, setProcessed] = useState<string | null>(null);
  const [mode, setMode] = useState<ActionMode>('lines');
  const [pattern, setPattern] = useState('');
  const [replacement, setReplacement] = useState('');
  const [flags, setFlags] = useState('g');
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'info'; message: string } | null>(null);
  const [copyMessage, setCopyMessage] = useState('');

  const stats = useMemo(() => analyzeText(text), [text]);

  const applyResult = (value: string) => {
    setProcessed(value);
    setCopyMessage('');
  };

  const runLineAction = (action: 'dedupe' | 'asc' | 'desc' | 'empty') => {
    setFeedback(null);
    if (action === 'dedupe') applyResult(dedupeLines(text));
    if (action === 'asc') applyResult(sortLines(text, 'asc'));
    if (action === 'desc') applyResult(sortLines(text, 'desc'));
    if (action === 'empty') applyResult(removeEmptyLines(text));
  };

  const runRegexReplace = () => {
    const result = regexReplace(text, pattern, replacement, flags);
    if (!result.ok) {
      setFeedback({ kind: 'error', message: `正则语法错误：${result.error}` });
      return;
    }
    applyResult(result.value);
    setFeedback({
      kind: 'info',
      message: result.count > 0 ? `已完成替换，共 ${result.count} 处` : '未找到匹配内容，文本保持不变',
    });
  };

  const handleCopy = async () => {
    const ok = await copyText(processed ?? text);
    setCopyMessage(ok ? '已复制到剪贴板' : '复制失败，请手动选中复制');
  };

  const handleClear = () => {
    setText('');
    setProcessed(null);
    setFeedback(null);
    setCopyMessage('');
  };

  const handleSample = () => {
    setText(SAMPLE_TEXT);
    setProcessed(null);
    setFeedback(null);
    setCopyMessage('');
  };

  const metrics = [
    { label: '中文字数', value: stats.chineseChars, unit: '字' },
    { label: '英文词数', value: stats.englishWords, unit: '词' },
    { label: '字符数（含空格）', value: stats.charsWithSpaces, unit: '字符' },
    { label: '字符数（不含空格）', value: stats.charsWithoutSpaces, unit: '字符' },
    { label: '行数', value: stats.lines, unit: '行' },
    { label: '段落数', value: stats.paragraphs, unit: '段' },
    { label: '预计阅读时间', value: stats.readingMinutes, unit: '分钟' },
  ];

  return (
    <ToolLayout
      toolId="text-stats"
      title="文本统计与整理"
      description="实时统计中英文字数、字符与阅读时间，一键完成按行去重、排序、去空行与正则批量替换"
      runtime="local"
      category="text"
      icon="Type"
      layout="split"
    >
      <div className="flex flex-col gap-4">
        <PanelSection title="整理方式" hint="全本地处理">
          <FluidSegmented
            layoutId="text-stats-mode"
            ariaLabel="整理方式"
            value={mode}
            onChange={setMode}
            compact
            options={[
              { value: 'lines', label: '按行整理' },
              { value: 'regex', label: '正则替换' },
            ]}
          />
          {mode === 'lines' ? (
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" icon={<ListFilter size={14} />} onClick={() => runLineAction('dedupe')}>
                按行去重
              </Button>
              <Button size="sm" icon={<ArrowDownAZ size={14} />} onClick={() => runLineAction('asc')}>
                升序
              </Button>
              <Button size="sm" icon={<ArrowUpAZ size={14} />} onClick={() => runLineAction('desc')}>
                降序
              </Button>
              <Button size="sm" icon={<Eraser size={14} />} onClick={() => runLineAction('empty')}>
                去空行
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <label className="flex flex-col gap-1 text-[12px] text-ink-soft">
                查找表达式
                <input
                  value={pattern}
                  onChange={(event) => setPattern(event.target.value)}
                  placeholder="例如：(\d{11})"
                  aria-label="查找表达式"
                  className={FIELD_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-ink-soft">
                替换为（支持 $1 捕获引用）
                <input
                  value={replacement}
                  onChange={(event) => setReplacement(event.target.value)}
                  placeholder="例如：[$1]"
                  aria-label="替换为"
                  className={FIELD_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-ink-soft">
                标志位（g / i / m / s / u）
                <input
                  value={flags}
                  onChange={(event) => setFlags(event.target.value)}
                  placeholder="g"
                  aria-label="正则标志位"
                  className={FIELD_CLASS}
                />
              </label>
              <Button
                size="sm"
                variant="primary"
                icon={<Replace size={14} />}
                onClick={runRegexReplace}
              >
                正则批量替换
              </Button>
            </div>
          )}
          {feedback && (
            <p
              role="status"
              className={`rounded-[var(--radius-control)] border px-3 py-2 text-[12px] leading-relaxed ${
                feedback.kind === 'error'
                  ? 'border-accent bg-accent-soft text-ink'
                  : 'border-line bg-elevated text-ink-soft'
              }`}
            >
              {feedback.message}
            </p>
          )}
        </PanelSection>

        <PanelSection title="基本操作" hint="复制 · 清空 · 示例">
          <Button size="sm" icon={<Copy size={14} />} onClick={handleCopy}>
            复制结果
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" icon={<Trash2 size={14} />} onClick={handleClear}>
              清空
            </Button>
            <Button size="sm" icon={<Sparkles size={14} />} onClick={handleSample}>
              示例
            </Button>
          </div>
          {copyMessage && <p className="text-[12px] text-ink-faint">{copyMessage}</p>}
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">输入文本</h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {stats.charsWithSpaces} 字符 · {stats.lines} 行
            </span>
          </div>
          <textarea
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setCopyMessage('');
            }}
            aria-label="输入文本"
            placeholder="在此粘贴或输入需要统计与整理的文本，所有内容仅在浏览器本地处理…"
            spellCheck={false}
            className="min-h-64 w-full resize-y rounded-[var(--radius-control)] border border-line bg-elevated p-4 font-mono text-[13px] leading-relaxed text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none"
          />
        </section>

        <section aria-label="实时统计" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="surface-card rounded-[var(--radius-card)] px-4 py-3">
              <p className="text-[12px] text-ink-soft">{metric.label}</p>
              <p className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold tabular-nums text-ink">{metric.value}</span>
                <span className="text-[12px] text-ink-faint">{metric.unit}</span>
              </p>
            </div>
          ))}
        </section>

        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">处理结果预览</h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {processed === null ? '等待操作' : `${processed.length} 字符`}
            </span>
          </div>
          {processed === null ? (
            <p className="rounded-[var(--radius-control)] border border-line bg-elevated p-4 text-[12px] leading-relaxed text-ink-faint">
              点击左侧整理或替换操作后，处理结果将显示在此处，可一键复制。
            </p>
          ) : (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-[var(--radius-control)] border border-line bg-elevated p-4 font-mono text-[12px] leading-relaxed text-ink">
              {processed}
            </pre>
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
