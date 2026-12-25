/**
 * 全站数据备份与恢复纯逻辑：
 * - 扫描所有 FengTools 本地持久化键（`fengtools-app`、`fengtools:*`、`fengtools-*`）；
 * - 生成带 schemaVersion / exportedAt / modules 的标准 JSON 备份；
 * - 严格校验导入文件；
 * - 提供「覆盖」与「合并」两种恢复策略，合并时对数组按 id（或结构）去重并递归合并对象。
 *
 * 安全红线：AI BYOK 配置键 `fengtools:ai-secret-config` 含用户个人 API Key，
 * 被永久排除在扫描 / 导出 / 恢复 / 清空之外，确保分享备份文件绝不会泄露密钥。
 */

import { AI_CONFIG_STORAGE_KEY } from '../../../shared/ai/config';

export const BACKUP_APP_NAME = 'FengTools';
export const BACKUP_SCHEMA_VERSION = 1;
export const APP_STORAGE_KEY = 'fengtools-app';
/** 防止误选超大文件导致页面卡顿（5M 字符 ≈ 正常 localStorage 全量上限的数倍）。 */
export const MAX_BACKUP_CHARS = 5_000_000;

/** 引擎只依赖 Storage 的最小读写接口，便于脱离 DOM 单测。 */
export interface BackupStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ModuleCatalogEntry {
  key: string;
  label: string;
}

/** 已知模块的友好名称（未列出的 `fengtools*` 键仍会被自动扫描并归入“其他本地数据”）。 */
export const MODULE_CATALOG: readonly ModuleCatalogEntry[] = [
  { key: 'fengtools-app', label: '主题、收藏与最近使用' },
  { key: 'fengtools:habit-tracker', label: '习惯打卡' },
  { key: 'fengtools:anniversary-days', label: '纪念日与倒数日' },
  { key: 'fengtools:mini-ledger', label: '极简轻记账' },
  { key: 'fengtools:life-grid', label: '人生小格' },
  { key: 'fengtools:flip-clock', label: '翻页时钟' },
  { key: 'fengtools:led-marquee', label: '手持弹幕' },
  { key: 'fengtools:metronome', label: '节拍器' },
  { key: 'fengtools:sleep-cycle', label: '睡眠周期' },
  { key: 'fengtools:parking-card', label: '临时挪车立牌' },
  { key: 'fengtools:scoreboard-light', label: '记分牌与补光灯' },
  { key: 'fengtools:ambient-noise', label: '专注白噪音混音台' },
  { key: 'fengtools:teleprompter', label: '演讲镜像提词器' },
  { key: 'fengtools-pomodoro-stats', label: '番茄钟统计' },
  { key: 'fengtools-game-2048-best', label: '2048 最高分' },
  { key: 'fengtools-schulte-best', label: '舒尔特最佳成绩' },
  { key: 'fengtools-reaction-best', label: '反应速度最佳成绩' },
] as const;

const CATALOG_MAP: Readonly<Record<string, string>> = Object.fromEntries(
  MODULE_CATALOG.map((entry) => [entry.key, entry.label]),
);

/** 永久排除在备份之外的敏感键（AI BYOK 配置与个人 API Key）。 */
export const BACKUP_EXCLUDED_KEYS: readonly string[] = [AI_CONFIG_STORAGE_KEY] as const;

/** 是否为 FengTools 的本地持久化键；敏感 AI 配置键永远返回 false（备份安全红线）。 */
export function isFengToolsStorageKey(key: string): boolean {
  if (BACKUP_EXCLUDED_KEYS.includes(key)) return false;
  return key === APP_STORAGE_KEY || key.startsWith('fengtools:') || key.startsWith('fengtools-');
}

export function moduleLabel(key: string): string {
  return CATALOG_MAP[key] ?? '其他本地数据';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 递归统计数据条目：数组按长度、对象按键值求和（忽略 version 字段）、原始值计 1。 */
export function countEntries(data: unknown): number {
  if (data === null || data === undefined) return 0;
  if (Array.isArray(data)) return data.length;
  if (isPlainObject(data)) {
    let total = 0;
    for (const [key, value] of Object.entries(data)) {
      if (key === 'version' || key === 'schemaVersion') continue;
      total += countEntries(value);
    }
    return total;
  }
  if (typeof data === 'string') return data.length > 0 ? 1 : 0;
  return 1;
}

export type BackupModuleFormat = 'json' | 'text';

export interface BackupModule {
  /** 原始 localStorage 键名 */
  key: string;
  label: string;
  format: BackupModuleFormat;
  /** format = 'json' 时为解析后的 JSON 数据；'text' 时为原始字符串 */
  data: unknown;
}

export interface BackupFile {
  app: typeof BACKUP_APP_NAME;
  schemaVersion: number;
  exportedAt: string;
  modules: BackupModule[];
}

export interface StorageModuleSummary {
  key: string;
  label: string;
  format: BackupModuleFormat;
  entries: number;
  bytes: number;
}

/** 列出当前所有 FengTools 持久化键（按字典序）。 */
export function listFengToolsKeys(storage: BackupStorage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && isFengToolsStorageKey(key)) keys.push(key);
  }
  return keys.sort();
}

