import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import {
  MAX_MATRIX_SIZE,
  addMatrices,
  determinant,
  inverseMatrix,
  multiplyMatrices,
  rankMatrix,
  resizeMatrix,
  scaleMatrix,
  subtractMatrices,
  traceMatrix,
  transposeMatrix,
  type Matrix,
} from './engine/matrix';

type OperationFamily = 'unary' | 'binary';
type Operation =
  | 'transpose'
  | 'determinant'
  | 'inverse'
  | 'rank'
  | 'trace'
  | 'add'
  | 'subtract'
  | 'multiply'
  | 'scale';

interface CalcResult {
  title: string;
  matrix?: Matrix;
  number?: number;
  error?: string;
}

const OPERATION_LABEL: Record<Operation, string> = {
  transpose: '转置 Aᵀ',
  determinant: '行列式 det(A)',
  inverse: '逆矩阵 A⁻¹',
  rank: '秩 rank(A)',
  trace: '迹 tr(A)',
  add: 'A + B',
  subtract: 'A − B',
  multiply: 'A × B',
  scale: '数乘 kA',
};

const SIZE_OPTIONS = Array.from({ length: MAX_MATRIX_SIZE }, (_, index) => index + 1);

function formatNumber(value: number): string {
  if (Object.is(value, -0)) return '0';
  if (!Number.isFinite(value)) return String(value);
  const magnitude = Math.abs(value);
  if (magnitude !== 0 && (magnitude < 1e-6 || magnitude >= 1e9)) {
    return value.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return Number(value.toFixed(8)).toString();
}

function MatrixEditor({
  label,
  matrix,
  onChange,
}: {
  label: string;
  matrix: Matrix;
  onChange: (matrix: Matrix) => void;
}) {
  const rows = matrix.length;
  const columns = matrix[0]?.length ?? 0;
  const updateCell = (row: number, column: number, raw: string) => {
    const next = matrix.map((line) => [...line]);
    next[row]![column] = raw === '' ? 0 : Number(raw);
    onChange(next);
  };
  return (
    <section className="surface-card min-w-0 rounded-[var(--radius-card)] p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">{label}</h2>
        <span className="font-mono text-[11px] tabular-nums text-ink-faint">
          {rows} × {columns}
        </span>
      </div>
      <div className="overflow-x-auto pb-1">
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(52px, 1fr))` }}
        >
          {matrix.map((row, rowIndex) =>
            row.map((value, columnIndex) => (
              <input
                key={`${rowIndex}-${columnIndex}`}
                type="number"
                step="any"
                aria-label={`${label} 第 ${rowIndex + 1} 行第 ${columnIndex + 1} 列`}
                value={Number.isFinite(value) ? value : 0}
                onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                className="h-9 w-full min-w-[52px] rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-right font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-line-strong"
              />
            )),
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[11px] text-ink-faint">
          行
          <select
            aria-label={`${label} 行数`}
            value={rows}
            onChange={(event) => onChange(resizeMatrix(matrix, Number(event.target.value), columns))}
            className="h-7 rounded-[6px] border border-line bg-elevated px-1.5 font-mono text-[11px] text-ink outline-none"
          >
            {SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-[11px] text-ink-faint">
          列
          <select
            aria-label={`${label} 列数`}
            value={columns}
            onChange={(event) => onChange(resizeMatrix(matrix, rows, Number(event.target.value)))}
            className="h-7 rounded-[6px] border border-line bg-elevated px-1.5 font-mono text-[11px] text-ink outline-none"
          >
            {SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <span className="text-[10px] text-ink-faint">1×1 – 6×6</span>
      </div>
    </section>
  );
}

function ResultMatrix({ matrix }: { matrix: Matrix }) {
  const columns = matrix[0]?.length ?? 0;
  return (
    <div className="overflow-x-auto">
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(58px, 1fr))` }}
      >
        {matrix.map((row, rowIndex) =>
          row.map((value, columnIndex) => (
            <span
              key={`${rowIndex}-${columnIndex}`}
              className="rounded-[var(--radius-control)] border border-line bg-elevated px-2 py-1.5 text-right font-mono text-[12px] tabular-nums text-ink"
            >
              {formatNumber(value)}
            </span>
          )),
        )}
      </div>
    </div>
  );
}

