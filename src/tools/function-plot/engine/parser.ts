/**
 * 安全递归下降数学表达式解析器。
 *
 * 设计红线：不进行任何动态代码执行；词法分析与语法分析全部手写，
 * 未知标识符与非法语法一律抛出 ExpressionError。
 *
 * 支持：
 *  - 运算符 + - * / ^（^ 右结合）
 *  - 一元正负号、括号嵌套与隐式乘法（2x、2sin(x)、(x+1)(x-1)）
 *  - 函数 sin cos tan asin acos atan sqrt abs ln log exp floor ceil
 *  - 常量 pi e，变量 x
 */

export type CompiledExpression = (x: number) => number;

export class ExpressionError extends Error {
  readonly position: number;

  constructor(message: string, position: number) {
    super(`${message}（位置 ${position + 1}）`);
    this.name = 'ExpressionError';
    this.position = position;
  }
}

type Node = (x: number) => number;

interface Token {
  type: 'number' | 'identifier' | 'operator' | 'lparen' | 'rparen' | 'end';
  value: string;
  position: number;
}

const FUNCTIONS: Readonly<Record<string, (value: number) => number>> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
};

const CONSTANTS: Readonly<Record<string, number>> = {
  pi: Math.PI,
  e: Math.E,
};

export const FUNCTION_NAMES: readonly string[] = Object.keys(FUNCTIONS);
export const CONSTANT_NAMES: readonly string[] = Object.keys(CONSTANTS);

