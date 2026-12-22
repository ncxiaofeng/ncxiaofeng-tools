import { Copy, RotateCcw } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import { REGEX_PRESETS, testRegex, type RegexMatch } from './engine/regex';

type ResultView = 'list' | 'highlight';

const FLAG_OPTIONS = [
  { flag: 'g', label: '全局' },
  { flag: 'i', label: '忽略大小写' },
  { flag: 'm', label: '多行' },
  { flag: 's', label: '点号换行' },
  { flag: 'u', label: 'Unicode' },
] as const;

const INPUT_CLASS =
  'w-full rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 font-mono text-[13px] text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none';

function renderHighlightedText(input: string, matches: RegexMatch[]): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  matches.forEach((match, index) => {
    if (match.index < cursor) return;
    if (match.index > cursor) {
      nodes.push(<span key={`t-${index}`}>{input.slice(cursor, match.index)}</span>);
    }
    if (match.text.length === 0) {
      nodes.push(
        <mark
          key={`m-${index}`}
          title="零宽匹配"
          className="mx-0.5 rounded-[var(--radius-control)] bg-accent-soft px-1 text-ink"
        >
          ◆
        </mark>,
      );
    } else {
      nodes.push(
        <mark
          key={`m-${index}`}
          className="rounded-[var(--radius-control)] bg-accent-soft px-0.5 text-ink"
        >
          {match.text}
        </mark>,
      );
    }
    cursor = match.index + match.text.length;
  });
  if (cursor < input.length) nodes.push(<span key="tail">{input.slice(cursor)}</span>);
  return nodes;
}

