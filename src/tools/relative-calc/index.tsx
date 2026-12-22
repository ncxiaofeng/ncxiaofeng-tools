import { Check, Copy, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { PanelSection } from '../../shared/components/PanelSection';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  RELATION_KEYS,
  resolveKinship,
  reverseKinship,
  type RelationKey,
} from './engine/kinship';

type Mode = 'forward' | 'reverse';
type GenderChoice = 'male' | 'female';

const MODE_OPTIONS = [
  { value: 'forward', label: '我叫 TA' },
  { value: 'reverse', label: 'TA 叫我' },
] as const;

const GENDER_OPTIONS = [
  { value: 'male', label: '我是男性' },
  { value: 'female', label: '我是女性' },
] as const;

const EXAMPLES: ReadonlyArray<{ label: string; chain: readonly RelationKey[] }> = [
  { label: '爷爷', chain: ['父', '父'] },
  { label: '外公', chain: ['母', '父'] },
  { label: '舅舅', chain: ['母', '兄'] },
  { label: '岳父', chain: ['妻', '父'] },
  { label: '侄子', chain: ['兄', '子'] },
];

function genderText(gender: 'male' | 'female' | 'unknown'): string {
  if (gender === 'male') return '男性';
  if (gender === 'female') return '女性';
  return '不确定';
}

export default function RelativeCalc() {
  const [mode, setMode] = useState<Mode>('forward');
  const [selfGender, setSelfGender] = useState<GenderChoice>('male');
  const [chain, setChain] = useState<RelationKey[]>([]);
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () => (mode === 'forward' ? resolveKinship(chain, selfGender) : reverseKinship(chain, selfGender)),
    [mode, chain, selfGender],
  );

  const appendRelation = (key: RelationKey) => {
    setChain((previous) => [...previous, key]);
    setCopied(false);
  };

  const setExample = (exampleChain: readonly RelationKey[]) => {
    setChain([...exampleChain]);
    setCopied(false);
  };

  const undo = () => {
    setChain((previous) => previous.slice(0, -1));
    setCopied(false);
  };

  const clear = () => {
    setChain([]);
    setCopied(false);
  };

  const copyResult = async () => {
    const ok = await copyText(result.title);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <ToolLayout
      toolId="relative-calc"
      title="中国亲戚称呼计算器"
      description="按关系链组合父、母、兄、弟等称呼，支持性别切换与双向反查。"
      runtime="local"
      category="daily"
      icon="Users"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="称呼方向">
          <FluidSegmented
            layoutId="relative-calc-direction"
            ariaLabel="称呼方向"
            options={MODE_OPTIONS}
            value={mode}
            onChange={setMode}
          />
        </PanelSection>

        <PanelSection title="我的性别">
          <FluidSegmented
            layoutId="relative-calc-gender"
            ariaLabel="我的性别"
            options={GENDER_OPTIONS}
            value={selfGender}
            onChange={setSelfGender}
          />
        </PanelSection>

        <PanelSection title="关系链" hint={`${chain.length} 步`}>
          <div className="grid grid-cols-5 gap-2">
            {RELATION_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                aria-label={`添加关系：${key}`}
                onClick={() => appendRelation(key)}
                className="rounded-[var(--radius-control)] border border-line bg-elevated py-2.5 text-[17px] font-semibold text-ink transition-natural hover:border-accent hover:bg-surface"
              >
                {key}
              </button>
            ))}
          </div>

          <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-canvas p-2">
            {chain.length === 0 ? (
              <span className="text-[12px] text-ink-faint">尚未添加关系，点击上方按钮开始组合。</span>
            ) : (
              chain.map((key, index) => (
                <button
                  key={`${key}-${index}`}
                  type="button"
                  aria-label={`移除第 ${index + 1} 步关系 ${key}`}
                  onClick={() => setChain((previous) => previous.filter((_, i) => i !== index))}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-line bg-surface px-2 py-1 text-[12px] text-ink transition-natural hover:border-accent"
                >
                  {key}
                  <span aria-hidden="true" className="text-[11px] text-ink-faint">×</span>
                </button>
              ))
            )}
          </div>

          <div className="flex gap-2">
            <Button size="sm" icon={<RotateCcw size={14} />} onClick={undo} disabled={chain.length === 0}>
              撤销
            </Button>
            <Button size="sm" icon={<Trash2 size={14} />} onClick={clear} disabled={chain.length === 0}>
              清空
            </Button>
          </div>
        </PanelSection>

        <PanelSection title="常见称呼" hint="一键填入">
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <Button
                key={example.label}
                size="sm"
                onClick={() => setExample(example.chain)}
              >
                {example.label}
              </Button>
            ))}
          </div>
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        <div className="surface-card rounded-[var(--radius-card)] p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] font-medium tracking-wide text-ink-soft">
              {mode === 'forward' ? '我称呼 TA' : 'TA 称呼我'}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              关系链 {chain.length} 步
            </span>
          </div>

          <p className="mt-5 text-[36px] font-semibold leading-tight tracking-tight text-ink sm:text-[44px]">
            {result.title}
          </p>
          <p className="mt-4 text-[13px] leading-relaxed text-ink-soft">{result.description}</p>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-[12px] text-ink-faint">
            <span>对象性别：{genderText(result.gender)}</span>
            <span className="font-mono tabular-nums">
              路径：{chain.length > 0 ? chain.join(' → ') : '无'}
            </span>
          </div>

          <div className="mt-5">
            <Button
              variant="primary"
              size="sm"
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={copyResult}
            >
              {copied ? '已复制' : '复制称呼'}
            </Button>
          </div>
        </div>

        <div className="surface-card rounded-[var(--radius-card)] p-4">
          <h2 className="text-[13px] font-semibold text-ink">使用提示</h2>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
            按顺序点击关系按钮即可组合关系链，例如「父 → 父」表示爸爸的爸爸。切换「TA 叫我」可反查对方对你的称呼。
          </p>
        </div>
      </div>
    </ToolLayout>
  );
}
