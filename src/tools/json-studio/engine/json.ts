/** JSON 工作台纯逻辑引擎：无 React / DOM 依赖，可在 Node 中直接单测。 */

/** UTF-8 字节长度（不依赖 TextEncoder / Blob，便于在任意环境运行）。 */
export function utf8ByteLength(input: string): number {
  let bytes = 0;
  for (const char of input) {
    const codePoint = char.codePointAt(0) ?? 0;
    bytes += codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export interface JsonErrorInfo {
  message: string;
  line: number;
  column: number;
  position: number;
}

export type ParseResult = { ok: true; value: unknown } | { ok: false; error: JsonErrorInfo };
export type TextResult = { ok: true; value: string } | { ok: false; error: JsonErrorInfo };

/** 把 0 基的 position 转换成 1 基的 line / column。 */
function toLineColumn(input: string, position: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  const limit = Math.max(0, Math.min(position, input.length));
  for (let i = 0; i < limit; i += 1) {
    if (input[i] === '\n') {
      line += 1;
      column = 1;
    } else if (input[i] === '\r') {
      // \r\n 只在 \n 处换行，避免重复计数
    } else {
      column += 1;
    }
  }
  return { line, column };
}

/**
 * 原生错误信息没有 position 时的兜底：扫描括号栈与字符串状态，
 * 返回第一个明显失配的位置（0 基）。
 */
function scanForErrorPosition(input: string): number {
  const stack: Array<{ char: string; pos: number }> = [];
  let inString = false;
  let stringStart = -1;
  let escaped = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      stringStart = i;
    } else if (ch === '{' || ch === '[') {
      stack.push({ char: ch, pos: i });
    } else if (ch === '}' || ch === ']') {
      const expected = ch === '}' ? '{' : '[';
      const top = stack[stack.length - 1];
      if (!top || top.char !== expected) {
        return i;
      }
      stack.pop();
    }
  }

  if (inString && stringStart >= 0) return stringStart;
  if (stack.length > 0) return stack[stack.length - 1]!.pos;
  return Math.max(0, input.length - 1);
}

export function parseJson(input: string): ParseResult {
  try {
    const value: unknown = JSON.parse(input);
    return { ok: true, value };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const match = /position (\d+)/.exec(message);
    const position = match ? Number(match[1]!) : scanForErrorPosition(input);
    const { line, column } = toLineColumn(input, position);
    return { ok: false, error: { message, line, column, position } };
  }
}

export function formatJson(input: string, indent: 2 | 4 = 2): TextResult {
  const parsed = parseJson(input);
  if (!parsed.ok) return parsed;
  return { ok: true, value: JSON.stringify(parsed.value, null, indent) };
}

export function minifyJson(input: string): TextResult {
  const parsed = parseJson(input);
  if (!parsed.ok) return parsed;
  return { ok: true, value: JSON.stringify(parsed.value) };
}

export type DiffKind = 'added' | 'removed' | 'changed' | 'same';

export interface JsonDiffRow {
  path: string;
  kind: DiffKind;
  left: unknown;
  right: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (left === null || right === null) return false;
  if (typeof left !== typeof right) return false;
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return false;
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  if (isRecord(left) && isRecord(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every(
      (key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]),
    );
  }
  return false;
}

const ROOT_PATH = '(根)';

function walk(left: unknown, right: unknown, path: string, rows: JsonDiffRow[]): void {
  if (isRecord(left) && isRecord(right)) {
    const keys = Array.from(new Set([...Object.keys(left), ...Object.keys(right)])).sort();
    if (keys.length === 0) {
      rows.push({ path: path || ROOT_PATH, kind: 'same', left, right });
      return;
    }
    for (const key of keys) {
      const childPath = path ? `${path}.${key}` : key;
      const inLeft = Object.prototype.hasOwnProperty.call(left, key);
      const inRight = Object.prototype.hasOwnProperty.call(right, key);
      if (inLeft && !inRight) {
        rows.push({ path: childPath, kind: 'removed', left: left[key], right: undefined });
      } else if (!inLeft && inRight) {
        rows.push({ path: childPath, kind: 'added', left: undefined, right: right[key] });
      } else {
        walk(left[key], right[key], childPath, rows);
      }
    }
    return;
  }

  if (Array.isArray(left) && Array.isArray(right)) {
    const length = Math.max(left.length, right.length);
    if (length === 0) {
      rows.push({ path: path || ROOT_PATH, kind: 'same', left, right });
      return;
    }
    for (let index = 0; index < length; index += 1) {
      const childPath = `${path}[${index}]`;
      if (index >= left.length) {
        rows.push({ path: childPath, kind: 'added', left: undefined, right: right[index] });
      } else if (index >= right.length) {
        rows.push({ path: childPath, kind: 'removed', left: left[index], right: undefined });
      } else {
        walk(left[index], right[index], childPath, rows);
      }
    }
    return;
  }

  rows.push({
    path: path || ROOT_PATH,
    kind: deepEqual(left, right) ? 'same' : 'changed',
    left,
    right,
  });
}

