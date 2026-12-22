import { Coins, Dices, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import {
  DICE_SIDES,
  computeWheelTarget,
  drawUniqueNumbers,
  flipCoin,
  rollDie,
  secureRandomInt,
  type CoinSide,
} from './engine/random';

type Mode = 'wheel' | 'coin' | 'dice' | 'numbers';

const WHEEL_COLORS = [
  '#c93b2f',
  '#2f6fed',
  '#1b8f77',
  '#c08a25',
  '#7d57c7',
  '#d05288',
  '#3474a8',
  '#55853b',
  '#a85b2c',
  '#676aa6',
  '#9d4141',
  '#2f8888',
] as const;

const WHEEL_SPIN_MS = 4200;
const COIN_SPIN_MS = 760;
const DICE_SPIN_MS = 450;
const MAX_WHEEL_OPTIONS = 12;

function polar(center: number, radius: number, angleDeg: number): { x: number; y: number } {
  const radians = ((angleDeg - 90) * Math.PI) / 180;
  return { x: center + radius * Math.cos(radians), y: center + radius * Math.sin(radians) };
}

function wedgePath(index: number, count: number): string {
  const center = 160;
  const radius = 148;
  const segment = 360 / count;
  const start = polar(center, radius, index * segment);
  const end = polar(center, radius, (index + 1) * segment);
  const largeArc = segment > 180 ? 1 : 0;
  return `M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

function spinTransition(duration: number): CSSProperties {
  return {
    transformOrigin: 'center',
    transition: `transform ${duration}ms cubic-bezier(0.12, 0.68, 0.06, 1)`,
  };
}

/** WP-6：做个决定转盘与随机抽签（全部使用 crypto.getRandomValues）。 */
export default function DecisionWheel() {
  const [mode, setMode] = useState<Mode>('wheel');

  // 转盘
  const [options, setOptions] = useState<string[]>(['火锅', '烧烤', '日料', '披萨', '面条', '汉堡']);
  const [optionDraft, setOptionDraft] = useState('');
  const [optionError, setOptionError] = useState('');
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [spinResult, setSpinResult] = useState<string | null>(null);

  // 硬币
  const [coinResult, setCoinResult] = useState<CoinSide | null>(null);
  const [coinFlipping, setCoinFlipping] = useState(false);
  const [coinRotation, setCoinRotation] = useState(0);

  // 骰子
  const [dieSides, setDieSides] = useState(6);
  const [dieResult, setDieResult] = useState<number | null>(null);
  const [dieRolling, setDieRolling] = useState(false);

  // 随机数
  const [minValue, setMinValue] = useState(1);
  const [maxValue, setMaxValue] = useState(49);
  const [drawCount, setDrawCount] = useState(6);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [numberError, setNumberError] = useState('');

  const spinTimer = useRef<number | null>(null);
  const coinTimer = useRef<number | null>(null);
  const diceTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (spinTimer.current !== null) window.clearTimeout(spinTimer.current);
      if (coinTimer.current !== null) window.clearTimeout(coinTimer.current);
      if (diceTimer.current !== null) window.clearTimeout(diceTimer.current);
    },
    [],
  );

  const addOption = () => {
    const value = optionDraft.trim();
    if (!value) {
      setOptionError('请输入选项内容');
      return;
    }
    if (options.length >= MAX_WHEEL_OPTIONS) {
      setOptionError(`最多支持 ${MAX_WHEEL_OPTIONS} 个选项`);
      return;
    }
    if (options.includes(value)) {
      setOptionError('该选项已存在');
      return;
    }
    setOptions((previous) => [...previous, value]);
    setOptionDraft('');
    setOptionError('');
    setSpinResult(null);
  };

  const removeOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions((previous) => previous.filter((_, itemIndex) => itemIndex !== index));
    setSpinResult(null);
  };

  const spinWheel = () => {
    if (spinning || options.length < 2) return;
    const winnerIndex = secureRandomInt(0, options.length - 1);
    const target = computeWheelTarget({
      index: winnerIndex,
      count: options.length,
      currentRotation: rotation,
      turns: 6,
    });
    const winner = options[winnerIndex]!;
    setSpinning(true);
    setSpinResult(null);
    setRotation(target);
    spinTimer.current = window.setTimeout(() => {
      setSpinning(false);
      setSpinResult(winner);
      spinTimer.current = null;
    }, WHEEL_SPIN_MS);
  };

  const flip = () => {
    if (coinFlipping) return;
    setCoinFlipping(true);
    setCoinResult(null);
    setCoinRotation((previous) => previous + 1080);
    coinTimer.current = window.setTimeout(() => {
      setCoinResult(flipCoin());
      setCoinFlipping(false);
      coinTimer.current = null;
    }, COIN_SPIN_MS);
  };

  const roll = () => {
    if (dieRolling) return;
    setDieRolling(true);
    setDieResult(null);
    diceTimer.current = window.setTimeout(() => {
      setDieResult(rollDie(dieSides));
      setDieRolling(false);
      diceTimer.current = null;
    }, DICE_SPIN_MS);
  };

  const drawNumbers = () => {
    try {
      setDrawn(drawUniqueNumbers(minValue, maxValue, drawCount));
      setNumberError('');
    } catch (cause) {
      setDrawn([]);
      setNumberError(cause instanceof Error ? cause.message : '抽取失败');
    }
  };

  return (
    <ToolLayout
      toolId="decision-wheel"
      title="做个决定转盘与随机抽签"
      description="自定义选项物理减速转盘、抛硬币、D4–D20 多面骰子与区间不重复随机数，全部使用加密安全随机源"
      runtime="local"
      category="daily"
      icon="Dices"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="抽签方式">
          <FluidSegmented
            layoutId="decision-wheel-mode"
            ariaLabel="抽签方式"
            options={[
              { value: 'wheel', label: '转盘' },
              { value: 'coin', label: '硬币' },
              { value: 'dice', label: '骰子' },
              { value: 'numbers', label: '随机数' },
            ]}
            value={mode}
            onChange={setMode}
            compact
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            所有抽签结果均来自 crypto.getRandomValues，不使用可预测的伪随机数；抽签在浏览器本地完成。
          </p>
        </PanelSection>

        {mode === 'wheel' ? (
          <PanelSection title="自定义选项" hint={`${options.length} / ${MAX_WHEEL_OPTIONS}`}>
            <div className="flex gap-2">
              <input
                type="text"
                value={optionDraft}
                disabled={spinning}
                onChange={(event) => {
                  setOptionDraft(event.target.value);
                  setOptionError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') addOption();
                }}
                aria-label="新增转盘选项"
                placeholder="输入选项后回车"
                className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong disabled:opacity-50"
              />
              <Button
                size="sm"
                icon={<Plus size={14} />}
                disabled={spinning}
                onClick={addOption}
              >
                添加
              </Button>
            </div>
            {optionError && (
              <p role="alert" className="text-[11px] text-accent">
                {optionError}
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              {options.map((option, index) => (
                <div
                  key={`${option}-${index}`}
                  className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-1.5"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: WHEEL_COLORS[index % WHEEL_COLORS.length] }}
                  />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink">{option}</span>
                  <button
                    type="button"
                    aria-label={`删除选项 ${option}`}
                    disabled={spinning || options.length <= 2}
                    onClick={() => removeOption(index)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-[5px] text-ink-faint transition-natural hover:bg-surface hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
            <Button
              variant="primary"
              disabled={spinning}
              icon={<RotateCcw size={14} />}
              onClick={spinWheel}
            >
              {spinning ? '转动中…' : '开始转盘'}
            </Button>
            <p className="text-[11px] leading-relaxed text-ink-faint">
              至少保留 2 个选项；转动期间不可修改选项。转盘按物理减速曲线停在结果扇区。
            </p>
          </PanelSection>
        ) : mode === 'coin' ? (
          <PanelSection title="抛硬币">
            <p className="text-[11px] leading-relaxed text-ink-faint">
              点击「抛硬币」或右侧硬币，随机得到正面或反面。结果使用加密随机源，公平且不可预测。
            </p>
            <Button
              variant="primary"
              icon={<Coins size={14} />}
              disabled={coinFlipping}
              onClick={flip}
            >
              {coinFlipping ? '翻转中…' : '抛硬币'}
            </Button>
          </PanelSection>
        ) : mode === 'dice' ? (
          <PanelSection title="选择骰子">
            <div className="grid grid-cols-3 gap-1.5">
              {DICE_SIDES.map((sides) => (
                <button
                  key={sides}
                  type="button"
                  aria-pressed={dieSides === sides}
                  disabled={dieRolling}
                  onClick={() => {
                    setDieSides(sides);
                    setDieResult(null);
                  }}
                  className={`rounded-[var(--radius-control)] border px-2 py-2 font-mono text-[12px] transition-natural disabled:opacity-50 ${
                    dieSides === sides
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  D{sides}
                </button>
              ))}
            </div>
            <Button
              variant="primary"
              icon={<Dices size={14} />}
              disabled={dieRolling}
              onClick={roll}
            >
              {dieRolling ? '投掷中…' : `掷 D${dieSides}`}
            </Button>
            <p className="text-[11px] leading-relaxed text-ink-faint">
              支持 D4 / D6 / D8 / D10 / D12 / D20，结果为 1 到所选面数。
            </p>
          </PanelSection>
        ) : (
          <PanelSection title="区间与数量">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
                最小值
                <input
                  type="number"
                  step={1}
                  value={minValue}
                  aria-label="随机数最小值"
                  onChange={(event) => {
                    setMinValue(Number(event.target.value));
                    setNumberError('');
                  }}
                  className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-right font-mono text-[12px] tabular-nums text-ink outline-none focus:border-line-strong"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
                最大值
                <input
                  type="number"
                  step={1}
                  value={maxValue}
                  aria-label="随机数最大值"
                  onChange={(event) => {
                    setMaxValue(Number(event.target.value));
                    setNumberError('');
                  }}
                  className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-right font-mono text-[12px] tabular-nums text-ink outline-none focus:border-line-strong"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
              抽取数量（不重复）
              <input
                type="number"
                step={1}
                min={0}
                value={drawCount}
                aria-label="抽取数量"
                onChange={(event) => {
                  setDrawCount(Number(event.target.value));
                  setNumberError('');
                }}
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-right font-mono text-[12px] tabular-nums text-ink outline-none focus:border-line-strong"
              />
            </label>
            {numberError && (
              <p role="alert" className="text-[11px] leading-relaxed text-accent">
                {numberError}
              </p>
            )}
            <Button variant="primary" icon={<RotateCcw size={14} />} onClick={drawNumbers}>
              抽取不重复随机数
            </Button>
            <p className="text-[11px] leading-relaxed text-ink-faint">
              例如 1–49 抽取 6 个不重复数字；数量不能超过区间内整数个数。
            </p>
          </PanelSection>
        )}
      </div>

      <div className="flex min-w-0 flex-col items-center gap-4">
        {mode === 'wheel' ? (
          <section className="surface-card w-full max-w-[520px] rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">决策转盘</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {options.length} 个选项
              </span>
            </div>
            <div className="relative mx-auto aspect-square w-full max-w-[380px]">
              <div
                aria-label="决策转盘"
                role="img"
                className="h-full w-full"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  ...(spinning ? spinTransition(WHEEL_SPIN_MS) : {}),
                }}
              >
                <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
                  <circle cx="160" cy="160" r="152" fill="var(--bg-elevated)" />
                  {options.map((option, index) => {
                    const segment = 360 / options.length;
                    const midAngle = (index + 0.5) * segment;
                    const labelPoint = polar(160, 94, midAngle);
                    return (
                      <g key={`${option}-${index}`}>
                        <path
                          d={wedgePath(index, options.length)}
                          fill={WHEEL_COLORS[index % WHEEL_COLORS.length]}
                          stroke="var(--bg-surface)"
                          strokeWidth="2"
                        />
                        <text
                          x={labelPoint.x}
                          y={labelPoint.y}
                          fill="#ffffff"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize={Math.max(9, Math.min(13, 18 - options.length * 0.45))}
                          fontWeight="600"
                        >
                          {option.length > 6 ? `${option.slice(0, 6)}…` : option}
                        </text>
                      </g>
                    );
                  })}
                  <circle
                    cx="160"
                    cy="160"
                    r="24"
                    fill="var(--bg-surface)"
                    stroke="var(--border-strong)"
                    strokeWidth="1.5"
                  />
                  <circle cx="160" cy="160" r="5" fill="var(--accent)" />
                </svg>
              </div>
              <div
                aria-hidden="true"
                className="absolute left-1/2 top-[-5px] z-10 h-0 w-0 -translate-x-1/2 border-x-[9px] border-x-transparent border-t-[18px] border-t-accent drop-shadow-sm"
              />
            </div>
            <div
              aria-live="polite"
              className="mt-3 flex min-h-[52px] flex-col items-center justify-center rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-center"
            >
              {spinning ? (
                <p className="font-mono text-[12px] text-ink-soft">转盘减速中…</p>
              ) : spinResult ? (
                <>
                  <p className="text-[10px] uppercase tracking-wide text-ink-faint">抽签结果</p>
                  <p className="mt-0.5 text-[20px] font-semibold text-accent">{spinResult}</p>
                </>
              ) : (
                <p className="text-[12px] text-ink-faint">点击「开始转盘」抽取今天的决定</p>
              )}
            </div>
          </section>
        ) : mode === 'coin' ? (
          <section className="surface-card w-full max-w-[520px] rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">抛硬币</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {coinResult ? (coinResult === 'heads' ? '正面' : '反面') : '等待结果'}
              </span>
            </div>
            <div className="flex flex-col items-center gap-4">
              <button
                type="button"
                aria-label="抛硬币"
                disabled={coinFlipping}
                onClick={flip}
                className="relative flex h-52 w-52 items-center justify-center rounded-full border-[6px] border-accent/50 bg-elevated shadow-[var(--shadow-panel)] transition-natural disabled:opacity-80"
                style={{
                  transform: `rotate(${coinRotation}deg)`,
                  ...(coinFlipping ? spinTransition(COIN_SPIN_MS) : {}),
                }}
              >
                <span className="font-mono text-[46px] font-semibold text-ink">
                  {coinFlipping ? '…' : coinResult === 'heads' ? '正' : coinResult === 'tails' ? '反' : '?'}
                </span>
              </button>
              <p
                aria-live="polite"
                className="font-mono text-[12px] tabular-nums text-ink-soft"
              >
                {coinFlipping
                  ? '硬币翻转中…'
                  : coinResult
                    ? `结果：${coinResult === 'heads' ? '正面' : '反面'}`
                    : '点击硬币或左侧按钮开始'}
              </p>
              <Button
                variant="primary"
                icon={<Coins size={14} />}
                disabled={coinFlipping}
                onClick={flip}
              >
                {coinFlipping ? '翻转中…' : '再抛一次'}
              </Button>
            </div>
          </section>
        ) : mode === 'dice' ? (
          <section className="surface-card w-full max-w-[520px] rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">D{dieSides} 骰子</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {dieRolling ? '投掷中' : dieResult === null ? '等待投掷' : `结果 ${dieResult}`}
              </span>
            </div>
            <div className="flex flex-col items-center gap-4">
              <div
                className={`flex h-48 w-48 items-center justify-center rounded-[24px] border-2 border-line-strong bg-elevated shadow-[var(--shadow-panel)] ${
                  dieRolling ? 'animate-spin' : ''
                }`}
              >
                <span className="font-mono text-[64px] font-semibold tabular-nums text-ink">
                  {dieRolling || dieResult === null ? '?' : dieResult}
                </span>
              </div>
              <p aria-live="polite" className="font-mono text-[12px] text-ink-soft">
                {dieRolling
                  ? `正在投掷 D${dieSides}…`
                  : dieResult === null
                    ? '点击按钮投掷骰子'
                    : `D${dieSides} 掷出 ${dieResult}`}
              </p>
              <Button
                variant="primary"
                icon={<Dices size={14} />}
                disabled={dieRolling}
                onClick={roll}
              >
                {dieRolling ? '投掷中…' : `再掷一次 D${dieSides}`}
              </Button>
            </div>
          </section>
        ) : (
          <section className="surface-card w-full max-w-[520px] rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">随机数结果</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {minValue}–{maxValue} · 抽 {drawCount} 个
              </span>
            </div>
            {drawn.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {drawn.map((value, index) => (
                  <div
                    key={`${value}-${index}`}
                    className="flex aspect-square flex-col items-center justify-center rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft"
                  >
                    <span className="font-mono text-[8px] text-ink-faint">#{index + 1}</span>
                    <span className="font-mono text-[22px] font-semibold tabular-nums text-accent">
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex min-h-36 flex-col items-center justify-center text-center">
                <p className="text-[13px] text-ink-soft">尚无抽取结果</p>
                <p className="mt-1 text-[11px] text-ink-faint">
                  设置最小值、最大值与数量后点击抽取
                </p>
              </div>
            )}
            {drawn.length > 0 && (
              <p className="mt-3 text-center font-mono text-[10px] text-ink-faint">
                已抽取 {drawn.length} 个不重复数字 · 顺序即抽取顺序
              </p>
            )}
          </section>
        )}
      </div>
    </ToolLayout>
  );
}
