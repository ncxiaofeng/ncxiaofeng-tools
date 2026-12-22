import { describe, expect, it } from 'vitest';
import {
  COMMANDS,
  COMMAND_GROUPS,
  commandCategories,
  commandsByGroup,
  searchCommands,
} from './commands';

describe('linux-cheat 离线命令手册', () => {
  it('内置不少于 50 条高频命令，覆盖 Shell / Git / Docker 与全部约定分类', () => {
    expect(COMMANDS.length).toBeGreaterThanOrEqual(50);
    expect(COMMAND_GROUPS.map((group) => group.id)).toEqual(['shell', 'git', 'docker']);
    for (const group of ['shell', 'git', 'docker'] as const) {
      expect(commandsByGroup(group).length).toBeGreaterThan(0);
    }
    const categories = commandCategories();
    for (const required of ['文件与目录', '进程与系统', '网络与传输', '压缩归档', '权限与用户', 'Git 版本控制', 'Docker 容器']) {
      expect(categories).toContain(required);
    }
  });

  it('每条命令 id 唯一且说明、参数与可复制示例完整', () => {
    expect(new Set(COMMANDS.map((entry) => entry.id)).size).toBe(COMMANDS.length);
    for (const entry of COMMANDS) {
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.command.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.flags.length).toBeGreaterThan(0);
      expect(entry.examples.length).toBeGreaterThan(0);
      for (const example of entry.examples) expect(example.trim().length).toBeGreaterThan(0);
    }
  });

  it('支持中英文关键词与分组筛选', () => {
    expect(searchCommands('docker', 'docker').every((entry) => entry.group === 'docker')).toBe(true);
    expect(searchCommands('docker').some((entry) => entry.group === 'docker')).toBe(true);
    expect(searchCommands('docker').some((entry) => entry.group === 'shell')).toBe(true);
    expect(searchCommands('容器')).not.toHaveLength(0);
    expect(searchCommands('git 提交').map((entry) => entry.id)).toContain('git-commit');
    expect(searchCommands('权限', 'shell').map((entry) => entry.id)).toContain('chmod');
    expect(searchCommands('', 'all')).toHaveLength(COMMANDS.length);
    expect(searchCommands('', 'git')).toHaveLength(commandsByGroup('git').length);
    expect(searchCommands('完全不会命中的关键词')).toEqual([]);
  });
});