function textByteLength(text: string): number {
  try {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
  } catch {
    /* 忽略 */
  }
  return text.length * 2;
}

/** 扫描当前本地数据概览（模块条目数、占用字节数）。 */
export function scanStorageModules(storage: BackupStorage): StorageModuleSummary[] {
  const summaries: StorageModuleSummary[] = [];
  for (const key of listFengToolsKeys(storage)) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    let format: BackupModuleFormat = 'json';
    let data: unknown = raw;
    try {
      data = JSON.parse(raw);
    } catch {
      format = 'text';
    }
    summaries.push({
      key,
      label: moduleLabel(key),
      format,
      entries: countEntries(data),
      bytes: textByteLength(raw),
    });
  }
  return summaries;
}

/** 生成标准备份对象；`exportedAt` 可注入以便测试。 */
export function createBackup(
  storage: BackupStorage,
  exportedAt: string = new Date().toISOString(),
): BackupFile {
  const modules: BackupModule[] = [];
  for (const key of listFengToolsKeys(storage)) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    let format: BackupModuleFormat = 'json';
    let data: unknown = raw;
    try {
      data = JSON.parse(raw);
    } catch {
      format = 'text';
    }
    modules.push({ key, label: moduleLabel(key), format, data });
  }
  return {
    app: BACKUP_APP_NAME,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    modules,
  };
}

export function serializeBackup(backup: BackupFile): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

export type ParseBackupResult =
  | { ok: true; backup: BackupFile }
  | { ok: false; error: string };

function fail(error: string): ParseBackupResult {
  return { ok: false, error };
}

/** 严格校验并解析备份 JSON；所有失败都返回清晰的中文错误信息。 */
export function parseBackup(text: string): ParseBackupResult {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return fail('备份文件内容为空，请选择有效的 FengTools 备份 JSON 文件。');
  }
  if (text.length > MAX_BACKUP_CHARS) {
    return fail('备份文件过大（超过 5M 字符），请确认选择的是 FengTools 备份文件。');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return fail('文件不是有效的 JSON，请确认选择的是 FengTools 备份文件且内容完整。');
  }
  if (!isPlainObject(parsed)) {
    return fail('备份文件顶层必须是 JSON 对象。');
  }
  if (parsed.app !== BACKUP_APP_NAME) {
    return fail('这不是 FengTools 的备份文件（app 字段不匹配）。');
  }
  const version = parsed.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return fail('备份文件缺少有效的 schemaVersion 字段。');
  }
  if (version > BACKUP_SCHEMA_VERSION) {
    return fail(
      `备份文件版本（v${version}）高于当前支持的 v${BACKUP_SCHEMA_VERSION}，请升级后再导入。`,
    );
  }
  if (typeof parsed.exportedAt !== 'string' || Number.isNaN(Date.parse(parsed.exportedAt))) {
    return fail('备份文件缺少有效的 exportedAt 时间字段。');
  }
  if (!Array.isArray(parsed.modules)) {
    return fail('备份文件缺少 modules 数组字段。');
  }

  const modules: BackupModule[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < parsed.modules.length; index += 1) {
    const raw = parsed.modules[index];
    if (!isPlainObject(raw)) {
      return fail(`第 ${index + 1} 个模块格式无效。`);
    }
    const key = raw.key;
    if (typeof key !== 'string' || !isFengToolsStorageKey(key)) {
      return fail(`第 ${index + 1} 个模块的存储键无效（仅允许恢复 FengTools 本地数据）。`);
    }
    if (seen.has(key)) {
      return fail(`备份文件包含重复模块：${key}。`);
    }
    seen.add(key);
    const format = raw.format === 'json' ? 'json' : raw.format === 'text' ? 'text' : null;
    if (!format) {
      return fail(`模块 ${key} 的 format 字段必须是 "json" 或 "text"。`);
    }
    if (!('data' in raw)) {
      return fail(`模块 ${key} 缺少 data 字段。`);
    }
    if (format === 'text' && typeof raw.data !== 'string') {
      return fail(`模块 ${key} 的文本数据格式无效。`);
    }
    const label =
      typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : moduleLabel(key);
    modules.push({ key, label, format, data: raw.data });
  }

  return {
    ok: true,
    backup: {
      app: BACKUP_APP_NAME,
      schemaVersion: version,
      exportedAt: parsed.exportedAt,
      modules,
    },
  };
}

