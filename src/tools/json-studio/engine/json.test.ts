import { describe, expect, it } from 'vitest';
import {
  diffJson,
  formatJson,
  jsonToTypeScript,
  minifyJson,
  parseJson,
} from './json';

describe('json-studio 解析与格式化', () => {
  it('parseJson 正确解析合法 JSON', () => {
    expect(parseJson('{"a":1,"b":[true,null]}')).toEqual({
      ok: true,
      value: { a: 1, b: [true, null] },
    });
  });

  it('formatJson 支持 2 空格缩进', () => {
    expect(formatJson('{"a":1,"b":{"c":2}}')).toEqual({
      ok: true,
      value: '{\n  "a": 1,\n  "b": {\n    "c": 2\n  }\n}',
    });
  });

  it('formatJson 支持 4 空格缩进', () => {
    expect(formatJson('{"a":1,"b":{"c":2}}', 4)).toEqual({
      ok: true,
      value: '{\n    "a": 1,\n    "b": {\n        "c": 2\n    }\n}',
    });
  });

  it('minifyJson 压缩空白', () => {
    expect(minifyJson('{\n  "a": 1,\n  "b": [1, 2]\n}')).toEqual({
      ok: true,
      value: '{"a":1,"b":[1,2]}',
    });
  });

  it('格式化与压缩遇到非法 JSON 时返回错误', () => {
    const formatted = formatJson('{ bad }');
    const minified = minifyJson('{ bad }');
    expect(formatted.ok).toBe(false);
    expect(minified.ok).toBe(false);
  });

  it('错误定位精确到行与列（原生 position）', () => {
    const bad = '{\n  "a": 1,\n  "b": 2\n  "c": 3\n}';
    const result = formatJson(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.line).toBe(4);
      expect(result.error.column).toBe(3);
      expect(result.error.position).toBe(23);
      expect(result.error.message.length).toBeGreaterThan(0);
    }
  });

  it('错误定位在无原生 position 时走括号扫描兜底', () => {
    const result = parseJson('{"a": }');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.line).toBe(1);
      expect(result.error.column).toBeGreaterThan(0);
      expect(result.error.position).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('json-studio 结构化 Diff', () => {
  it('递归比较嵌套对象的增、删、改与相同项', () => {
    const left = { user: { name: 'A', age: 1 }, items: [{ id: 1 }], keep: 'x' };
    const right = {
      user: { name: 'B', age: 1 },
      items: [{ id: 1, extra: true }],
      added: 'y',
    };
    const rows = diffJson(left, right);
    const find = (path: string) => rows.find((row) => row.path === path);

    expect(find('user.name')?.kind).toBe('changed');
    expect(find('user.name')?.left).toBe('A');
    expect(find('user.name')?.right).toBe('B');
    expect(find('user.age')?.kind).toBe('same');
    expect(find('keep')?.kind).toBe('removed');
    expect(find('added')?.kind).toBe('added');
    expect(find('items[0].id')?.kind).toBe('same');
    expect(find('items[0].extra')?.kind).toBe('added');
  });

  it('数组按索引比较，类型变化视为 changed，并输出相同行', () => {
    const rows = diffJson([1, 2, 3], [1, 'two']);
    expect(rows.map((row) => row.path)).toEqual(['[0]', '[1]', '[2]']);
    expect(rows[0]!.kind).toBe('same');
    expect(rows[1]!.kind).toBe('changed');
    expect(rows[2]!.kind).toBe('removed');
  });

  it('根级原始值比较', () => {
    expect(diffJson('a', 'b')).toEqual([{ path: '(根)', kind: 'changed', left: 'a', right: 'b' }]);
    expect(diffJson('a', 'a')).toEqual([{ path: '(根)', kind: 'same', left: 'a', right: 'a' }]);
  });
});

describe('json-studio 转 TypeScript', () => {
  const SAMPLE = {
    user: { name: 'A', age: 30 },
    items: [
      { id: 1, title: 'x' },
      { id: 2, title: 'y', extra: true },
    ],
    tags: ['a', 'b'],
    mixed: [1, 'two'],
  };

  it('生成嵌套接口、数组、联合类型与可选属性', () => {
    const ts = jsonToTypeScript(SAMPLE);
    expect(ts).toContain('export interface Root {');
    expect(ts).toContain('user: User;');
    expect(ts).toContain('items: Item[];');
    expect(ts).toContain('tags: string[];');
    expect(ts).toContain('mixed: (number | string)[];');
    expect(ts).toContain('export interface User {');
    expect(ts).toContain('name: string;');
    expect(ts).toContain('age: number;');
    expect(ts).toContain('export interface Item {');
    expect(ts).toContain('id: number;');
    expect(ts).toContain('title: string;');
    expect(ts).toContain('extra?: boolean;');
  });

  it('PascalCase 命名与按形状去重', () => {
    const ts = jsonToTypeScript({
      first_name: { a: 1 },
      profile: { b: 'x' },
      another: { a: 2 },
    });
    expect(ts).toContain('first_name: FirstName;');
    expect(ts).toContain('another: FirstName;');
    expect(ts).toContain('export interface FirstName {');
    expect(ts.match(/export interface FirstName/g)).toHaveLength(1);
    expect(ts).not.toContain('export interface Another');
  });

  it('非法标识符键名加引号，空数组推断为 any[]', () => {
    const ts = jsonToTypeScript({ 'user-name': { 'first name': 'x' }, empty: [] });
    expect(ts).toContain('"user-name": UserName;');
    expect(ts).toContain('"first name": string;');
    expect(ts).toContain('empty: any[];');
  });

  it('根为数组时生成类型别名且接口名不冲突', () => {
    const ts = jsonToTypeScript([{ a: 1 }, { a: 2 }]);
    expect(ts).toContain('export type Root = RootItem[];');
    expect(ts).toContain('export interface RootItem {');
    expect(ts).toContain('a: number;');
  });

  it('null 与布尔值推断正确', () => {
    const ts = jsonToTypeScript({ nothing: null, flag: true });
    expect(ts).toContain('nothing: null;');
    expect(ts).toContain('flag: boolean;');
  });
});
