/** AI 识图的 3 种提取模式与提示词（纯函数，便于单测与复用）。 */

export type OcrMode = 'text' | 'table' | 'json';

export interface OcrModeOption {
  value: OcrMode;
  label: string;
  description: string;
}

export const OCR_MODES: readonly OcrModeOption[] = [
  {
    value: 'text',
    label: '纯文本 OCR',
    description: '按自然阅读顺序提取图片中的全部文字，保留段落与换行。',
  },
  {
    value: 'table',
    label: '表格转 Markdown',
    description: '识别表格行列并转换为 GitHub Flavored Markdown 表格。',
  },
  {
    value: 'json',
    label: '结构化 JSON',
    description: '提取标题、段落、列表、键值对与表格，输出可直接解析的 JSON。',
  },
] as const;

/** 识图工具接收的图片类型。 */
export const OCR_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif';

/** 图片过大时提示用户压缩（识图请求会把图片转成 base64，太大既慢又可能超限）。 */
export const MAX_OCR_IMAGE_BYTES = 20 * 1024 * 1024;

export const OCR_SYSTEM_PROMPT =
  '你是一名严谨的中文 OCR 与版面理解助手。你只依据图片中实际可见的内容作答，不臆造、不补全图片中不存在的文字；遇到不清晰的内容如实标注。';

/** 按模式生成用户提示词。 */
export function buildOcrPrompt(mode: OcrMode): string {
  if (mode === 'table') {
    return [
      '请识别这张图片中的全部表格，并转换为 GitHub Flavored Markdown 表格。',
      '要求：',
      '1. 准确保留原有行列结构、表头、单位、数字与符号；',
      '2. 合并单元格在对应位置重复其内容，无法确定的单元格留空并在表后简短说明；',
      '3. 若有多张表格，请分别输出，并在每张表前用「表 1」「表 2」等标注；',
      '4. 只输出 Markdown（表格与必要的简短说明），不要用代码块包裹，不要输出额外解释。',
      '若图片中没有可识别的表格，只输出：未识别到表格。',
    ].join('\n');
  }

  if (mode === 'json') {
    return [
      '请识别这张图片中的文字与版面信息，并输出一个严格合法的 JSON 对象。',
      '只输出 JSON 本身：不要使用 Markdown 代码块，不要添加任何解释文字。',
      'JSON 结构约定如下（不存在的字段可省略）：',
      '{',
      '  "documentType": "截图|文档|票据|表格|其他",',
      '  "title": "文档标题（若有）",',
      '  "language": "主要语言（如 中文、英文）",',
      '  "blocks": [',
      '    { "type": "heading", "text": "标题文字" },',
      '    { "type": "paragraph", "text": "段落文字" },',
      '    { "type": "list", "items": ["条目一", "条目二"] },',
      '    { "type": "keyValue", "pairs": [{ "key": "字段名", "value": "字段值" }] },',
      '    { "type": "table", "headers": ["列一", "列二"], "rows": [["值一", "值二"]] }',
      '  ],',
      '  "tables": [',
      '    { "caption": "表名（若有）", "headers": ["列一"], "rows": [["值一"]] }',
      '  ]',
      '}',
      '要求：',
      '1. 金额、日期、编号、型号等关键信息必须逐字符准确；',
      '2. 不要臆造图片中不存在的信息，无法辨认的文字用 [?] 表示；',
      '3. 输出必须能被 JSON.parse 直接解析，字符串中的双引号与换行需正确转义。',
      '若图片中没有可识别文字，输出 {"documentType":"其他","blocks":[]}。',
    ].join('\n');
  }

  return [
    '请完整识别这张图片中所有可见的文字，并输出纯文本。',
    '要求：',
    '1. 按从左到右、从上到下的自然阅读顺序输出，保留段落、列表与换行；',
    '2. 表格区域按行依次输出（无需转成 Markdown）；',
    '3. 只输出识别结果，不要添加标题、解释、序号或 Markdown 代码块；',
    '4. 无法辨认的文字用 [?] 标注；',
    '5. 如果图片中没有可识别文字，只输出：(未识别到文字)。',
  ].join('\n');
}