/** 数组条目去重键：带 id 的对象按 id 去重，其余按 JSON 结构去重。 */
function arrayItemKey(item: unknown): string {
  if (isPlainObject(item) && typeof item.id === 'string') return `id:${item.id}`;
  try {
    return `json:${JSON.stringify(item)}`;
  } catch {
    return `json:${String(item)}`;
  }
}

/**
 * 合并恢复策略：数组取并集（按 id / 结构去重），普通对象递归合并（导入值覆盖同名原始值），
 * 其余原始值以导入值为准。
 */
export function mergeBackupData(current: unknown, incoming: unknown): unknown {
  if (Array.isArray(current) && Array.isArray(incoming)) {
    const merged = [...current];
    const seen = new Set(merged.map(arrayItemKey));
    for (const item of incoming) {
      const key = arrayItemKey(item);
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged;
  }
  if (isPlainObject(current) && isPlainObject(incoming)) {
    const result: Record<string, unknown> = { ...current };
    for (const [key, value] of Object.entries(incoming)) {
      result[key] = key in result ? mergeBackupData(result[key], value) : value;
    }
    return result;
  }
  return incoming;
}

export type RestoreMode = 'overwrite' | 'merge';

export interface RestoreWrite {
  key: string;
  label: string;
  format: BackupModuleFormat;
  action: 'create' | 'overwrite' | 'merge';
  serialized: string;
}

export interface RestorePlan {
  mode: RestoreMode;
  writes: RestoreWrite[];
}

/**
 * 计算恢复写入计划（不直接修改存储）：
 * - overwrite：以备份数据原样覆盖；
 * - merge：与现有本地数据合并（坏 JSON 的现有值会被备份值替换）。
 */
export function planRestore(
  backup: BackupFile,
  mode: RestoreMode,
  storage: BackupStorage,
): RestorePlan {
  const writes: RestoreWrite[] = [];
  for (const module of backup.modules) {
    const existingRaw = storage.getItem(module.key);
    let data: unknown = module.data;
    let action: RestoreWrite['action'] = existingRaw === null ? 'create' : 'overwrite';
    if (mode === 'merge' && existingRaw !== null) {
      try {
        const current = JSON.parse(existingRaw) as unknown;
        data = mergeBackupData(current, module.data);
        action = 'merge';
      } catch {
        data = module.data;
        action = 'overwrite';
      }
    }
    const serialized =
      module.format === 'text'
        ? typeof data === 'string'
          ? data
          : String(data)
        : JSON.stringify(data);
    writes.push({
      key: module.key,
      label: module.label,
      format: module.format,
      action,
      serialized: serialized ?? '',
    });
  }
  return { mode, writes };
}

/** 执行恢复写入；存储异常（如配额不足）会抛出带模块名的错误。 */
export function applyRestore(
  plan: RestorePlan,
  storage: BackupStorage,
): { written: number } {
  let written = 0;
  for (const write of plan.writes) {
    try {
      storage.setItem(write.key, write.serialized);
      written += 1;
    } catch {
      throw new Error(`写入本地存储失败：${write.label}（${write.key}），可能是浏览器存储空间不足或已被禁用。`);
    }
  }
  return { written };
}

/** 一步完成「预览 → 应用」之外的便捷入口（供测试与逻辑调用）。 */
export function restoreBackup(
  backup: BackupFile,
  mode: RestoreMode,
  storage: BackupStorage,
): { written: number; plan: RestorePlan } {
  const plan = planRestore(backup, mode, storage);
  const { written } = applyRestore(plan, storage);
  return { written, plan };
}

/** 清空单个模块（仅允许 FengTools 键）。 */
export function clearModule(storage: BackupStorage, key: string): boolean {
  if (!isFengToolsStorageKey(key)) {
    throw new Error('只能清空 FengTools 的本地持久化数据。');
  }
  if (storage.getItem(key) === null) return false;
  storage.removeItem(key);
  return true;
}

/** 生成备份文件名（本地时间）。 */
export function backupFileName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `fengtools-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours(),
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
}
