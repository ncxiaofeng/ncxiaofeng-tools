import { describe, expect, it } from 'vitest';
import {
  BACKUP_APP_NAME,
  BACKUP_SCHEMA_VERSION,
  clearModule,
  createBackup,
  isFengToolsStorageKey,
  listFengToolsKeys,
  parseBackup,
  scanStorageModules,
  serializeBackup,
  type BackupStorage,
} from '../../tools/data-backup/engine/backup';
import { AI_CONFIG_STORAGE_KEY } from './config';

class MemoryStorage implements BackupStorage {
  private data = new Map<string, string>();

  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) this.data.set(key, value);
  }

  get length(): number {
    return this.data.size;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const AI_SECRET = JSON.stringify({
  providerId: 'custom',
  baseUrl: 'https://example.invalid/v1',
  model: 'private-model',
  apiKey: 'my-super-secret-local-key',
});

function storageWithSecret(): MemoryStorage {
  return new MemoryStorage({
    [AI_CONFIG_STORAGE_KEY]: AI_SECRET,
    'fengtools:mini-ledger': JSON.stringify({ version: 1, transactions: [] }),
    'fengtools-app': JSON.stringify({ state: { favorites: ['ai-ocr'] }, version: 0 }),
    'other-app-key': '{"keep":"outside"}',
  });
}

describe('AI 配置备份安全红线', () => {
  it('AI 配置键被显式排除：isFengToolsStorageKey / listFengToolsKeys / scanStorageModules', () => {
    const storage = storageWithSecret();
    expect(AI_CONFIG_STORAGE_KEY).toBe('fengtools:ai-secret-config');
    expect(isFengToolsStorageKey(AI_CONFIG_STORAGE_KEY)).toBe(false);
    expect(isFengToolsStorageKey('fengtools:ai-writer')).toBe(true);

    const keys = listFengToolsKeys(storage);
    expect(keys).not.toContain(AI_CONFIG_STORAGE_KEY);
    expect(keys).toEqual(['fengtools-app', 'fengtools:mini-ledger']);

    const summaries = scanStorageModules(storage);
    expect(summaries.some((summary) => summary.key === AI_CONFIG_STORAGE_KEY)).toBe(false);
    expect(summaries.map((summary) => summary.key)).toEqual(['fengtools-app', 'fengtools:mini-ledger']);
  });

  it('createBackup / serializeBackup 导出结果绝不包含 AI 配置与个人 Key', () => {
    const storage = storageWithSecret();
    const backup = createBackup(storage, '2026-01-01T00:00:00.000Z');
    expect(backup.modules.map((module) => module.key)).toEqual([
      'fengtools-app',
      'fengtools:mini-ledger',
    ]);
    const text = serializeBackup(backup);
    expect(text).not.toContain('ai-secret-config');
    expect(text).not.toContain('my-super-secret-local-key');
    expect(text).not.toContain('private-model');
    // 原始存储中的密钥未被误删
    expect(storage.getItem(AI_CONFIG_STORAGE_KEY)).toBe(AI_SECRET);
  });

  it('即使手工构造包含 AI 键的备份 JSON，parseBackup 也会拒绝', () => {
    const raw = JSON.stringify({
      app: BACKUP_APP_NAME,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: '2026-01-01T00:00:00.000Z',
      modules: [
        {
          key: AI_CONFIG_STORAGE_KEY,
          label: 'AI 配置',
          format: 'json',
          data: JSON.parse(AI_SECRET) as unknown,
        },
      ],
    });
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(false);
  });

  it('clearModule 也不允许清空 AI 配置键（防止误删 Key）', () => {
    const storage = storageWithSecret();
    expect(() => clearModule(storage, AI_CONFIG_STORAGE_KEY)).toThrow(/只能清空/);
    expect(storage.getItem(AI_CONFIG_STORAGE_KEY)).toBe(AI_SECRET);
  });
});
