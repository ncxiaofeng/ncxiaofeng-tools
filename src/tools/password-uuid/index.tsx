import { Check, Copy, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { Switch } from '../../shared/ui/Switch';
import { copyText } from '../../shared/utils/clipboard';
import {
  generatePassword,
  ulid,
  uuidv4,
  type PasswordResult,
} from './engine/generator';

type Mode = 'password' | 'uuid';
type UuidKind = 'v4' | 'ulid';

const INPUT_CLASS =
  'h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong';

const clamp = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
};

export default function PasswordUuid() {
  const [mode, setMode] = useState<Mode>('password');
  const [uuidKind, setUuidKind] = useState<UuidKind>('v4');
  const [length, setLength] = useState(16);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(false);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(true);
  const [passwordCount, setPasswordCount] = useState(5);
  const [uuidCount, setUuidCount] = useState(10);
  const [passwords, setPasswords] = useState<PasswordResult[]>([]);
  const [uuids, setUuids] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (key: string, value: string) => {
    if (await copyText(value)) {
      setCopied(key);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1400);
    }
  };

  const generate = () => {
    setError('');
    try {
      if (mode === 'password') {
        const results: PasswordResult[] = [];
        for (let i = 0; i < passwordCount; i += 1) {
          results.push(
            generatePassword({ length, uppercase, lowercase, digits, symbols, excludeAmbiguous }),
          );
        }
        setPasswords(results);
      } else {
        const results: string[] = [];
        for (let i = 0; i < uuidCount; i += 1) {
          results.push(uuidKind === 'v4' ? uuidv4() : ulid());
        }
        setUuids(results);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '生成失败');
    }
  };

  return (
    <ToolLayout
      toolId="password-uuid"
      title="密码与 UUID 生成器"
      description="基于浏览器加密学安全随机数，批量生成高强度密码、UUID v4 与 ULID"
      runtime="local"
      category="daily"
      icon="KeyRound"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="工作模式">
          <FluidSegmented
            layoutId="password-uuid-mode"
            ariaLabel="工作模式"
            options={[
              { value: 'password', label: '密码' },
              { value: 'uuid', label: 'UUID' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </PanelSection>

        {mode === 'password' ? (
          <>
            <PanelSection title="密码长度" hint="4 – 128">
              <Slider label="字符数" min={4} max={128} value={length} onChange={setLength} />
            </PanelSection>

            <PanelSection title="字符组成">
              <Switch checked={uppercase} onChange={setUppercase} label="大写字母" ariaLabel="大写字母" />
              <Switch checked={lowercase} onChange={setLowercase} label="小写字母" ariaLabel="小写字母" />
              <Switch checked={digits} onChange={setDigits} label="数字" ariaLabel="数字" />
              <Switch checked={symbols} onChange={setSymbols} label="符号" ariaLabel="符号" />
            </PanelSection>

            <PanelSection title="高级选项">
              <Switch
                checked={excludeAmbiguous}
                onChange={setExcludeAmbiguous}
                label="排除易混淆字符"
                ariaLabel="排除易混淆字符"
              />
              <p className="text-[12px] leading-relaxed text-ink-faint">
                移除 0、O、o、1、l、I 等易看错的字符。
              </p>
            </PanelSection>

            <PanelSection title="批量数量" hint="1 – 50">
              <input
                type="number"
                min={1}
                max={50}
                value={passwordCount}
                aria-label="批量生成密码数量"
                onChange={(event) => setPasswordCount(clamp(Number(event.target.value), 1, 50))}
                className={INPUT_CLASS}
              />
            </PanelSection>

            <Button variant="primary" icon={<RefreshCw size={15} />} onClick={generate} className="w-full">
              生成密码
            </Button>
          </>
        ) : (
          <>
            <PanelSection title="标识类型">
              <FluidSegmented
                layoutId="password-uuid-kind"
                ariaLabel="标识类型"
                options={[
                  { value: 'v4', label: 'UUID v4' },
                  { value: 'ulid', label: 'ULID' },
                ]}
                value={uuidKind}
                onChange={setUuidKind}
                compact
              />
              <p className="text-[12px] leading-relaxed text-ink-faint">
                {uuidKind === 'v4'
                  ? '标准 36 位 UUID，版本 4、变体位 10。'
                  : '26 位 Crockford Base32，含 48 位时间戳，按字典序排序。'}
              </p>
            </PanelSection>

            <PanelSection title="批量数量" hint="1 – 100">
              <input
                type="number"
                min={1}
                max={100}
                value={uuidCount}
                aria-label="批量生成标识数量"
                onChange={(event) => setUuidCount(clamp(Number(event.target.value), 1, 100))}
                className={INPUT_CLASS}
              />
            </PanelSection>

            <Button variant="primary" icon={<RefreshCw size={15} />} onClick={generate} className="w-full">
              生成标识
            </Button>
          </>
        )}

        <div className="surface-card flex items-center gap-2 rounded-[var(--radius-card)] p-3 text-[12px] text-ink-soft">
          <ShieldCheck size={14} strokeWidth={1.8} className="shrink-0 text-accent" />
          加密学安全随机 · crypto.getRandomValues
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {error && (
          <p role="alert" className="rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3 py-2 text-[12px] text-ink">
            {error}
          </p>
        )}

        {mode === 'password' ? (
          <div className="surface-card rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">密码结果</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {passwords.length} 条 · 每条 {length} 位
              </span>
            </div>
            {passwords.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center text-center">
                <KeyRound size={30} strokeWidth={1.5} className="text-ink-faint" />
                <p className="mt-4 text-[13px] font-medium text-ink">设置参数后点击「生成密码」</p>
                <p className="mt-1 font-mono text-[11px] text-ink-faint">全程离线 · 不上传任何数据</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {passwords.map((result, index) => (
                  <div
                    key={`${index}-${result.value}`}
                    className="rounded-[var(--radius-control)] border border-line bg-elevated p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <code className="min-w-0 flex-1 truncate font-mono text-[12px] tabular-nums text-ink">
                        {result.value}
                      </code>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={copied === `p-${index}` ? <Check size={13} /> : <Copy size={13} />}
                        onClick={() => copy(`p-${index}`, result.value)}
                      >
                        {copied === `p-${index}` ? '已复制' : '复制'}
                      </Button>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <span className="font-mono text-[11px] tabular-nums text-ink-soft">
                        {result.entropyBits.toFixed(1)} bit
                      </span>
                      <span className="text-[11px] font-medium text-ink-soft">{result.label}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-[var(--radius-pill)] bg-surface">
                        <div
                          className="h-full rounded-[var(--radius-pill)] bg-accent transition-natural"
                          style={{ width: `${(result.score / 4) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="surface-card rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">
                {uuidKind === 'v4' ? 'UUID v4 结果' : 'ULID 结果'}
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {uuids.length} 条
              </span>
            </div>
            {uuids.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center text-center">
                <KeyRound size={30} strokeWidth={1.5} className="text-ink-faint" />
                <p className="mt-4 text-[13px] font-medium text-ink">设置数量后点击「生成标识」</p>
                <p className="mt-1 font-mono text-[11px] text-ink-faint">全程离线 · 不上传任何数据</p>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {uuids.map((value, index) => (
                  <div
                    key={`${index}-${value}`}
                    className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2"
                  >
                    <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <code className="min-w-0 flex-1 truncate font-mono text-[12px] tabular-nums text-ink">
                      {value}
                    </code>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={copied === `u-${index}` ? <Check size={13} /> : <Copy size={13} />}
                      onClick={() => copy(`u-${index}`, value)}
                    >
                      {copied === `u-${index}` ? '已复制' : '复制'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
