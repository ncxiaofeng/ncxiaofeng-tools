import {
  DatabaseBackup,
  Download,
  FileJson,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { EmptyState } from '../../shared/components/EmptyState';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Modal } from '../../shared/ui/Modal';
import {
  applyRestore,
  backupFileName,
  clearModule,
  countEntries,
  createBackup,
  parseBackup,
  planRestore,
  scanStorageModules,
  serializeBackup,
  type BackupFile,
  type RestoreMode,
  type RestorePlan,
  type StorageModuleSummary,
} from './engine/backup';

const RESTORE_OPTIONS: readonly { value: RestoreMode; label: string }[] = [
  { value: 'merge', label: '合并恢复' },
  { value: 'overwrite', label: '覆盖恢复' },
];

const ACTION_LABELS: Readonly<Record<'create' | 'overwrite' | 'merge', string>> = {
  create: '新增',
  overwrite: '覆盖',
  merge: '合并',
};

function safeScan(): StorageModuleSummary[] {
  try {
    return scanStorageModules(window.localStorage);
  } catch {
    return [];
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function DataBackup() {
  const [summaries, setSummaries] = useState<StorageModuleSummary[]>(() => safeScan());
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [needsReload, setNeedsReload] = useState(false);
  const [pendingClear, setPendingClear] = useState<StorageModuleSummary | null>(null);
  const [parsedBackup, setParsedBackup] = useState<BackupFile | null>(null);
  const [importedFile, setImportedFile] = useState<{ name: string; size: number } | null>(null);
  const [importError, setImportError] = useState('');
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [restorePlan, setRestorePlan] = useState<RestorePlan | null>(null);

  const refresh = useCallback(() => {
    setSummaries(safeScan());
  }, []);

  const report = (text: string) => {
    setError('');
    setMessage(text);
  };

  const reportError = (text: string) => {
    setMessage('');
    setError(text);
  };

  const handleExport = () => {
    try {
      const storage = window.localStorage;
      const backup = createBackup(storage);
      if (backup.modules.length === 0) {
        setError('');
        setMessage('当前没有可导出的 FengTools 本地数据。');
        return;
      }
      const content = serializeBackup(backup);
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = backupFileName();
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
      const entries = backup.modules.reduce((total, module) => total + countEntries(module.data), 0);
      report(`已导出 ${backup.modules.length} 个模块、共 ${entries} 条数据；备份文件只保存在你的电脑上。`);
    } catch {
      reportError('导出失败：浏览器本地存储不可用或被禁用，请检查隐私设置后重试。');
    }
  };

  const readBackupFile = async (file: File) => {
    setImportError('');
    setParsedBackup(null);
    setRestorePlan(null);
    setImportedFile({ name: file.name, size: file.size });
    try {
      const text = await file.text();
      const result = parseBackup(text);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      setParsedBackup(result.backup);
    } catch {
      setImportError('读取备份文件失败，请确认文件未被移动或占用后重试。');
    }
  };

  const { isDragging, openFileDialog, inputRef, handleFiles } = useFileDrop({
    onFiles: (files) => {
      const file = files[0];
      if (file) void readBackupFile(file);
    },
    accept: '.json,application/json',
    multiple: false,
  });

  const handleClearConfirmed = () => {
    if (!pendingClear) return;
    try {
      const removed = clearModule(window.localStorage, pendingClear.key);
      setPendingClear(null);
      refresh();
      setNeedsReload(true);
      report(removed ? `已清空「${pendingClear.label}」模块的本地数据。` : '该模块当前没有数据。');
    } catch (caught) {
      setPendingClear(null);
      reportError(caught instanceof Error ? caught.message : '清空失败，请稍后重试。');
    }
  };

  const openRestoreConfirm = () => {
    if (!parsedBackup) return;
    try {
      const plan = planRestore(parsedBackup, restoreMode, window.localStorage);
      setRestorePlan(plan);
      setImportError('');
    } catch {
      reportError('生成恢复计划失败，请检查备份文件与浏览器存储状态。');
    }
  };

  const handleRestoreConfirmed = () => {
    if (!restorePlan) return;
    try {
      const { written } = applyRestore(restorePlan, window.localStorage);
      setRestorePlan(null);
      setNeedsReload(true);
      refresh();
      report(`已恢复 ${written} 个模块（${restoreMode === 'merge' ? '合并' : '覆盖'}模式）。刷新页面后新数据生效。`);
    } catch (caught) {
      setRestorePlan(null);
      reportError(caught instanceof Error ? caught.message : '恢复失败，请稍后重试。');
    }
  };

  const backupEntries = parsedBackup
    ? parsedBackup.modules.reduce((total, module) => total + countEntries(module.data), 0)
    : 0;
  const totalEntries = summaries.reduce((total, item) => total + item.entries, 0);
  const totalBytes = summaries.reduce((total, item) => total + item.bytes, 0);

  return (
    <ToolLayout
      toolId="data-backup"
      title="全站数据备份与恢复"
      description="自动扫描主题 / 收藏 / 习惯 / 纪念日 / 轻记账 / 游戏最高分等全部本地数据，一键导出标准 JSON 备份，支持预览、合并或覆盖安全恢复与按模块清空"
      runtime="local"
      category="daily"
      icon="DatabaseBackup"
      headerActions={
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            icon={<RefreshCw size={14} strokeWidth={1.8} />}
            onClick={() => {
              refresh();
              report('已重新扫描当前浏览器的 FengTools 本地数据。');
            }}
          >
            刷新
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Download size={14} strokeWidth={1.8} />}
            onClick={handleExport}
          >
            导出备份
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {(message || error) && (
          <div
            role={error ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border px-4 py-3 text-[12px] leading-relaxed ${
              error ? 'border-line bg-accent-soft text-ink' : 'border-line bg-elevated/60 text-ink'
            }`}
          >
            <span className="flex items-start gap-2">
              <ShieldAlert size={15} strokeWidth={1.8} className="mt-0.5 shrink-0 text-accent" />
              {error || message}
            </span>
            {needsReload && (
              <Button size="sm" onClick={() => window.location.reload()}>
                刷新页面
              </Button>
            )}
          </div>
        )}

        <PanelSection
          title="本地数据概览"
          hint={`${summaries.length} 个模块 · ${totalEntries} 条数据 · ${formatBytes(totalBytes)}`}
        >
          {summaries.length === 0 ? (
            <EmptyState
              compact
              icon={<DatabaseBackup size={22} strokeWidth={1.6} />}
              title="当前浏览器还没有 FengTools 本地数据"
              description="使用过习惯打卡、纪念日、轻记账等工具后，相关数据会自动出现在这里，并可随时导出备份。"
            />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {summaries.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-elevated/50 px-3 py-2"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-card)] bg-surface text-ink-soft">
                    <FileJson size={15} strokeWidth={1.7} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-ink">{item.label}</p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-ink-faint">
                      {item.key} · {item.entries} 条 · {formatBytes(item.bytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`清空模块 ${item.label}`}
                    onClick={() => setPendingClear(item)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-surface hover:text-accent"
                  >
                    <Trash2 size={14} strokeWidth={1.8} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] leading-relaxed text-ink-faint">
            自动扫描「fengtools-app」、「fengtools:*」与「fengtools-*」键族，覆盖主题 / 收藏 / 最近使用、习惯打卡、纪念日、轻记账、人生小格、番茄钟与游戏最高分等。
            备份仅包含本地数据，不包含你在工具中临时选择、从未保存的任何文件。
          </p>
        </PanelSection>

        <PanelSection title="从备份恢复" hint="JSON">
          <div
            className={`flex min-h-32 flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-dashed p-5 text-center transition-natural ${
              isDragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-elevated/40'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(event) => {
                handleFiles(Array.from(event.target.files ?? []));
                event.target.value = '';
              }}
            />
            <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-card)] bg-surface text-ink-soft">
              <UploadCloud size={20} strokeWidth={1.6} />
            </span>
            <p className="text-[13px] font-medium text-ink">拖放备份 JSON 到窗口任意位置，或点击选择</p>
            <p className="font-mono text-[10px] text-ink-faint">仅接受 FengTools 备份文件 · 全程本地解析</p>
            <Button size="sm" icon={<UploadCloud size={14} strokeWidth={1.8} />} onClick={openFileDialog}>
              选择备份文件
            </Button>
          </div>

          {importError && (
            <p role="alert" className="rounded-[var(--radius-control)] border border-line bg-accent-soft px-3 py-2 text-[12px] leading-relaxed text-ink">
              {importError}
            </p>
          )}

          {importedFile && parsedBackup && (
            <div className="rounded-[var(--radius-card)] border border-line bg-elevated/40 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="truncate text-[12px] font-medium text-ink">{importedFile.name}</p>
                <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                  {formatBytes(importedFile.size)} · schema v{parsedBackup.schemaVersion}
                </span>
              </div>
              <p className="mt-1 font-mono text-[10px] tabular-nums text-ink-faint">
                导出时间 {formatDateTime(parsedBackup.exportedAt)} · {parsedBackup.modules.length} 个模块 · {backupEntries} 条数据
              </p>
              <ul className="mt-2 flex max-h-52 flex-col gap-1 overflow-auto">
                {parsedBackup.modules.map((module) => (
                  <li
                    key={module.key}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="min-w-0 truncate text-ink">{module.label}</span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-ink-faint">
                      {countEntries(module.data)} 条 · {module.format === 'json' ? 'JSON' : '文本'}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-col gap-1 text-[11px] text-ink-faint">
                恢复方式
                <FluidSegmented
                  layoutId="backup-restore-mode"
                  ariaLabel="恢复方式"
                  options={RESTORE_OPTIONS}
                  value={restoreMode}
                  onChange={setRestoreMode}
                  compact
                />
                <span className="text-[10px] leading-relaxed">
                  合并恢复会保留当前数据，将备份中的数组按条目合并、对象递归合并；覆盖恢复会以备份内容替换同模块数据。
                </span>
              </div>
              <div className="mt-3">
                <Button
                  variant="primary"
                  icon={<DatabaseBackup size={15} strokeWidth={1.8} />}
                  onClick={openRestoreConfirm}
                >
                  恢复选中备份（{restoreMode === 'merge' ? '合并' : '覆盖'}）
                </Button>
              </div>
            </div>
          )}
          {importedFile && !parsedBackup && !importError && (
            <p role="status" className="text-[11px] leading-relaxed text-ink-faint">
              正在读取并校验备份文件…
            </p>
          )}
        </PanelSection>

        <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-ink-faint">
          <ShieldAlert size={13} strokeWidth={1.7} className="mt-0.5 shrink-0" />
          备份文件包含你的个人本地数据，请妥善保管，不要上传到不信任的位置；恢复或清空后建议刷新页面，使各工具重新读取最新数据。
        </p>
      </div>

      <Modal
        open={pendingClear !== null}
        onClose={() => setPendingClear(null)}
        labelledBy="backup-clear-title"
        className="max-w-lg"
      >
        <div className="p-5">
          <h2 id="backup-clear-title" className="text-[15px] font-semibold text-ink">
            确认清空「{pendingClear?.label}」？
          </h2>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
            这会立即删除该模块在本浏览器内的全部本地数据，且无法撤销。建议先点击「导出备份」保存一份完整备份。
          </p>
          <p className="mt-2 font-mono text-[10px] text-ink-faint">{pendingClear?.key}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button size="sm" onClick={() => setPendingClear(null)}>
              取消
            </Button>
            <Button size="sm" variant="primary" onClick={handleClearConfirmed}>
              确认清空
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={restorePlan !== null}
        onClose={() => setRestorePlan(null)}
        labelledBy="backup-restore-title"
        className="max-w-lg"
      >
        <div className="p-5">
          <h2 id="backup-restore-title" className="text-[15px] font-semibold text-ink">
            确认恢复备份（{restoreMode === 'merge' ? '合并' : '覆盖'}模式）
          </h2>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
            {restoreMode === 'merge'
              ? '将保留当前数据，并把备份内容合并进来；数组条目按 id / 结构去重，对象递归合并。'
              : '将使用备份内容替换同模块的现有本地数据，未出现在备份中的模块保持不变。'}
          </p>
          <ul className="mt-3 flex max-h-56 flex-col gap-1 overflow-auto">
            {restorePlan?.writes.map((write) => (
              <li
                key={write.key}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated/50 px-2.5 py-1.5 text-[11px]"
              >
                <span className="min-w-0 truncate text-ink">{write.label}</span>
                <span className="shrink-0 rounded-[var(--radius-pill)] border border-line bg-surface px-2 py-0.5 text-[10px] text-ink-soft">
                  {ACTION_LABELS[write.action]}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
            恢复操作不可撤销，但你可以用刚导出的备份再次恢复。完成后页面会提示刷新。
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button size="sm" onClick={() => setRestorePlan(null)}>
              取消
            </Button>
            <Button size="sm" variant="primary" onClick={handleRestoreConfirmed}>
              确认恢复
            </Button>
          </div>
        </div>
      </Modal>
    </ToolLayout>
  );
}
