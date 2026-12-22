import { describe, expect, it } from 'vitest';
import {
  BACKUP_APP_NAME,
  BACKUP_SCHEMA_VERSION,
  applyRestore,
  backupFileName,
  clearModule,
  countEntries,
  createBackup,
  isFengToolsStorageKey,
  listFengToolsKeys,
  mergeBackupData,
  parseBackup,
  planRestore,
  restoreBackup,
  scanStorageModules,
  serializeBackup,
  type BackupFile,
  type BackupStorage,
} from './backup';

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

  dump(): Record<string, string> {
    return Object.fromEntries(this.data);
  }
}

const APP_STATE = JSON.stringify({
  state: {
    theme: 'dark',
    favorites: ['exif-frame', 'habit-tracker'],
    recentTools: ['mini-ledger', 'habit-tracker'],
    commandOpen: false,
  },
  version: 0,
});

const LEDGER_STATE = JSON.stringify({
  version: 1,
  transactions: [
    { id: 't1', type: 'expense', category: '餐饮', amount: 32.5, date: '2025-01-06', note: '午餐' },
  ],
  budgets: { '2025-01': 2000 },
});

function sampleStorage(): MemoryStorage {
  return new MemoryStorage({
    'fengtools-app': APP_STATE,
    'fengtools-app-extra': '',
    'fengtools:mini-ledger': LEDGER_STATE,
    'fengtools-game-2048-best': '4096',
    'other-app-key': '{"secret":"keep"}',
    'unrelated': 'x',
  });
}

