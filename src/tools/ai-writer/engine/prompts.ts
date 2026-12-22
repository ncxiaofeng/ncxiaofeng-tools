/** AI 文本工坊 4 种模式、选项与提示词（纯函数，便于单测与复用）。 */

export type WriterMode = 'translate' | 'summary' | 'acrostic' | 'regex';

export interface WriterModeOption {
  value: WriterMode;
  label: string;
  description: string;
}

export const WRITER_MODES: readonly WriterModeOption[] = [
  {
    value: 'translate',
    label: '多语种翻译',
    description: '自动识别原文语言，翻译为指定目标语言并保留段落与格式。',
  },
  {
    value: 'summary',
    label: '长文核心摘要',
    description: '提炼长文的核心观点、关键数据与结论，支持要点 / 段落 / 提纲。',
  },
  {
    value: 'acrostic',
    label: '藏头诗与对联',
    description: '按关键词藏头创作古诗或对联，可附带主题与体裁要求。',
  },
  {
    value: 'regex',
    label: '正则生成',
    description: '用自然语言描述匹配需求，生成可直接使用的 JavaScript 正则表达式。',
  },
] as const;

export const TARGET_LANGUAGES: readonly string[] = [
  '英语',
  '简体中文',
  '繁体中文',
  '日语',
  '韩语',
  '法语',
  '德语',
  '西班牙语',
  '俄语',
  '葡萄牙语',
  '阿拉伯语',
] as const;

export type SummaryStyle = 'bullets' | 'paragraph' | 'outline';

export const SUMMARY_STYLES: readonly { value: SummaryStyle; label: string }[] = [
  { value: 'bullets', label: '核心要点' },
  { value: 'paragraph', label: '一段摘要' },
  { value: 'outline', label: '分层提纲' },
] as const;

export const SUMMARY_LANGUAGES: readonly string[] = ['跟随原文', '简体中文', 'English'] as const;

export type AcrosticStyle = 'poem7' | 'poem5' | 'couplet' | 'both';

export const ACROSTIC_STYLES: readonly { value: AcrosticStyle; label: string }[] = [
  { value: 'poem7', label: '七言藏头诗' },
  { value: 'poem5', label: '五言藏头诗' },
  { value: 'couplet', label: '藏头对联' },
  { value: 'both', label: '藏头诗 + 对联' },
] as const;

export interface WriterPromptInput {
  mode: WriterMode;
  sourceText: string;
  targetLanguage: string;
  summaryStyle: SummaryStyle;
  summaryLanguage: string;
  keyword: string;
  theme: string;
  acrosticStyle: AcrosticStyle;
  regexDescription: string;
  regexSample: string;
}

const SYSTEM_PROMPTS: Readonly<Record<WriterMode, string>> = {
  translate:
    '你是一名专业的多语种译者，熟悉中英文及多语种表达习惯。只输出译文，忠实原意，不添加原文与解释。',
  summary:
    '你是一名严谨的摘要编辑。只依据用户提供的原文提炼信息，不编造、不引入原文没有的数据或结论。',
  acrostic:
    '你是一名熟悉中国古典诗词与对联的创作者。作品需遵守藏头位置、字数、节奏与基本对仗要求，意境自然、不堆砌辞藻。',
  regex:
    '你是一名精通 JavaScript 正则表达式的工程师。正则需语法正确、转义准确、可直接用于 new RegExp。',
};

export function buildWriterSystemPrompt(mode: WriterMode): string {
  return SYSTEM_PROMPTS[mode];
}

function summaryStyleInstruction(style: SummaryStyle): string {
  if (style === 'paragraph') {
    return '用 1–2 段连贯文字概括（约 150–300 字），信息密度高、语言凝练。';
  }
  if (style === 'outline') {
    return '按「核心结论」「关键论据」「行动建议」三层输出，每层用简短段落或要点。';
  }
  return '用 3–7 条要点输出，每条以「- 」开头，每条不超过 40 字，优先保留数字、结论与专有名词。';
}

function acrosticStyleInstruction(style: AcrosticStyle): string {
  if (style === 'poem5') return '一首五言藏头诗（四句，每句五字）';
  if (style === 'couplet') return '一副藏头对联（上下联对仗，关键词逐字嵌入分句开头）';
  if (style === 'both') return '先写一首藏头诗（七言绝句），再写一副藏头对联';
  return '一首七言藏头诗（四句，每句七字）';
}