const isDigit = (char: string): boolean => char >= '0' && char <= '9';
const isAlpha = (char: string): boolean => /[A-Za-z_]/.test(char);

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index]!;
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (isDigit(char) || (char === '.' && isDigit(source[index + 1] ?? ''))) {
      const start = index;
      let seenDot = false;
      while (index < source.length) {
        const current = source[index]!;
        if (isDigit(current)) {
          index += 1;
          continue;
        }
        if (current === '.' && !seenDot) {
          seenDot = true;
          index += 1;
          continue;
        }
        break;
      }
      // 科学计数法：仅当 e/E 后确实跟数字（可带正负号）时才纳入数字。
      if (source[index] === 'e' || source[index] === 'E') {
        let lookahead = index + 1;
        if (source[lookahead] === '+' || source[lookahead] === '-') lookahead += 1;
        if (isDigit(source[lookahead] ?? '')) {
          index = lookahead + 1;
          while (index < source.length && isDigit(source[index]!)) index += 1;
        }
      }
      const raw = source.slice(start, index);
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new ExpressionError(`无效数字「${raw}」`, start);
      tokens.push({ type: 'number', value: raw, position: start });
      continue;
    }
    if (isAlpha(char)) {
      const start = index;
      while (index < source.length && /[A-Za-z0-9_]/.test(source[index]!)) index += 1;
      tokens.push({ type: 'identifier', value: source.slice(start, index).toLowerCase(), position: start });
      continue;
    }
    if (char === '+' || char === '-' || char === '*' || char === '/' || char === '^') {
      tokens.push({ type: 'operator', value: char, position: index });
      index += 1;
      continue;
    }
    if (char === '(') {
      tokens.push({ type: 'lparen', value: char, position: index });
      index += 1;
      continue;
    }
    if (char === ')') {
      tokens.push({ type: 'rparen', value: char, position: index });
      index += 1;
      continue;
    }
    throw new ExpressionError(`不支持的字符「${char}」`, index);
  }
  tokens.push({ type: 'end', value: '', position: source.length });
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private index = 0;

  constructor(source: string) {
    this.tokens = tokenize(source);
  }

  parse(): CompiledExpression {
    if (this.peek().type === 'end') {
      throw new ExpressionError('表达式不能为空', 0);
    }
    const node = this.parseExpression();
    const trailing = this.peek();
    if (trailing.type !== 'end') {
      throw new ExpressionError(
        trailing.type === 'rparen' ? '多余的右括号' : `无法理解的符号「${trailing.value}」`,
        trailing.position,
      );
    }
    return node;
  }

  private peek(): Token {
    return this.tokens[this.index] ?? this.tokens[this.tokens.length - 1]!;
  }

  private advance(): Token {
    const token = this.peek();
    this.index += 1;
    return token;
  }

  private matchOperator(operators: readonly string[]): string | null {
    const token = this.peek();
    if (token.type === 'operator' && operators.includes(token.value)) {
      this.index += 1;
      return token.value;
    }
    return null;
  }

  private parseExpression(): Node {
    let left = this.parseTerm();
    for (;;) {
      const operator = this.matchOperator(['+', '-']);
      if (!operator) break;
      const right = this.parseTerm();
      const leftNode = left;
      left = operator === '+' ? (x) => leftNode(x) + right(x) : (x) => leftNode(x) - right(x);
    }
    return left;
  }

  private startsImplicitFactor(): boolean {
    const token = this.peek();
    return token.type === 'number' || token.type === 'identifier' || token.type === 'lparen';
  }

  private parseTerm(): Node {
    let left = this.parseUnary();
    for (;;) {
      const explicit = this.matchOperator(['*', '/']);
      if (explicit) {
        const right = this.parseUnary();
        const leftNode = left;
        left = explicit === '*' ? (x) => leftNode(x) * right(x) : (x) => leftNode(x) / right(x);
        continue;
      }
      if (this.startsImplicitFactor()) {
        // 隐式乘法：2x、2sin(x)、(x+1)(x-1)、2pi。
        const right = this.parseUnary();
        const leftNode = left;
        left = (x) => leftNode(x) * right(x);
        continue;
      }
      break;
    }
    return left;
  }

  private parseUnary(): Node {
    const token = this.peek();
    if (token.type === 'operator' && (token.value === '+' || token.value === '-')) {
      this.advance();
      const operand = this.parseUnary();
      return token.value === '-' ? (x) => -operand(x) : operand;
    }
    return this.parsePower();
  }

  private parsePower(): Node {
    const base = this.parsePrimary();
    const operator = this.matchOperator(['^']);
    if (!operator) return base;
    // 右结合且允许 2^-3：指数部分继续走一元解析。
    const exponent = this.parseUnary();
    return (x) => base(x) ** exponent(x);
  }

  private parsePrimary(): Node {
    const token = this.advance();
    if (token.type === 'number') {
      const value = Number(token.value);
      return () => value;
    }
    if (token.type === 'lparen') {
      const inner = this.parseExpression();
      const closing = this.peek();
      if (closing.type !== 'rparen') {
        throw new ExpressionError('缺少右括号', closing.position);
      }
      this.index += 1;
      return inner;
    }
    if (token.type === 'identifier') {
      const name = token.value;
      if (name === 'x') return (x) => x;
      if (name in CONSTANTS) {
        const value = CONSTANTS[name]!;
        return () => value;
      }
      const fn = FUNCTIONS[name];
      if (fn) {
        const opening = this.peek();
        if (opening.type !== 'lparen') {
          throw new ExpressionError(`函数 ${name} 需要括号，例如 ${name}(x)`, opening.position);
        }
        this.index += 1;
        if (this.peek().type === 'rparen') {
          throw new ExpressionError(`函数 ${name} 缺少参数`, this.peek().position);
        }
        const argument = this.parseExpression();
        const closing = this.peek();
        if (closing.type !== 'rparen') {
          throw new ExpressionError(`函数 ${name} 缺少右括号`, closing.position);
        }
        this.index += 1;
        return (x) => fn(argument(x));
      }
      throw new ExpressionError(`未知变量或函数「${name}」`, token.position);
    }
    if (token.type === 'rparen') {
      throw new ExpressionError('多余的右括号', token.position);
    }
    if (token.type === 'end') {
      throw new ExpressionError('表达式不完整', token.position);
    }
    throw new ExpressionError(`意外的符号「${token.value}」`, token.position);
  }
}

/** 解析表达式并返回 (x) => number；语法错误抛出 ExpressionError。 */
export function parseExpression(source: string): CompiledExpression {
  if (typeof source !== 'string') throw new ExpressionError('表达式必须是字符串', 0);
  return new Parser(source).parse();
}

/** 编译并与 parseExpression 等价（语义化别名）。 */
export const compileExpression = parseExpression;

/** 解析并立即求值，主要用于测试与少量一次性计算。 */
export function evaluateExpression(source: string, x: number): number {
  return parseExpression(source)(x);
}
