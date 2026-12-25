import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Switch } from '../../shared/ui/Switch';
import { copyText } from '../../shared/utils/clipboard';
import { downloadBlob } from '../../shared/utils/image';
import {
  computeTextDiff,
  generateUnifiedPatch,
  SAMPLE_NEW_TEXT,
  SAMPLE_OLD_TEXT,
  type InlineSegment,
} from './engine';

type ViewMode = 'split' | 'unified';

const VIEW_OPTIONS: ReadonlyArray<{ value: ViewMode; label: string }> = [
  { value: 'split', label: '并排对比' },
  { value: 'unified', label: '行内对比' },
];

function SegmentText({
  text,
  segments,
  kind,
}: {
  text: string;
  segments?: InlineSegment[];
  kind: 'add' | 'remove';
}) {
  if (!segments || segments.length === 0) {
    return <span>{text || '\u00A0'}</span>;
  }
  const markBg = kind === 'add' ? 'var(--diff-add-mark)' : 'var(--diff-del-mark)';
  return (
    <>
      {segments.map((seg, idx) =>
        seg.type === 'equal' ? (
          <span key={idx}>{seg.text}</span>
        ) : (
          <mark
            key={idx}
            className="rounded-[3px] px-0.5 text-ink"
            style={{ backgroundColor: markBg }}
          >
            {seg.text}
          </mark>
        ),
      )}
    </>
  );
}