export function buildWriterUserPrompt(input: WriterPromptInput): string {
  if (input.mode === 'translate') {
    return [
      `请将以下文本翻译为${input.targetLanguage || '英语'}。`,
      '要求：',
      '1. 自动识别原文语言；准确传达原意、语气与逻辑关系，保留段落、列表、代码片段与专有名词；',
      '2. 只输出译文，不要添加原文、解释、标题或前后缀；',
      '3. 若原文已经是目标语言，则润色后输出；对无法确定的专有名词可保留原文。',
      '',
      '原文：',
      '"""',
      input.sourceText,
      '"""',
    ].join('\n');
  }

  if (input.mode === 'summary') {
    const language =
      input.summaryLanguage === '跟随原文'
        ? '与原文相同的语言'
        : input.summaryLanguage || '简体中文';
    return [
      '请对以下长文做核心摘要。',
      `输出风格：${summaryStyleInstruction(input.summaryStyle)}`,
      `输出语言：${language}。`,
      '要求：保留核心观点、关键数据与结论；忽略重复与无关信息；不编造原文没有的内容；只输出摘要正文，不要添加「摘要：」前缀。',
      '',
      '原文：',
      '"""',
      input.sourceText,
      '"""',
    ].join('\n');
  }

  if (input.mode === 'acrostic') {
    const keyword = input.keyword.trim();
    const theme = input.theme.trim() || '题材不限，积极自然即可';
    return [
      `请创作${acrosticStyleInstruction(input.acrosticStyle)}，藏头关键词为「${keyword}」。`,
      `主题或补充要求：${theme}。`,
      '要求：',
      '1. 关键词中的每一个字都必须按顺序出现在对应诗句（或对联分句）的开头，不得漏字、错序；',
      '2. 以关键词为准，不得替换关键词中的任何字；若关键词长于句数，可扩展句数或分成多段，仍须逐字依次藏头；',
      '3. 符合所选体裁的字数与基本格律节奏，押韵自然、对仗工整（对联需上下联字数一致、词性相对）；',
      '4. 若关键词超过两个字而体裁为对联，请写成含多个分句的长联，使每个分句首字依次对应关键词；',
      '5. 先输出作品，再用不超过 80 字简要说明藏头方式；不要输出多余寒暄。',
    ].join('\n');
  }

  const sample = input.regexSample.trim();
  return [
    '请根据以下自然语言需求生成一个可直接使用的 JavaScript 正则表达式。',
    '需求：',
    input.regexDescription,
    '',
    '测试文本（可为空）：',
    sample || '（未提供）',
    '',
    '输出格式：',
    '1. 第一行只输出形如 /pattern/flags 的正则字面量（JavaScript 语法，正确转义）；',
    '2. 随后用「说明：」给出不超过 100 字的解释，包括 flags 的含义与必要的边界假设；',
    '3. 若提供了测试文本，再附「匹配示例：」，列出 2–5 个匹配结果；没有匹配也要说明；',
    '4. 不要输出额外前言、寒暄或除第一行之外的其他代码块。',
    '注意：如果需求有歧义，请选择最稳妥的一种实现并在说明中写明假设；不要引入需要外部库的语法。',
  ].join('\n');
}

/** 前端输入校验：返回中文错误信息；通过时返回 null。 */
export function validateWriterInput(input: WriterPromptInput): string | null {
  if (input.mode === 'translate' || input.mode === 'summary') {
    if (!input.sourceText.trim()) {
      return input.mode === 'translate' ? '请输入或粘贴要翻译的文本。' : '请输入或粘贴需要摘要的长文。';
    }
    return null;
  }
  if (input.mode === 'acrostic') {
    const keyword = input.keyword.trim();
    if (!keyword) return '请输入藏头关键词（如姓名、节日或短句）。';
    if ([...keyword].length > 12) return '藏头关键词请控制在 12 个字以内。';
    return null;
  }
  if (!input.regexDescription.trim()) {
    return '请用自然语言描述你想要的匹配规则。';
  }
  return null;
}