describe('data-backup 扫描与序列化', () => {
  it('识别 FengTools 持久化键族（Zustand、冒号与连字符前缀）', () => {
    expect(isFengToolsStorageKey('fengtools-app')).toBe(true);
    expect(isFengToolsStorageKey('fengtools:habit-tracker')).toBe(true);
    expect(isFengToolsStorageKey('fengtools-game-2048-best')).toBe(true);
    expect(isFengToolsStorageKey('other')).toBe(false);
    expect(isFengToolsStorageKey('my-fengtools:key')).toBe(false);
    expect(listFengToolsKeys(sampleStorage())).toEqual([
      'fengtools-app',
      'fengtools-app-extra',
      'fengtools-game-2048-best',
      'fengtools:mini-ledger',
    ]);
  });

  it('生成带 schemaVersion / exportedAt / modules 的标准备份并保留原始数据', () => {
    const storage = sampleStorage();
    const backup = createBackup(storage, '2025-01-08T00:00:00.000Z');
    expect(backup.app).toBe(BACKUP_APP_NAME);
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(backup.exportedAt).toBe('2025-01-08T00:00:00.000Z');
    expect(backup.modules.map((module) => module.key)).toEqual([
      'fengtools-app',
      'fengtools-app-extra',
      'fengtools-game-2048-best',
      'fengtools:mini-ledger',
    ]);
    expect(backup.modules.find((module) => module.key === 'fengtools-app')?.format).toBe('json');
    expect(backup.modules.find((module) => module.key === 'fengtools-app-extra')?.format).toBe('text');
    expect(backup.modules.find((module) => module.key === 'fengtools-game-2048-best')?.data).toBe(4096);
    // 非 FengTools 键不会被扫描进备份
    expect(backup.modules.some((module) => module.key.includes('other'))).toBe(false);
    // 数据保持原样
    const ledger = backup.modules.find((module) => module.key === 'fengtools:mini-ledger')!;
    expect(ledger.label).toBe('极简轻记账');
    expect(countEntries(ledger.data)).toBeGreaterThan(0);
  });

  it('序列化 → 解析可无损往返，坏 JSON 文本模块原样保留', () => {
    const storage = new MemoryStorage({
      'fengtools:raw': 'not-json-content',
      'fengtools:mini-ledger': LEDGER_STATE,
    });
    const backup = createBackup(storage, '2025-01-08T00:00:00.000Z');
    const parsed = parseBackup(serializeBackup(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup).toEqual(backup);
    const raw = parsed.backup.modules.find((module) => module.key === 'fengtools:raw')!;
    expect(raw.format).toBe('text');
    expect(raw.data).toBe('not-json-content');
  });

  it('scanStorageModules 统计模块条目数与占用字节', () => {
    const summaries = scanStorageModules(sampleStorage());
    const ledger = summaries.find((item) => item.key === 'fengtools:mini-ledger')!;
    // transactions 1 条 + budgets 1 条 = 2
    expect(ledger.entries).toBe(2);
    expect(ledger.bytes).toBeGreaterThan(LEDGER_STATE.length);
    expect(ledger.label).toBe('极简轻记账');
    expect(countEntries([1, 2, 3])).toBe(3);
    expect(countEntries({ version: 1, list: [1, 2] })).toBe(2);
    expect(countEntries('text')).toBe(1);
    expect(countEntries('')).toBe(0);
  });

  it('备份文件名格式固定', () => {
    const name = backupFileName(new Date(2025, 0, 8, 9, 5, 7));
    expect(name).toBe('fengtools-backup-20250108-090507.json');
  });
});

describe('data-backup 坏格式拦截', () => {
  it('拒绝空内容、无效 JSON 与非对象', () => {
    expect(parseBackup('').ok).toBe(false);
    expect(parseBackup('   ').ok).toBe(false);
    expect(parseBackup('{ this is not json').ok).toBe(false);
    expect(parseBackup('[]').ok).toBe(false);
    expect(parseBackup('"text"').ok).toBe(false);
    expect(parseBackup('null').ok).toBe(false);
  });

  it('拒绝错误 app、缺失 / 不支持版本与坏 exportedAt', () => {
    expect(parseBackup(JSON.stringify({ ...JSON.parse(serializeBackup(createBackup(new MemoryStorage()))), app: 'Other' })).ok).toBe(false);
    const base = {
      app: 'FengTools',
      schemaVersion: 1,
      exportedAt: '2025-01-08T00:00:00.000Z',
      modules: [],
    };
    expect(parseBackup(JSON.stringify({ ...base, app: 'foo' })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, schemaVersion: 0 })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, schemaVersion: 2 })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, schemaVersion: '1' })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, exportedAt: 'not-a-date' })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, exportedAt: 123 })).ok).toBe(false);
  });

  it('拒绝缺失 modules、非法模块条目与重复 / 危险键', () => {
    const base = {
      app: 'FengTools',
      schemaVersion: 1,
      exportedAt: '2025-01-08T00:00:00.000Z',
      modules: [],
    };
    expect(parseBackup(JSON.stringify({ ...base, modules: undefined })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, modules: {} })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, modules: ['x'] })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, modules: [{ key: 'evil-key', label: 'x', format: 'json', data: {} }] })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, modules: [{ key: '__proto__', label: 'x', format: 'json', data: {} }] })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, modules: [{ key: 'fengtools:x', label: 'x', format: 'yaml', data: {} }] })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, modules: [{ key: 'fengtools:x', label: 'x', format: 'json' }] })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, modules: [{ key: 'fengtools:x', label: 'x', format: 'text', data: 5 }] })).ok).toBe(false);
    expect(
      parseBackup(
        JSON.stringify({
          ...base,
          modules: [
            { key: 'fengtools:x', label: 'x', format: 'json', data: 1 },
            { key: 'fengtools:x', label: 'x', format: 'json', data: 2 },
          ],
        }),
      ).ok,
    ).toBe(false);
  });

  it('合法备份解析成功（允许空模块列表）且错误信息非空', () => {
    const base = {
      app: 'FengTools',
      schemaVersion: 1,
      exportedAt: '2025-01-08T00:00:00.000Z',
      modules: [{ key: 'fengtools:mini-ledger', label: '极简轻记账', format: 'json', data: { version: 1, transactions: [], budgets: {} } }],
    };
    const result = parseBackup(JSON.stringify(base));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.backup.modules).toHaveLength(1);
      expect(result.backup.modules[0]!.key).toBe('fengtools:mini-ledger');
    }
    const empty = parseBackup(JSON.stringify({ ...base, modules: [] }));
    expect(empty.ok).toBe(true);
    const bad = parseBackup('nope');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.length).toBeGreaterThan(0);
  });
});

