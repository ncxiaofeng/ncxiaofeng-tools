import { Binary, Check, Copy, Network, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { copyText } from '../../shared/utils/clipboard';
import {
  BIT_WIDTHS,
  calculateSubnet,
  computeBitwise,
  convertAllRadices,
  formatBigIntInRadix,
  fromSignedTwosComplement,
  isIpInSubnet,
  parseBigIntInRadix,
  SUBNET_PRESETS,
  SUPPORTED_RADICES,
  toBitArray,
  toggleBit,
  toUnsignedTwosComplement,
  type BitWidth,
  type SupportedRadix,
} from './engine';

type ActiveTab = 'radix' | 'subnet';

const TAB_OPTIONS: ReadonlyArray<{ value: ActiveTab; label: string }> = [
  { value: 'radix', label: '进制与位运算' },
  { value: 'subnet', label: 'IPv4 子网计算' },
];

const RADIX_META: Record<SupportedRadix, { label: string; prefix: string; placeholder: string }> = {
  2: { label: '二进制 (BIN)', prefix: '0b', placeholder: '例如 11010110' },
  8: { label: '八进制 (OCT)', prefix: '0o', placeholder: '例如 326' },
  10: { label: '十进制 (DEC)', prefix: '', placeholder: '例如 214' },
  16: { label: '十六进制 (HEX)', prefix: '0x', placeholder: '例如 D6' },
  32: { label: '三十二进制 (BASE32)', prefix: '', placeholder: '0-9 A-V' },
  36: { label: '三十六进制 (BASE36)', prefix: '', placeholder: '0-9 A-Z' },
};

const QUICK_NUMBERS = [
  { label: '0', value: 0n },
  { label: '255', value: 255n },
  { label: '1024', value: 1024n },
  { label: '65535', value: 65535n },
  { label: '-1', value: -1n },
  { label: '0xDEADBEEF', value: 0xdeadbeefn },
] as const;

function BinaryPrefixSplit({
  binaryDot,
  prefix,
}: {
  binaryDot: string;
  prefix: number;
}) {
  let bitIndex = 0;
  return (
    <span className="font-mono text-[12px] tracking-wide tabular-nums">
      {Array.from(binaryDot).map((ch, idx) => {
        if (ch === '.') {
          return (
            <span key={idx} className="mx-0.5 text-ink-faint">
              .
            </span>
          );
        }
        const isNetworkBit = bitIndex < prefix;
        bitIndex += 1;
        return (
          <span
            key={idx}
            className={isNetworkBit ? 'font-semibold text-accent' : 'text-ink-soft'}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}

export default function RadixIpTool() {
  const [tab, setTab] = useState<ActiveTab>('radix');

  // --- Tab 1: 进制与位运算 ---
  const [value, setValue] = useState<bigint>(214n);
  const [editingRadix, setEditingRadix] = useState<SupportedRadix | null>(null);
  const [editingText, setEditingText] = useState('');
  const [radixError, setRadixError] = useState('');
  const [bitWidth, setBitWidth] = useState<BitWidth>(32);
  const [operandBText, setOperandBText] = useState('0x0F');
  const [shiftAmount, setShiftAmount] = useState(2);
  const [copiedKey, setCopiedKey] = useState('');

  // --- Tab 2: IPv4 CIDR ---
  const [ipInput, setIpInput] = useState('192.168.1.10');
  const [prefix, setPrefix] = useState(24);
  const [checkIp, setCheckIp] = useState('192.168.1.250');

  const converted = useMemo(() => convertAllRadices(value), [value]);
  const unsignedInWidth = useMemo(() => toUnsignedTwosComplement(value, bitWidth), [value, bitWidth]);
  const signedInWidth = useMemo(
    () => fromSignedTwosComplement(unsignedInWidth, bitWidth),
    [unsignedInWidth, bitWidth],
  );
  const bits = useMemo(() => toBitArray(unsignedInWidth, bitWidth), [unsignedInWidth, bitWidth]);

  const parsedB = useMemo(() => {
    const trimmed = operandBText.trim();
    if (/^[+-]?0x/i.test(trimmed)) return parseBigIntInRadix(trimmed, 16);
    if (/^[+-]?0b/i.test(trimmed)) return parseBigIntInRadix(trimmed, 2);
    if (/^[+-]?0o/i.test(trimmed)) return parseBigIntInRadix(trimmed, 8);
    return parseBigIntInRadix(trimmed, 10);
  }, [operandBText]);

  const bitwise = useMemo(
    () => computeBitwise(unsignedInWidth, parsedB.ok ? parsedB.value : 0n, bitWidth, shiftAmount),
    [unsignedInWidth, parsedB, bitWidth, shiftAmount],
  );

  const subnetResult = useMemo(() => calculateSubnet(ipInput, prefix), [ipInput, prefix]);

  const ipCheckResult = useMemo(() => {
    if (!subnetResult.ok || !checkIp.trim()) return null;
    return isIpInSubnet(checkIp, subnetResult.subnet);
  }, [subnetResult, checkIp]);

  const handleRadixChange = (radix: SupportedRadix, raw: string) => {
    setEditingRadix(radix);
    setEditingText(raw);
    if (!raw.trim()) {
      setValue(0n);
      setRadixError('');
      return;
    }
    const res = parseBigIntInRadix(raw, radix);
    if (res.ok) {
      setValue(res.value);
      setRadixError('');
    } else {
      setRadixError(res.error);
    }
  };

  const applyNewBigInt = (next: bigint) => {
    setValue(next);
    setEditingRadix(null);
    setRadixError('');
  };

  const handleCopy = async (key: string, text: string) => {
    if (await copyText(text)) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1400);
    }
  };

  const handleIpInputChange = (raw: string) => {
    // 若用户直接粘贴 CIDR（如 10.0.0.1/16），自动拆分前缀
    const slashIdx = raw.indexOf('/');
    if (slashIdx >= 0) {
      const ipPart = raw.slice(0, slashIdx).trim();
      const prefixPart = raw.slice(slashIdx + 1).trim();
      setIpInput(ipPart);
      if (/^\d{1,2}$/.test(prefixPart)) {
        const p = Number(prefixPart);
        if (p >= 0 && p <= 32) setPrefix(p);
      }
      return;
    }
    setIpInput(raw);
  };

  // 将二进制位按 4 位分组（MSB 在左）
  const nibbleGroups = useMemo(() => {
    const groups: Array<{ startBit: number; items: Array<{ bitIndex: number; bit: 0 | 1 }> }> = [];
    for (let g = 0; g < bits.length; g += 4) {
      const slice = bits.slice(g, g + 4);
      const msbIndex = bitWidth - 1 - g;
      groups.push({
        startBit: msbIndex,
        items: slice.map((bit, offset) => ({
          bitIndex: msbIndex - offset,
          bit,
        })),
      });
    }
    return groups;
  }, [bits, bitWidth]);

  return (
    <ToolLayout
      toolId="radix-ip"
      title="进制与 IP 子网计算器"
      description="2/8/10/16/32/36 大整数实时互转、补码二进制位翻转与位运算，以及 IPv4 CIDR 子网精确推演"
      runtime="local"
      category="calc"
      icon="Binary"
      layout="split"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="功能标签">
          <FluidSegmented
            layoutId="radix-ip-tab"
            ariaLabel="切换进制或 IP 子网"
            options={TAB_OPTIONS}
            value={tab}
            onChange={setTab}
          />
        </PanelSection>

        {tab === 'radix' ? (
          <>
            <PanelSection title="位宽与补码" hint={`${bitWidth}-bit`}>
              <FluidSegmented
                layoutId="radix-bit-width"
                ariaLabel="二进制位宽"
                options={BIT_WIDTHS.map((w) => ({ value: String(w), label: `${w}位` }))}
                value={String(bitWidth)}
                onChange={(val) => setBitWidth(Number(val) as BitWidth)}
                compact
              />
              <dl className="grid grid-cols-1 gap-1.5 text-[12px]">
                <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-1.5">
                  <dt className="text-ink-faint">无符号 (uint{bitWidth})</dt>
                  <dd className="font-mono tabular-nums text-ink">{unsignedInWidth.toString(10)}</dd>
                </div>
                <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-1.5">
                  <dt className="text-ink-faint">补码有符号 (int{bitWidth})</dt>
                  <dd className="font-mono tabular-nums text-ink">{signedInWidth.toString(10)}</dd>
                </div>
              </dl>
            </PanelSection>

            <PanelSection title="快捷数值">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_NUMBERS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => applyNewBigInt(item.value)}
                    className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2.5 py-1 font-mono text-[11px] tabular-nums text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <Button size="sm" onClick={() => applyNewBigInt(bitwise.notA)}>
                  按位取反 (~A)
                </Button>
                <Button size="sm" onClick={() => applyNewBigInt(bitwise.shl)}>
                  左移 &lt;&lt;{shiftAmount}
                </Button>
                <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => applyNewBigInt(0n)}>
                  归零
                </Button>
              </div>
            </PanelSection>
          </>
        ) : (
          <>
            <PanelSection title="CIDR 参数" hint={`/${prefix}`}>
              <label className="flex flex-col gap-1.5 text-[12px] text-ink-soft">
                IPv4 地址（支持直接粘贴 CIDR）
                <input
                  type="text"
                  aria-label="IPv4 地址"
                  spellCheck={false}
                  value={ipInput}
                  onChange={(event) => handleIpInputChange(event.target.value)}
                  placeholder="例如 192.168.1.10 或 10.0.0.1/16"
                  className="h-10 rounded-[var(--radius-control)] border border-line bg-canvas px-3 font-mono text-sm tabular-nums text-ink outline-none transition-natural focus:border-accent"
                />
              </label>

              <Slider
                label="前缀长度 (/0–/32)"
                min={0}
                max={32}
                step={1}
                value={prefix}
                onChange={setPrefix}
              />

              {!subnetResult.ok && (
                <p
                  role="alert"
                  className="rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3 py-2 text-[12px] text-ink"
                >
                  {subnetResult.error}
                </p>
              )}
            </PanelSection>

            <PanelSection title="常用网段预设">
              <div className="flex flex-col gap-1.5">
                {SUBNET_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setIpInput(preset.ip);
                      setPrefix(preset.prefix);
                    }}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated/60 px-3 py-1.5 text-[12px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                  >
                    <span>{preset.label}</span>
                    <code className="font-mono text-[11px] tabular-nums text-ink">
                      {preset.ip}/{preset.prefix}
                    </code>
                  </button>
                ))}
              </div>
            </PanelSection>
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {tab === 'radix' ? (
          <>
            {/* 6 进制联动输入 */}
            <section className="surface-card rounded-[var(--radius-card)] p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  <Binary size={14} strokeWidth={1.8} />
                  多进制实时联动换算（支持任意精度大整数）
                </h2>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {SUPPORTED_RADICES.map((radix) => {
                  const meta = RADIX_META[radix];
                  const display = editingRadix === radix ? editingText : converted[radix];
                  const copyId = `radix-${radix}`;
                  return (
                    <div
                      key={radix}
                      className="flex flex-col gap-1.5 rounded-[var(--radius-control)] border border-line bg-elevated/50 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`radix-input-${radix}`}
                          className="text-[11.5px] font-medium text-ink-soft"
                        >
                          {meta.label}
                        </label>
                        <button
                          type="button"
                          aria-label={`复制 ${radix} 进制`}
                          onClick={() => handleCopy(copyId, converted[radix])}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-ink-faint transition-natural hover:bg-surface hover:text-ink"
                        >
                          {copiedKey === copyId ? <Check size={12} /> : <Copy size={12} />}
                          {copiedKey === copyId ? '已复制' : '复制'}
                        </button>
                      </div>
                      <input
                        id={`radix-input-${radix}`}
                        type="text"
                        spellCheck={false}
                        value={display}
                        onBlur={() => {
                          setEditingRadix(null);
                          setRadixError('');
                        }}
                        onChange={(event) => handleRadixChange(radix, event.target.value)}
                        placeholder={meta.placeholder}
                        className="h-9 rounded-[var(--radius-control)] border border-line bg-canvas px-2.5 font-mono text-[13px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
                      />
                    </div>
                  );
                })}
              </div>

              {radixError && (
                <p
                  role="alert"
                  className="mt-3 rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3 py-2 text-[12px] text-ink"
                >
                  {radixError}
                </p>
              )}
            </section>

            {/* 补码二进制位可视化点击翻转 */}
            <section className="surface-card rounded-[var(--radius-card)] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">
                  {bitWidth} 位补码二进制面板（点击任意位翻转 0 ↔ 1）
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  HEX: 0x{formatBigIntInRadix(unsignedInWidth, 16, true)}
                </span>
              </div>

              <div className="flex flex-wrap gap-x-3 gap-y-2.5">
                {nibbleGroups.map((group) => (
                  <div
                    key={group.startBit}
                    className="flex flex-col gap-1 rounded-[var(--radius-control)] border border-line bg-elevated/60 p-1.5"
                  >
                    <div className="flex gap-1">
                      {group.items.map(({ bitIndex, bit }) => (
                        <button
                          key={bitIndex}
                          type="button"
                          aria-label={`第 ${bitIndex} 位，当前 ${bit}`}
                          aria-pressed={bit === 1}
                          onClick={() => applyNewBigInt(toggleBit(unsignedInWidth, bitIndex, bitWidth))}
                          className={`flex h-8 w-7 items-center justify-center rounded-[6px] border font-mono text-xs font-semibold tabular-nums transition-fast ${
                            bit === 1
                              ? 'border-accent bg-accent text-accent-ink'
                              : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                          }`}
                        >
                          {bit}
                        </button>
                      ))}
                    </div>
                    <div className="flex justify-between px-1 font-mono text-[9.5px] tabular-nums text-ink-faint">
                      <span>{group.startBit}</span>
                      <span>{group.startBit - 3}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 双操作数位运算矩阵 */}
            <section className="surface-card rounded-[var(--radius-card)] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[13px] font-semibold text-ink">位运算实时矩阵（A 与 B）</h2>
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <label className="inline-flex items-center gap-1.5 text-ink-soft">
                    操作数 B
                    <input
                      type="text"
                      aria-label="位运算操作数 B"
                      spellCheck={false}
                      value={operandBText}
                      onChange={(event) => setOperandBText(event.target.value)}
                      placeholder="15 / 0x0F / 0b1111"
                      className="h-8 w-32 rounded-[var(--radius-control)] border border-line bg-canvas px-2 font-mono text-[12px] tabular-nums text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-ink-soft">
                    移位位数
                    <input
                      type="number"
                      aria-label="移位位数"
                      min={0}
                      max={bitWidth}
                      value={shiftAmount}
                      onChange={(event) =>
                        setShiftAmount(
                          Math.max(0, Math.min(bitWidth, Math.floor(Number(event.target.value) || 0))),
                        )
                      }
                      className="h-8 w-16 rounded-[var(--radius-control)] border border-line bg-canvas px-2 font-mono text-[12px] tabular-nums text-ink outline-none focus:border-accent"
                    />
                  </label>
                </div>
              </div>

              {!parsedB.ok && (
                <p className="mb-3 text-[11.5px] text-accent">操作数 B 无效：{parsedB.error}</p>
              )}

              <div className="overflow-x-auto rounded-[var(--radius-control)] border border-line">
                <table className="w-full border-collapse text-left font-mono text-[12px] tabular-nums">
                  <thead className="border-b border-line bg-elevated text-[11px] text-ink-faint">
                    <tr>
                      <th className="px-3 py-2 font-medium">运算</th>
                      <th className="px-3 py-2 font-medium">十进制 (无符号)</th>
                      <th className="px-3 py-2 font-medium">十六进制</th>
                      <th className="px-3 py-2 font-medium">二进制</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[
                      { name: 'A AND B (&)', res: bitwise.and },
                      { name: 'A OR B (|)', res: bitwise.or },
                      { name: 'A XOR B (^)', res: bitwise.xor },
                      { name: 'NOT A (~)', res: bitwise.notA },
                      { name: `左移 A << ${shiftAmount}`, res: bitwise.shl },
                      { name: `逻辑右移 A >>> ${shiftAmount}`, res: bitwise.shrLogical },
                      { name: `算术右移 A >> ${shiftAmount}`, res: bitwise.sarArithmetic },
                    ].map((row) => (
                      <tr key={row.name} className="bg-surface">
                        <td className="px-3 py-2 text-ink-soft">{row.name}</td>
                        <td className="px-3 py-2 font-semibold text-ink">{row.res.toString(10)}</td>
                        <td className="px-3 py-2 text-ink">
                          0x{formatBigIntInRadix(row.res, 16, true)}
                        </td>
                        <td className="px-3 py-2 text-ink-soft">
                          {formatBigIntInRadix(row.res, 2, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : subnetResult.ok ? (
          <>
            {/* IPv4 子网核心概览 */}
            <section className="surface-card rounded-[var(--radius-card)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Network size={16} strokeWidth={1.8} className="text-accent" />
                    <h2 className="font-mono text-xl font-semibold tracking-tight tabular-nums text-ink">
                      {subnetResult.subnet.cidr}
                    </h2>
                    <Badge
                      tone={
                        subnetResult.subnet.classification.scope === 'public' ? 'accent' : 'neutral'
                      }
                      dot
                    >
                      {subnetResult.subnet.classification.label}
                    </Badge>
                    <Badge tone="muted">{subnetResult.subnet.classification.ipClass} 类</Badge>
                  </div>
                  <p className="mt-1 text-[12px] text-ink-faint">
                    {subnetResult.subnet.classification.detail} · {subnetResult.subnet.hostRangeNote}
                  </p>
                </div>

                <Button
                  size="sm"
                  icon={copiedKey === 'cidr' ? <Check size={14} /> : <Copy size={14} />}
                  onClick={() => handleCopy('cidr', subnetResult.subnet.cidr)}
                >
                  {copiedKey === 'cidr' ? '已复制 CIDR' : '复制 CIDR'}
                </Button>
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[
                  { label: '网络地址', val: subnetResult.subnet.network },
                  { label: '广播地址', val: subnetResult.subnet.broadcast },
                  {
                    label: '可用主机范围',
                    val: `${subnetResult.subnet.firstHost} – ${subnetResult.subnet.lastHost}`,
                  },
                  {
                    label: '可用主机数',
                    val: subnetResult.subnet.usableHosts.toLocaleString('en-US'),
                  },
                  {
                    label: '总地址数',
                    val: subnetResult.subnet.totalAddresses.toLocaleString('en-US'),
                  },
                  { label: '子网掩码', val: subnetResult.subnet.mask },
                  { label: '通配符掩码 (Wildcard)', val: subnetResult.subnet.wildcard },
                  { label: 'IP 十六进制', val: subnetResult.subnet.ipHex },
                  {
                    label: 'IP 32位无符号整数',
                    val: String(subnetResult.subnet.ipInt),
                  },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-[var(--radius-control)] border border-line bg-elevated/60 px-3.5 py-2.5"
                  >
                    <dt className="text-[11px] text-ink-faint">{metric.label}</dt>
                    <dd className="mt-1 font-mono text-[13.5px] font-semibold tabular-nums text-ink break-all">
                      {metric.val}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* 32 位二进制对照表 */}
            <section className="surface-card rounded-[var(--radius-card)] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">32 位二进制对照</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  <span className="font-semibold text-accent">网络位 {prefix} bit</span> · 主机位{' '}
                  {32 - prefix} bit
                </span>
              </div>

              <div className="overflow-x-auto rounded-[var(--radius-control)] border border-line">
                <table className="w-full border-collapse text-left">
                  <tbody className="divide-y divide-line text-[12px]">
                    {[
                      { label: '输入 IP', dec: subnetResult.subnet.inputIp, bin: subnetResult.subnet.binary.ip },
                      { label: '子网掩码', dec: subnetResult.subnet.mask, bin: subnetResult.subnet.binary.mask },
                      { label: '通配符掩码', dec: subnetResult.subnet.wildcard, bin: subnetResult.subnet.binary.wildcard },
                      { label: '网络地址', dec: subnetResult.subnet.network, bin: subnetResult.subnet.binary.network },
                      { label: '广播地址', dec: subnetResult.subnet.broadcast, bin: subnetResult.subnet.binary.broadcast },
                    ].map((row) => (
                      <tr key={row.label} className="bg-surface">
                        <td className="whitespace-nowrap px-3 py-2 text-ink-soft">{row.label}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono tabular-nums text-ink">
                          {row.dec}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <BinaryPrefixSplit binaryDot={row.bin} prefix={prefix} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* IP 归属检测 */}
            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="subnet-check-ip"
                  className="text-[12.5px] font-semibold text-ink"
                >
                  网段归属校验
                </label>
                <input
                  id="subnet-check-ip"
                  type="text"
                  spellCheck={false}
                  value={checkIp}
                  onChange={(event) => setCheckIp(event.target.value)}
                  placeholder="输入待检测 IPv4 地址"
                  className="h-9 flex-1 min-w-44 rounded-[var(--radius-control)] border border-line bg-canvas px-3 font-mono text-[13px] tabular-nums text-ink outline-none focus:border-accent"
                />
                {ipCheckResult !== null && (
                  <Badge tone={ipCheckResult ? 'accent' : 'muted'} dot>
                    {ipCheckResult
                      ? `属于 ${subnetResult.subnet.cidr}`
                      : `不属于 ${subnetResult.subnet.cidr}`}
                  </Badge>
                )}
              </div>
            </section>
          </>
        ) : (
          <section className="surface-card rounded-[var(--radius-card)] p-8 text-center">
            <p className="text-sm font-medium text-ink">请输入合法的 IPv4 地址与掩码前缀（/0–/32）</p>
            <p className="mt-1 text-[12px] text-ink-faint">{subnetResult.error}</p>
          </section>
        )}
      </div>
    </ToolLayout>
  );
}