export function diffJson(left: unknown, right: unknown): JsonDiffRow[] {
  const rows: JsonDiffRow[] = [];
  walk(left, right, '', rows);
  return rows;
}

function toPascalCase(raw: string): string {
  const parts = raw.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const pascal = parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
  return pascal || 'Root';
}

function isIdentifier(key: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

function keyLiteral(key: string): string {
  return isIdentifier(key) ? key : JSON.stringify(key);
}

/** 结构签名：用于按形状去重同名接口，不依赖具体值。 */
function shapeSignature(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    if (value.length === 0) return 'any[]';
    return `array(${value.map(shapeSignature).sort().join('|')})`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${key}:${shapeSignature(record[key])}`).join(';')}}`;
  }
  return typeof value;
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}

/** 数组元素的接口名尽量还原为单数（items → Item、categories → Category）。 */
function singularize(name: string): string {
  if (/ies$/.test(name)) return `${name.slice(0, -3)}y`;
  if (/(ss|us|is)$/.test(name)) return name;
  if (name.endsWith('s')) return name.slice(0, -1);
  return name;
}

export function jsonToTypeScript(value: unknown, rootName = 'Root'): string {
  const interfaces = new Map<string, string>();
  const shapeToName = new Map<string, string>();

  function safeName(raw: string): string {
    const pascal = toPascalCase(raw);
    return /^[A-Za-z_$]/.test(pascal) ? pascal : `T${pascal}`;
  }

  function uniqueName(base: string): string {
    let name = base;
    let index = 2;
    while (interfaces.has(name)) {
      name = `${base}${index}`;
      index += 1;
    }
    return name;
  }

  interface MergedProp {
    key: string;
    values: unknown[];
    optional: boolean;
  }

  function describe(samples: unknown[], suggested: string): string {
    const types = unique(samples.map((sample) => describeOne(sample, suggested)));
    return types.length === 1 ? types[0]! : `(${types.join(' | ')})`;
  }

  function describeOne(sample: unknown, suggested: string): string {
    if (sample === null) return 'null';
    switch (typeof sample) {
      case 'string':
        return 'string';
      case 'number':
        return 'number';
      case 'boolean':
        return 'boolean';
      default:
        break;
    }
    if (Array.isArray(sample)) {
      if (sample.length === 0) return 'any[]';
      if (sample.every(isRecord)) {
        return `${registerMerged(
          sample as Array<Record<string, unknown>>,
          singularize(suggested),
        )}[]`;
      }
      const elementTypes = unique(sample.map((item, index) => describeOne(item, `${suggested}Item${index}`)));
      return elementTypes.length === 1 ? `${elementTypes[0]}[]` : `(${elementTypes.join(' | ')})[]`;
    }
    if (isRecord(sample)) {
      return registerObject(sample, suggested);
    }
    return 'any';
  }

  function bodyFromProps(props: MergedProp[]): string {
    return props
      .map((prop) => {
        const type = describe(prop.values, safeName(prop.key));
        return `  ${keyLiteral(prop.key)}${prop.optional ? '?' : ''}: ${type};`;
      })
      .join('\n');
  }

  function registerObject(record: Record<string, unknown>, suggested: string): string {
    const signature = shapeSignature(record);
    const existing = shapeToName.get(signature);
    if (existing) return existing;
    const name = uniqueName(safeName(suggested));
    interfaces.set(name, '');
    shapeToName.set(signature, name);
    const props: MergedProp[] = Object.keys(record).map((key) => ({
      key,
      values: [record[key]],
      optional: false,
    }));
    interfaces.set(name, bodyFromProps(props));
    return name;
  }

  function registerMerged(records: Array<Record<string, unknown>>, suggested: string): string {
    const keySet = new Set<string>();
    for (const record of records) {
      Object.keys(record).forEach((key) => keySet.add(key));
    }
    const props: MergedProp[] = Array.from(keySet).map((key) => {
      const values = records
        .filter((record) => Object.prototype.hasOwnProperty.call(record, key))
        .map((record) => record[key]);
      return { key, values, optional: values.length < records.length };
    });
    const signature = `merged(${props
      .map((prop) => `${prop.key}:${prop.values.map(shapeSignature).sort().join('|')}:${prop.optional ? '?' : ''}`)
      .join(';')})`;
    const existing = shapeToName.get(signature);
    if (existing) return existing;
    const name = uniqueName(safeName(suggested));
    interfaces.set(name, '');
    shapeToName.set(signature, name);
    interfaces.set(name, bodyFromProps(props));
    return name;
  }

  const rootType = describe([value], isRecord(value) ? safeName(rootName) : `${safeName(rootName)}Item`);
  const output: string[] = [];

  if (isRecord(value)) {
    output.push(`export interface ${rootType} {\n${interfaces.get(rootType) ?? ''}\n}`);
  } else {
    output.push(`export type ${safeName(rootName)} = ${rootType};`);
  }

  for (const [name, body] of interfaces) {
    if (name === rootType && isRecord(value)) continue;
    output.push(`export interface ${name} {\n${body}\n}`);
  }

  return `${output.join('\n\n')}\n`;
}
