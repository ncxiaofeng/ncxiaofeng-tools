import { Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { PanelSection } from '../../shared/components/PanelSection';
import { Button } from '../../shared/ui/Button';
import { copyText } from '../../shared/utils/clipboard';
import { toRmbUppercase } from './engine/rmb';

const EXAMPLES = ['0', '10050.08', '123456789.56', '-1', '1000000000000'] as const;

const DIGIT_REFERENCE = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'] as const;
const UNIT_REFERENCE = ['拾', '佰', '仟', '万', '亿', '万亿', '京'] as const;
const FRACTION_REFERENCE = ['元', '角', '分', '整'] as const;

export default function RmbUppercase() {
  const [amount, setAmount] = useState('10050.08');
  const [copied, setCopied] = useState(false);

  const { text, error } = useMemo(() => {
    try {
      return { text: toRmbUppercase(amount), error: '' };
    } catch (caught) {
      return {
        text: '',
        error: caught instanceof Error ? caught.message : '金额无效',
      };
    }
  }, [amount]);

  const chooseExample = (example: string) => {
    setAmount(example);
    setCopied(false);
  };

  const copyResult = async () => {
    if (!text) return;
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <ToolLayout
      toolId="rmb-uppercase"
      title="人民币大写转换"
      description="金额实时转人民币中文大写，严格处理连续零、角分与万亿级大额。"
      runtime="local"
      category="calc"
      icon="Coins"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="金额输入" hint="支持正负与小数">
          <label className="flex flex-col gap-2">
            <span className="text-[12px] text-ink-soft">请输入金额</span>
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              aria-label="金额"
              placeholder="例如 10050.08"
              onChange={(event) => {
                setAmount(event.target.value);
                setCopied(false);
              }}
              className="h-10 w-full rounded-[var(--radius-control)] border border-line bg-canvas px-3 font-mono text-[13px] tabular-nums text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
            />
          </label>
          {error && (
            <p role="alert" className="text-[12px] leading-relaxed text-accent">
              {error}，请检查金额格式。
            </p>
          )}
        </PanelSection>

        <PanelSection title="常用金额" hint="一键填入">
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <Button
                key={example}
                size="sm"
                variant={amount === example ? 'primary' : 'secondary'}
                onClick={() => chooseExample(example)}
                className="font-mono tabular-nums"
              >
                {example}
              </Button>
            ))}
          </div>
        </PanelSection>

        <PanelSection title="数字与单位对照" hint="参考">
          <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-[12px] tabular-nums text-ink-soft">
            {DIGIT_REFERENCE.map((digit) => (
              <span key={digit} className="rounded-[var(--radius-control)] border border-line bg-elevated py-1.5">
                {digit}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[12px] tabular-nums text-ink-soft">
            {UNIT_REFERENCE.map((unit) => (
              <span key={unit} className="rounded-[var(--radius-control)] border border-line bg-elevated py-1.5">
                {unit}
              </span>
            ))}
            <span className="sr-only" aria-hidden="true">占位</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[12px] text-ink-soft">
            {FRACTION_REFERENCE.map((unit) => (
              <span key={unit} className="rounded-[var(--radius-control)] border border-line bg-elevated py-1.5">
                {unit}
              </span>
            ))}
          </div>
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        <div className="surface-card rounded-[var(--radius-card)] p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] font-medium tracking-wide text-ink-soft">转换结果</span>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">人民币大写</span>
          </div>

          {error ? (
            <p className="mt-6 break-all text-[20px] font-medium leading-relaxed text-ink-faint">
              等待输入有效金额
            </p>
          ) : (
            <p className="mt-6 break-all text-[28px] font-semibold leading-snug tracking-tight text-ink sm:text-[34px]">
              {text}
            </p>
          )}

          <div className="mt-6 border-t border-line pt-4">
            <Button
              variant="primary"
              size="sm"
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={copyResult}
              disabled={!text}
            >
              {copied ? '已复制' : '复制大写'}
            </Button>
          </div>
        </div>

        <div className="surface-card rounded-[var(--radius-card)] p-4">
          <h2 className="text-[13px] font-semibold text-ink">填写规则</h2>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
            整数按万、亿、兆、京分组，连续零只写一个「零」；有角无分以「整」收尾，有分无角在分前补「零」。负数自动加「负」字前缀。
          </p>
        </div>
      </div>
    </ToolLayout>
  );
}