export default function RegexTester() {
  const [pattern, setPattern] = useState(REGEX_PRESETS[0]?.pattern ?? '');
  const [flags, setFlags] = useState(REGEX_PRESETS[0]?.flags ?? 'g');
  const [input, setInput] = useState(REGEX_PRESETS[0]?.sample ?? '');
  const [activePreset, setActivePreset] = useState<string | null>(REGEX_PRESETS[0]?.label ?? null);
  const [view, setView] = useState<ResultView>('list');
  const [copyMessage, setCopyMessage] = useState('');

  const result = useMemo(() => testRegex(pattern, flags, input), [pattern, flags, input]);

  const toggleFlag = (flag: string) => {
    setActivePreset(null);
    setFlags((previous) =>
      previous.includes(flag)
        ? previous.replace(flag, '')
        : Array.from(new Set([...Array.from(previous), flag])).join(''),
    );
  };

  const applyPreset = (label: string, nextPattern: string, nextFlags: string, sample: string) => {
    setPattern(nextPattern);
    setFlags(nextFlags);
    setInput(sample);
    setActivePreset(label);
    setCopyMessage('');
  };

  const handleCopyMatches = async () => {
    if (!result.ok) return;
    const lines = result.matches.map((match, index) => {
      const groupText = match.groups
        .slice(1)
        .map((group) => `$${group.index}${group.name ? `<${group.name}>` : ''}=${group.value}`)
        .join('  ');
      return `#${index + 1} @${match.index} ${match.text}${groupText ? ` | ${groupText}` : ''}`;
    });
    const ok = await copyText(lines.join('\n'));
    setCopyMessage(ok ? '已复制匹配结果' : '复制失败，请手动选中复制');
  };

  const handleClear = () => {
    setPattern('');
    setFlags('g');
    setInput('');
    setActivePreset(null);
    setCopyMessage('');
  };

  return (
    <ToolLayout
      toolId="regex-tester"
      title="正则表达式测试器"
      description="实时验证正则、切换 g/i/m/s/u 标志、查看高亮匹配与捕获组，内置常用中文正则预设"
      runtime="local"
      category="text"
      icon="ScanSearch"
      layout="split"
    >
      <div className="flex flex-col gap-4">
        <PanelSection title="常用预设" hint="一键填入示例">
          <div className="flex flex-wrap gap-1.5">
            {REGEX_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                aria-pressed={activePreset === preset.label}
                onClick={() => applyPreset(preset.label, preset.pattern, preset.flags, preset.sample)}
                className={`rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] transition-natural ${
                  activePreset === preset.label
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line bg-elevated text-ink-soft hover:border-line-strong hover:text-ink'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <p className="text-[12px] leading-relaxed text-ink-faint">
            点击预设将同时填入表达式、标志位与可直接命中的示例文本。
          </p>
        </PanelSection>

        <PanelSection title="标志位" hint="g i m s u">
          <div className="flex flex-wrap gap-1.5">
            {FLAG_OPTIONS.map(({ flag, label }) => {
              const active = flags.includes(flag);
              return (
                <button
                  key={flag}
                  type="button"
                  aria-pressed={active}
                  title={label}
                  onClick={() => toggleFlag(flag)}
                  className={`flex min-w-[52px] flex-col items-center gap-0.5 rounded-[var(--radius-control)] border px-2.5 py-1.5 transition-natural ${
                    active
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <span className="font-mono text-[13px] font-semibold">{flag}</span>
                  <span className="text-[11px] text-ink-faint">{label}</span>
                </button>
              );
            })}
          </div>
        </PanelSection>

        <PanelSection title="结果视图">
          <FluidSegmented
            layoutId="regex-tester-view"
            ariaLabel="结果视图"
            value={view}
            onChange={setView}
            compact
            options={[
              { value: 'list', label: '匹配列表' },
              { value: 'highlight', label: '文本高亮' },
            ]}
          />
        </PanelSection>

        <PanelSection title="操作">
          <Button
            size="sm"
            icon={<Copy size={14} />}
            onClick={handleCopyMatches}
            disabled={!result.ok || result.matches.length === 0}
          >
            复制匹配结果
          </Button>
          <Button size="sm" icon={<RotateCcw size={14} />} onClick={handleClear}>
            清空
          </Button>
          {copyMessage && <p className="text-[12px] text-ink-faint">{copyMessage}</p>}
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">正则表达式</h2>
            <code className="max-w-full truncate rounded-[var(--radius-control)] bg-elevated px-2 py-1 font-mono text-[12px] text-ink">
              /{pattern || '…'}/{flags}
            </code>
          </div>
          <input
            value={pattern}
            onChange={(event) => {
              setPattern(event.target.value);
              setActivePreset(null);
            }}
            aria-label="正则表达式"
            placeholder="输入正则表达式，例如 (?<year>\d{4})-\d{2}-\d{2}"
            spellCheck={false}
            className={INPUT_CLASS}
          />
          {!result.ok && (
            <p
              role="alert"
              className="mt-3 rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3 py-2 text-[12px] leading-relaxed text-ink"
            >
              正则语法错误：{result.error}
            </p>
          )}
        </section>

        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">测试文本</h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {input.length} 字符
            </span>
          </div>
          <textarea
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setActivePreset(null);
            }}
            aria-label="测试文本"
            placeholder="在此输入或粘贴待测试的文本…"
            spellCheck={false}
            className="min-h-44 w-full resize-y rounded-[var(--radius-control)] border border-line bg-elevated p-4 font-mono text-[13px] leading-relaxed text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none"
          />
        </section>

        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">匹配结果</h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-soft">
              {result.ok ? `共 ${result.matches.length} 处匹配` : '表达式无效'}
            </span>
          </div>

          {!result.ok ? (
            <p className="rounded-[var(--radius-control)] border border-line bg-elevated p-4 text-[12px] leading-relaxed text-ink-faint">
              请修正表达式语法（检查括号、转义与字符类是否闭合）后查看匹配结果。
            </p>
          ) : result.matches.length === 0 ? (
            <p className="rounded-[var(--radius-control)] border border-line bg-elevated p-4 text-[12px] leading-relaxed text-ink-faint">
              未找到匹配项，可调整表达式、标志位或测试文本后重试。
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {result.truncated && (
                <p
                  role="status"
                  className="rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3 py-2 text-[12px] leading-relaxed text-ink"
                >
                  结果已截断：匹配数量达到 1000 处上限，或输入超过 200000 字符，仅展示部分结果。
                </p>
              )}

              {view === 'list' ? (
                <ol className="flex flex-col gap-2.5">
                  {result.matches.map((match, index) => (
                    <li
                      key={`${match.index}-${index}`}
                      className="rounded-[var(--radius-control)] border border-line bg-elevated p-3"
                    >
                      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-mono text-[12px] font-semibold tabular-nums text-ink">
                          #{index + 1}
                          <span className="ml-2 text-ink-faint">位置 {match.index}</span>
                        </span>
                        <mark className="max-w-full truncate rounded-[var(--radius-control)] bg-accent-soft px-1.5 py-0.5 font-mono text-[12px] text-ink">
                          {match.text.length > 0 ? match.text : '（零宽匹配）'}
                        </mark>
                      </div>
                      <table className="w-full border-collapse text-left text-[12px]">
                        <thead>
                          <tr className="border-b border-line text-ink-soft">
                            <th className="py-1.5 pr-2 font-medium">组号</th>
                            <th className="py-1.5 pr-2 font-medium">名称</th>
                            <th className="py-1.5 font-medium">捕获内容</th>
                          </tr>
                        </thead>
                        <tbody className="font-mono">
                          {match.groups.map((group) => (
                            <tr key={group.index} className="border-b border-line last:border-b-0">
                              <td className="py-1.5 pr-2 tabular-nums text-ink-faint">
                                {group.index}
                              </td>
                              <td className="py-1.5 pr-2 text-ink-soft">
                                {group.name ?? '—'}
                              </td>
                              <td className="break-all py-1.5 text-ink">
                                {group.value.length > 0 ? group.value : '（未参与匹配）'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-[var(--radius-control)] border border-line bg-elevated p-4 font-mono text-[12px] leading-relaxed text-ink">
                  {renderHighlightedText(
                    input.length > 200000 ? input.slice(0, 200000) : input,
                    result.matches,
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
