import type { ToolMeta } from './types';

/** 权重阶梯：标题前缀 > 标题包含 > 关键词精确 > 关键词包含 > 描述包含 */
export const SEARCH_WEIGHTS = {
  titlePrefix: 100,
  titleContains: 80,
  keywordExact: 60,
  keywordContains: 40,
  descriptionContains: 20,
} as const;

const PINYIN_GROUPS: Record<string, string> = {
  b: '保版别备本',
  c: '词参处成查重出持测串',
  d: '贷单动导',
  e: '二',
  f: '房符复',
  g: '格工高',
  h: '化换画',
  j: '具计极检简件夹解记',
  k: '框卡口',
  l: '留廊量理蓝',
  m: '码美密',
  p: '片拍频批排',
  q: '器驱清',
  s: '摄水缩式算试损生视手设识数',
  t: '图调',
  w: '外维文无',
  x: '箱像相校线学询习',
  y: '影压音原与硬牙验忆印',
  z: '转质自字助支在',
};

const PINYIN_INITIALS = new Map<string, string>();
for (const [initial, chars] of Object.entries(PINYIN_GROUPS)) {
  for (const ch of chars) {
    PINYIN_INITIALS.set(ch, initial);
  }
}

/** 仅提取中文字符的拼音首字母，未收录的字安全忽略。 */
export function toPinyinInitials(text: string): string {
  let out = '';
  for (const ch of text) {
    const initial = PINYIN_INITIALS.get(ch);
    if (initial) out += initial;
  }
  return out;
}

const norm = (value: string): string => value.trim().toLowerCase();

function defaultRank(tool: ToolMeta): number {
  if (tool.featured) return 0;
  if ((tool.status ?? 'ready') === 'ready') return 1;
  return 2;
}

/** 空查询 / 同分时的稳定排序：精选 > 已就绪 > 规划中 > 注册顺序。 */
export function compareTools(a: ToolMeta, b: ToolMeta): number {
  const rank = defaultRank(a) - defaultRank(b);
  return rank !== 0 ? rank : 0;
}

function scoreTerm(term: string, tool: ToolMeta): number {
  const titles = [tool.name, tool.shortName].filter((v): v is string => Boolean(v)).map(norm);

  if (titles.some((title) => title.startsWith(term))) return SEARCH_WEIGHTS.titlePrefix;
  if (titles.some((title) => title.includes(term))) return SEARCH_WEIGHTS.titleContains;

  const keywords = tool.keywords.map(norm);
  if (keywords.includes(term)) return SEARCH_WEIGHTS.keywordExact;
  if (keywords.some((keyword) => keyword.includes(term))) return SEARCH_WEIGHTS.keywordContains;

  // id 与英文缩写同属关键词语义层。
  const id = norm(tool.id);
  if (id === term) return SEARCH_WEIGHTS.keywordExact;
  if (id.includes(term)) return SEARCH_WEIGHTS.keywordContains;

  // 动态拼音首字母：如 "sy" 命中 "水印"，即使未在 keywords 中显式登记。
  const initials = toPinyinInitials(`${tool.name} ${tool.keywords.join(' ')}`);
  if (initials === term) return SEARCH_WEIGHTS.keywordExact;
  if (initials.includes(term)) return SEARCH_WEIGHTS.keywordContains;

  if (norm(tool.description).includes(term)) return SEARCH_WEIGHTS.descriptionContains;
  return 0;
}

/** 单个词项对工具的相关度；所有词项都必须命中（AND 语义）。 */
export function scoreTool(terms: readonly string[], tool: ToolMeta): number {
  if (terms.length === 0) return 0;
  let total = 0;
  for (const term of terms) {
    const score = scoreTerm(term, tool);
    if (score === 0) return 0;
    total += score;
  }
  return total;
}

/**
 * 极速纯函数检索：支持中文、英文、缩写、关键词与拼音首字母。
 * 空查询返回默认排序（精选优先），多空格词项按 AND 匹配，按权重降序排列。
 */
export function searchTools(query: string, tools: readonly ToolMeta[]): ToolMeta[] {
  const indexed = tools.map((tool, index) => ({ tool, index }));
  const trimmed = query.trim();

  if (!trimmed) {
    return indexed
      .sort((a, b) => compareTools(a.tool, b.tool) || a.index - b.index)
      .map(({ tool }) => tool);
  }

  const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = indexed
    .map(({ tool, index }) => ({ tool, index, score: scoreTool(terms, tool) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || compareTools(a.tool, b.tool) || a.index - b.index);

  return scored.map(({ tool }) => tool);
}