export default function TextDiffTool() {
  const [oldText, setOldText] = useState(SAMPLE_OLD_TEXT);
  const [newText, setNewText] = useState(SAMPLE_NEW_TEXT);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [copiedPatch, setCopiedPatch] = useState(false);

  const diff = useMemo(
    () => computeTextDiff(oldText, newText, { ignoreWhitespace, ignoreCase }),
    [oldText, newText, ignoreWhitespace, ignoreCase],
  );

  const patchText = useMemo(
    () =>
      generateUnifiedPatch(oldText, newText, {
        ignoreWhitespace,
        ignoreCase,
        oldLabel: 'a/original.txt',
        newLabel: 'b/modified.txt',
      }),
    [oldText, newText, ignoreWhitespace, ignoreCase],
  );

  const visibleSideRows = useMemo(
    () => (onlyChanges ? diff.sideBySide.filter((row) => row.type !== 'equal') : diff.sideBySide),
    [diff.sideBySide, onlyChanges],
  );

  const visibleUnifiedRows = useMemo(
    () => (onlyChanges ? diff.unified.filter((row) => row.type !== 'equal') : diff.unified),
    [diff.unified, onlyChanges],
  );

  const handleSwap = () => {
    setOldText(newText);
    setNewText(oldText);
  };

  const handleSample = () => {
    setOldText(SAMPLE_OLD_TEXT);
    setNewText(SAMPLE_NEW_TEXT);
  };

  const handleClear = () => {
    setOldText('');
    setNewText('');
  };

  const handleCopyPatch = async () => {
    if (!patchText) return;
    if (await copyText(patchText)) {
      setCopiedPatch(true);
      window.setTimeout(() => setCopiedPatch(false), 1600);
    }
  };

  const handleDownloadPatch = () => {
    if (!patchText) return;
    downloadBlob(new Blob([patchText], { type: 'text/x-diff;charset=utf-8' }), 'changes.patch');
  };

  return (
    <ToolLayout
      toolId="text-diff"
      title="文本差异对比"
      description="行级与字符级精确 Diff 高亮，支持并排 / 行内切换、空白与大小写忽略及 Unified Patch 导出"
      runtime="local"
      category="text"
      icon="GitCompareArrows"
      layout="split"
      headerActions={
        <>
          <Button
            size="sm"
            icon={copiedPatch ? <Check size={14} /> : <Copy size={14} />}
            onClick={handleCopyPatch}
            disabled={!patchText}
          >
            {copiedPatch ? '已复制 Patch' : '复制 Patch'}
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Download size={14} />}
            onClick={handleDownloadPatch}
            disabled={!patchText}
          >
            导出 .patch
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="视图模式">
          <FluidSegmented
            layoutId="text-diff-view-mode"
            ariaLabel="对比视图模式"
            options={VIEW_OPTIONS}
            value={viewMode}
            onChange={setViewMode}
          />
        </PanelSection>

        <PanelSection title="比对选项">
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>忽略首尾与连续空白</span>
            <Switch
              checked={ignoreWhitespace}
              onChange={setIgnoreWhitespace}
              ariaLabel="忽略空白"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>忽略字母大小写</span>
            <Switch checked={ignoreCase} onChange={setIgnoreCase} ariaLabel="忽略大小写" />
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>仅展示变更行</span>
            <Switch checked={onlyChanges} onChange={setOnlyChanges} ariaLabel="仅展示变更行" />
          </div>
        </PanelSection>

        <PanelSection title="变更统计" hint={diff.hasChanges ? '检测到差异' : '内容一致'}>
          <dl className="grid grid-cols-3 gap-2 text-[12px]">
            <div
              className="rounded-[var(--radius-control)] border border-line px-2.5 py-2"
              style={{ backgroundColor: 'var(--diff-add-bg)' }}
            >
              <dt className="text-[11px] text-ink-soft">新增</dt>
              <dd
                className="mt-0.5 font-mono text-base font-semibold tabular-nums"
                style={{ color: 'var(--diff-add-ink)' }}
              >
                +{diff.stats.added}
              </dd>
            </div>
            <div
              className="rounded-[var(--radius-control)] border border-line px-2.5 py-2"
              style={{ backgroundColor: 'var(--diff-del-bg)' }}
            >
              <dt className="text-[11px] text-ink-soft">删除</dt>
              <dd
                className="mt-0.5 font-mono text-base font-semibold tabular-nums"
                style={{ color: 'var(--diff-del-ink)' }}
              >
                -{diff.stats.removed}
              </dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2">
              <dt className="text-[11px] text-ink-soft">未变</dt>
              <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-ink">
                {diff.stats.unchanged}
              </dd>
            </div>
          </dl>
          <p className="font-mono text-[11px] tabular-nums text-ink-faint">
            原文 {diff.stats.oldLines} 行 · 新文 {diff.stats.newLines} 行
          </p>
        </PanelSection>

        <PanelSection title="快捷操作">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<ArrowLeftRight size={14} />} onClick={handleSwap}>
              左右互换
            </Button>
            <Button size="sm" icon={<Sparkles size={14} />} onClick={handleSample}>
              示例
            </Button>
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={handleClear}>
              清空
            </Button>
          </div>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <section className="surface-card grid gap-4 rounded-[var(--radius-card)] p-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="text-diff-old" className="text-[13px] font-semibold text-ink">
                原始文本（左）
              </label>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {diff.stats.oldLines} 行
              </span>
            </div>
            <textarea
              id="text-diff-old"
              spellCheck={false}
              value={oldText}
              onChange={(event) => setOldText(event.target.value)}
              placeholder="在此粘贴原始文本…"
              className="min-h-44 w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="text-diff-new" className="text-[13px] font-semibold text-ink">
                修改后文本（右）
              </label>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {diff.stats.newLines} 行
              </span>
            </div>
            <textarea
              id="text-diff-new"
              spellCheck={false}
              value={newText}
              onChange={(event) => setNewText(event.target.value)}
              placeholder="在此粘贴修改后文本…"
              className="min-h-44 w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
            />
          </div>
        </section>

        <section className="surface-card overflow-hidden rounded-[var(--radius-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-[13px] font-semibold text-ink">
              差异检视 · {viewMode === 'split' ? '并排对比' : '行内对比'}
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {diff.hasChanges
                ? `+${diff.stats.added} / -${diff.stats.removed} 处行变更`
                : '两份文本完全一致'}
            </span>
          </div>

          {diff.lines.length === 0 ? (
            <div className="px-4 py-12 text-center text-[12px] text-ink-faint">
              输入两侧文本即可实时展示行级与字符级差异
            </div>
          ) : viewMode === 'split' ? (
            visibleSideRows.length === 0 ? (
              <div className="px-4 py-10 text-center text-[12px] text-ink-faint">
                当前筛选条件下无差异行（两份文本内容一致）
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse font-mono text-[12px] leading-6">
                  <colgroup>
                    <col className="w-11" />
                    <col className="w-6" />
                    <col className="w-1/2" />
                    <col className="w-11" />
                    <col className="w-6" />
                    <col className="w-1/2" />
                  </colgroup>
                  <tbody>
                    {visibleSideRows.map((row, index) => {
                      const leftChanged = row.type === 'remove' || row.type === 'modify';
                      const rightChanged = row.type === 'add' || row.type === 'modify';
                      return (
                        <tr key={index} className="border-b border-line/60 last:border-b-0">
                          <td
                            className="select-none border-r border-line/60 px-2 py-0.5 text-right text-[11px] tabular-nums text-ink-faint"
                            style={leftChanged ? { backgroundColor: 'var(--diff-del-bg)' } : undefined}
                          >
                            {row.left?.lineNumber ?? ''}
                          </td>
                          <td
                            className="select-none px-1 py-0.5 text-center text-[11px] font-semibold"
                            style={
                              leftChanged
                                ? {
                                    backgroundColor: 'var(--diff-del-bg)',
                                    color: 'var(--diff-del-ink)',
                                  }
                                : undefined
                            }
                          >
                            {leftChanged ? '-' : ''}
                          </td>
                          <td
                            className="border-r border-line px-2 py-0.5 whitespace-pre-wrap break-all text-ink"
                            style={
                              leftChanged
                                ? { backgroundColor: 'var(--diff-del-bg)' }
                                : row.left === null
                                  ? { backgroundColor: 'var(--bg-elevated)' }
                                  : undefined
                            }
                          >
                            {row.left ? (
                              <SegmentText
                                text={row.left.text}
                                segments={row.left.segments}
                                kind="remove"
                              />
                            ) : (
                              '\u00A0'
                            )}
                          </td>

                          <td
                            className="select-none border-r border-line/60 px-2 py-0.5 text-right text-[11px] tabular-nums text-ink-faint"
                            style={rightChanged ? { backgroundColor: 'var(--diff-add-bg)' } : undefined}
                          >
                            {row.right?.lineNumber ?? ''}
                          </td>
                          <td
                            className="select-none px-1 py-0.5 text-center text-[11px] font-semibold"
                            style={
                              rightChanged
                                ? {
                                    backgroundColor: 'var(--diff-add-bg)',
                                    color: 'var(--diff-add-ink)',
                                  }
                                : undefined
                            }
                          >
                            {rightChanged ? '+' : ''}
                          </td>
                          <td
                            className="px-2 py-0.5 whitespace-pre-wrap break-all text-ink"
                            style={
                              rightChanged
                                ? { backgroundColor: 'var(--diff-add-bg)' }
                                : row.right === null
                                  ? { backgroundColor: 'var(--bg-elevated)' }
                                  : undefined
                            }
                          >
                            {row.right ? (
                              <SegmentText
                                text={row.right.text}
                                segments={row.right.segments}
                                kind="add"
                              />
                            ) : (
                              '\u00A0'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : visibleUnifiedRows.length === 0 ? (
            <div className="px-4 py-10 text-center text-[12px] text-ink-faint">
              当前筛选条件下无差异行（两份文本内容一致）
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[12px] leading-6">
                <colgroup>
                  <col className="w-11" />
                  <col className="w-11" />
                  <col className="w-6" />
                  <col />
                </colgroup>
                <tbody>
                  {visibleUnifiedRows.map((row, index) => {
                    const bg =
                      row.type === 'add'
                        ? 'var(--diff-add-bg)'
                        : row.type === 'remove'
                          ? 'var(--diff-del-bg)'
                          : undefined;
                    const signColor =
                      row.type === 'add'
                        ? 'var(--diff-add-ink)'
                        : row.type === 'remove'
                          ? 'var(--diff-del-ink)'
                          : undefined;
                    const sign = row.type === 'add' ? '+' : row.type === 'remove' ? '-' : ' ';
                    return (
                      <tr
                        key={index}
                        className="border-b border-line/60 last:border-b-0"
                        style={bg ? { backgroundColor: bg } : undefined}
                      >
                        <td className="select-none border-r border-line/50 px-2 py-0.5 text-right text-[11px] tabular-nums text-ink-faint">
                          {row.oldLine ?? ''}
                        </td>
                        <td className="select-none border-r border-line/50 px-2 py-0.5 text-right text-[11px] tabular-nums text-ink-faint">
                          {row.newLine ?? ''}
                        </td>
                        <td
                          className="select-none px-1 py-0.5 text-center text-[11px] font-semibold"
                          style={signColor ? { color: signColor } : undefined}
                        >
                          {sign}
                        </td>
                        <td className="px-2 py-0.5 whitespace-pre-wrap break-all text-ink">
                          {row.type === 'equal' ? (
                            row.text || '\u00A0'
                          ) : (
                            <SegmentText
                              text={row.text}
                              segments={row.segments}
                              kind={row.type}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