describe('data-backup 恢复策略', () => {
  const backup: BackupFile = {
    app: 'FengTools',
    schemaVersion: 1,
    exportedAt: '2025-01-08T00:00:00.000Z',
    modules: [
      {
        key: 'fengtools-app',
        label: '主题、收藏与最近使用',
        format: 'json',
        data: {
          state: {
            theme: 'dark',
            favorites: ['mini-ledger', 'habit-tracker'],
            recentTools: ['b', 'a'],
            commandOpen: true,
          },
          version: 0,
        },
      },
      {
        key: 'fengtools:habit-tracker',
        label: '习惯打卡',
        format: 'json',
        data: {
          version: 1,
          habits: [
            { id: 'h1', name: '早睡' },
            { id: 'h2', name: '阅读' },
          ],
          checkins: { h1: ['2025-01-02'], h2: ['2025-01-03'] },
        },
      },
      {
        key: 'fengtools:raw',
        label: '其他本地数据',
        format: 'text',
        data: 'raw-value',
      },
    ],
  };

  it('覆盖恢复：原样替换同模块，未涉及的键保持不变', () => {
    const storage = new MemoryStorage({
      'fengtools-app': JSON.stringify({
        state: { theme: 'light', favorites: ['old'], recentTools: [], commandOpen: false },
        version: 0,
      }),
      'fengtools:mini-ledger': LEDGER_STATE,
      'keep-me': 'yes',
    });
    const result = restoreBackup(backup, 'overwrite', storage);
    expect(result.written).toBe(3);
    expect(JSON.parse(storage.getItem('fengtools-app')!)).toEqual(backup.modules[0]!.data);
    expect(storage.getItem('fengtools:raw')).toBe('raw-value');
    expect(storage.getItem('keep-me')).toBe('yes');
    // 备份中不存在的旧模块保留
    expect(storage.getItem('fengtools:mini-ledger')).toBe(LEDGER_STATE);
    const plan = result.plan;
    expect(plan.writes.find((write) => write.key === 'fengtools-app')?.action).toBe('overwrite');
    expect(plan.writes.find((write) => write.key === 'fengtools:raw')?.action).toBe('create');
  });

  it('合并恢复：数组按 id / 结构去重，对象递归合并且导入值覆盖原始值', () => {
    const storage = new MemoryStorage({
      'fengtools-app': JSON.stringify({
        state: {
          theme: 'light',
          favorites: ['exif-frame', 'habit-tracker'],
          recentTools: ['a'],
          commandOpen: false,
        },
        version: 0,
      }),
      'fengtools:habit-tracker': JSON.stringify({
        version: 1,
        habits: [{ id: 'h1', name: '旧名字' }],
        checkins: { h1: ['2025-01-01'] },
      }),
      'fengtools:raw': 'old-raw',
    });
    const result = restoreBackup(backup, 'merge', storage);
    expect(result.written).toBe(3);
    const app = JSON.parse(storage.getItem('fengtools-app')!) as {
      state: { theme: string; favorites: string[]; recentTools: string[]; commandOpen: boolean };
    };
    expect(app.state.theme).toBe('dark');
    expect(app.state.favorites).toEqual(['exif-frame', 'habit-tracker', 'mini-ledger']);
    expect(app.state.recentTools).toEqual(['a', 'b']);
    expect(app.state.commandOpen).toBe(true);

    const habit = JSON.parse(storage.getItem('fengtools:habit-tracker')!) as {
      habits: { id: string; name: string }[];
      checkins: Record<string, string[]>;
    };
    expect(habit.habits.map((item) => item.id)).toEqual(['h1', 'h2']);
    // 同 id 条目保留现有值，不重复
    expect(habit.habits[0]!.name).toBe('旧名字');
    expect(habit.checkins.h1).toEqual(['2025-01-01', '2025-01-02']);
    expect(habit.checkins.h2).toEqual(['2025-01-03']);

    // 文本模块直接以导入值替换
    expect(storage.getItem('fengtools:raw')).toBe('raw-value');
  });

  it('合并恢复：现有值不是合法 JSON 时安全回退为导入值', () => {
    const storage = new MemoryStorage({ 'fengtools:raw': '{broken' });
    const result = restoreBackup(backup, 'merge', storage);
    expect(storage.getItem('fengtools:raw')).toBe('raw-value');
    expect(result.plan.writes.find((write) => write.key === 'fengtools:raw')?.action).toBe('overwrite');
  });

  it('planRestore 生成写入计划但不修改存储，applyRestore 才真正写入', () => {
    const storage = new MemoryStorage();
    const plan = planRestore(backup, 'overwrite', storage);
    expect(storage.length).toBe(0);
    expect(plan.writes).toHaveLength(3);
    const { written } = applyRestore(plan, storage);
    expect(written).toBe(3);
    expect(storage.length).toBe(3);
    expect(storage.getItem('fengtools:raw')).toBe('raw-value');
  });

  it('mergeBackupData 对原始值与数组去重规则正确', () => {
    expect(mergeBackupData(1, 2)).toBe(2);
    expect(mergeBackupData(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(mergeBackupData([{ id: '1', v: 1 }], [{ id: '1', v: 9 }, { id: '2', v: 2 }])).toEqual([
      { id: '1', v: 1 },
      { id: '2', v: 2 },
    ]);
    expect(mergeBackupData({ a: 1, b: { c: 2 } }, { b: { d: 3 }, e: 4 })).toEqual({
      a: 1,
      b: { c: 2, d: 3 },
      e: 4,
    });
  });

  it('按模块清空：仅允许 FengTools 键，缺失键返回 false', () => {
    const storage = sampleStorage();
    expect(() => clearModule(storage, 'other-app-key')).toThrow();
    expect(clearModule(storage, 'fengtools:mini-ledger')).toBe(true);
    expect(storage.getItem('fengtools:mini-ledger')).toBeNull();
    expect(clearModule(storage, 'fengtools:mini-ledger')).toBe(false);
    expect(storage.getItem('other-app-key')).not.toBeNull();
  });
});