/** WP-6：线性代数矩阵计算器。 */
export default function MatrixCalc() {
  const [family, setFamily] = useState<OperationFamily>('binary');
  const [operation, setOperation] = useState<Operation>('multiply');
  const [matrixA, setMatrixA] = useState<Matrix>([
    [2, 1],
    [1, 3],
  ]);
  const [matrixB, setMatrixB] = useState<Matrix>([
    [1, 0],
    [0, 1],
  ]);
  const [scalar, setScalar] = useState(2);
  const [result, setResult] = useState<CalcResult | null>(null);

  const operations = useMemo<Operation[]>(
    () => (family === 'binary' ? ['add', 'subtract', 'multiply', 'scale'] : ['transpose', 'determinant', 'inverse', 'rank', 'trace']),
    [family],
  );

  const familyChange = (next: OperationFamily) => {
    setFamily(next);
    setOperation(next === 'binary' ? 'multiply' : 'transpose');
    setResult(null);
  };

  const run = () => {
    const title = OPERATION_LABEL[operation];
    try {
      switch (operation) {
        case 'transpose':
          setResult({ title, matrix: transposeMatrix(matrixA) });
          break;
        case 'determinant':
          setResult({ title, number: determinant(matrixA) });
          break;
        case 'inverse':
          setResult({ title, matrix: inverseMatrix(matrixA) });
          break;
        case 'rank':
          setResult({ title, number: rankMatrix(matrixA) });
          break;
        case 'trace':
          setResult({ title, number: traceMatrix(matrixA) });
          break;
        case 'add':
          setResult({ title, matrix: addMatrices(matrixA, matrixB) });
          break;
        case 'subtract':
          setResult({ title, matrix: subtractMatrices(matrixA, matrixB) });
          break;
        case 'multiply':
          setResult({ title, matrix: multiplyMatrices(matrixA, matrixB) });
          break;
        case 'scale':
          setResult({ title, matrix: scaleMatrix(matrixA, scalar) });
          break;
        default:
          break;
      }
    } catch (cause) {
      setResult({ title, error: cause instanceof Error ? cause.message : '计算失败' });
    }
  };

  const editA = (next: Matrix) => {
    setMatrixA(next);
    setResult(null);
  };
  const editB = (next: Matrix) => {
    setMatrixB(next);
    setResult(null);
  };

  return (
    <ToolLayout
      toolId="matrix-calc"
      title="线性代数矩阵计算器"
      description="1×1–6×6 矩阵加减、数乘、乘法、转置、行列式、高斯-若尔当逆矩阵、秩与迹"
      runtime="local"
      category="calc"
      icon="Sigma"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="运算类型">
          <FluidSegmented
            layoutId="matrix-calc-family"
            ariaLabel="运算类型"
            options={[
              { value: 'binary', label: '二元运算' },
              { value: 'unary', label: '一元分析' },
            ]}
            value={family}
            onChange={familyChange}
          />
          <div className="flex flex-col gap-1.5">
            {operations.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={operation === item}
                onClick={() => {
                  setOperation(item);
                  setResult(null);
                }}
                className={`rounded-[var(--radius-control)] border px-2.5 py-1.5 text-left font-mono text-[12px] transition-natural ${
                  operation === item
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
                }`}
              >
                {OPERATION_LABEL[item]}
              </button>
            ))}
          </div>
          {family === 'binary' && operation === 'scale' && (
            <label className="flex items-center justify-between gap-3 text-[12px] text-ink-soft">
              <span>数乘系数 k</span>
              <input
                type="number"
                step="any"
                value={scalar}
                aria-label="数乘系数"
                onChange={(event) => {
                  setScalar(event.target.value === '' ? 0 : Number(event.target.value));
                  setResult(null);
                }}
                className="h-8 w-28 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-right font-mono tabular-nums text-ink outline-none focus:border-line-strong"
              />
            </label>
          )}
        </PanelSection>

        <PanelSection title="执行计算" hint="结果保留到小数点后 8 位">
          <Button variant="primary" onClick={run}>
            计算 {OPERATION_LABEL[operation]}
          </Button>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            行列式、逆矩阵与迹要求方阵；加法 / 减法要求 A、B 同型；乘法要求 A 的列数等于 B 的行数。
            逆矩阵采用高斯-若尔当消元，奇异矩阵会明确提示。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <MatrixEditor label="矩阵 A" matrix={matrixA} onChange={editA} />
          <MatrixEditor label="矩阵 B" matrix={matrixB} onChange={editB} />
        </div>

        <section className="surface-card min-w-0 rounded-[var(--radius-card)] p-4">
          {!result ? (
            <div className="flex min-h-28 flex-col items-center justify-center text-center">
              <p className="text-[13px] text-ink-soft">选择运算并输入矩阵后点击「计算」</p>
              <p className="mt-1 text-[11px] text-ink-faint">
                支持 1×1 到 6×6，全部在本地完成计算
              </p>
            </div>
          ) : result.error ? (
            <div role="alert">
              <h2 className="text-[13px] font-semibold text-ink">{result.title}</h2>
              <p className="mt-2 rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-3 py-2.5 text-[12px] leading-relaxed text-accent">
                {result.error}
              </p>
            </div>
          ) : result.matrix ? (
            <div>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">{result.title}</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">计算结果</span>
              </div>
              <ResultMatrix matrix={result.matrix} />
            </div>
          ) : (
            <div>
              <h2 className="text-[13px] font-semibold text-ink">{result.title}</h2>
              <p className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-ink">
                {formatNumber(result.number ?? Number.NaN)}
              </p>
            </div>
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
