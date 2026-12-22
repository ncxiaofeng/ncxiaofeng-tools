/**
 * WP-11 内容安全核心（纯 TypeScript，不依赖 Cloudflare / DOM / Node 运行时，
 * 可在 Vitest 中脱离边缘环境直接单测）。
 *
 * 设计要点：
 * 1. normalizeForModeration 先做 NFKC 全半角归一化、剥离零宽与控制字符、
 *    去掉标点与空白，让「赌 博」「赌\u200B博」「賭博（全角）」等绕过手段在
 *    比对敏感词前被折叠成同一形态（注意：仅用于比对，不用于最终存储展示）。
 * 2. 任何 HTML / XSS 载荷直接拒绝，留言按纯文本渲染。
 * 3. 敏感词按主题分类，命中后统一返回规范要求的安全提示。
 * 4. 单条留言最多允许 1 个外链，防止刷屏与引流广告。
 */

export const SENSITIVE_CONTENT_REASON = '内容包含不适宜发布的信息，请调整后再试';

export const NICKNAME_MIN_LENGTH = 1;
export const NICKNAME_MAX_LENGTH = 20;
export const CONTENT_MIN_LENGTH = 2;
export const CONTENT_MAX_LENGTH = 300;

// 保留 \t / \n / \r 供后续折叠换行与 URL 检测使用，其余控制字符一律剥离。
const ZERO_WIDTH_OR_CONTROL =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u2060\uFEFF\u180E]/g;
const COMBINING_INVISIBLE = /[\u034F\u061C\u115F\u1160\u3164\uFFA0]/g;

/** 去掉零宽字符、控制字符，供展示前清理与敏感词比对共用。 */
function stripInvisible(text: string): string {
  return text.replace(ZERO_WIDTH_OR_CONTROL, '').replace(COMBINING_INVISIBLE, '');
}

/**
 * 归一化文本用于内容审核比对：
 * - NFKC：全角字母 / 数字 / 标点折叠为半角；
 * - 去掉零宽字符、控制字符；
 * - 去掉所有标点、符号与空白（含中文标点），让插字、插符号无效；
 * - 小写化。
 * 例：`赌 博！！！` / `赌\u200B博` / `ｊａｖａｓｃｒｉｐｔ：` 均会折叠。
 */
export function normalizeForModeration(text: string): string {
  const safe = typeof text === 'string' ? text : '';
  return stripInvisible(safe.normalize('NFKC'))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** 保留标点、空格的轻度归一化文本（用于 XSS / URL 检测）。 */
function normalizeLoose(text: string): string {
  const safe = typeof text === 'string' ? text : '';
  return stripInvisible(safe.normalize('NFKC'))
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .trim();
}

/** 以「字素」近似计数：CJK、英文字符按 1，常见 emoji 不因代理对重复计数。 */
function charLength(text: string): number {
  return Array.from(text).length;
}

const SENSITIVE_TERMS: readonly string[] = [
  // 政治违禁 / 极端敏感
  '法轮功', '法轮大法', '六四事件', '天安门事件', '颠覆国家政权', '煽动颠覆',
  '分裂国家', '台独', '藏独', '疆独', '港独', '东突厥斯坦', '反华', '反共',
  '暴力革命', '政治迫害', '游行示威', '暴动', '攻击政府', '推翻政府',
  // 色情低俗
  '色情', '黄色网站', '黄色视频', '成人视频', '黄色电影', '裸聊', '裸照', '约炮',
  '一夜情', '招嫖', '卖淫', '嫖娼', '援交', '包养', 'av女优', '做爱', '性交易',
  '幼女', '迷奸', '强奸', '乱伦', '成人网站', '福利姬',
  // 赌博诈骗
  '赌博', '博彩', '赌场', '六合彩', '时时彩', '网赌', '下注', '赌球', '百家乐',
  '老虎机', '彩票代购', '刷单', '刷信誉', '兼职日赚', '日赚千元', '躺赚',
  '稳赚不赔', '高回报', '投资返利', '杀猪盘', '电信诈骗', '网络诈骗', '洗钱',
  '套现', 'pos机套现', '贷款秒批', '无抵押贷款', '裸贷', '高利贷', '校园贷',
  '套路贷', '冒充客服', '冒充公检法', '钓鱼网站', '盗号', '木马病毒', '诈骗',
  // 违禁品 / 违法服务
  '毒品', '冰毒', '海洛因', '摇头丸', '大麻', '麻古', 'k粉', '枪支', '弹药',
  '仿真枪', '气枪', '迷药', '催情药', '听话水', '假证', '办证', '刻章',
  '代开发票', '虚开发票', '买卖身份证', '买卖个人信息', '人肉搜索', '开房记录',
  '黑客服务', '代考', '替考', '答案贩卖', '代孕', '器官买卖', '人口贩卖',
  // 恶意引流 / 广告刷屏
  '加微信', '加我微信', '微信号', '加qq', '加v', '加vx', 'vx号', '公众号引流',
  '扫码领取', '扫码进群', '免费领取', '点击领取', '私信我', '私聊我', '进群领',
  '兼职群', '刷单群', '返利群', '推广返佣', '代理加盟', '低价代购', '内部渠道',
  '一手货源', '引流推广', '大量出售', '低价出售', '高价回收',
];

const XSS_PATTERNS: readonly RegExp[] = [
  /<\s*\/?\s*script\b/i,
  /<\s*\/?\s*(?:iframe|frame|object|embed|applet|meta|link|style|base)\b/i,
  /<\s*(?:img|svg|video|audio|source|body|input|form|details|marquee)\b[^>]*\bon\w+\s*=/i,
  /<\s*[a-z][a-z0-9-]*\b[^>]*\bon[a-z]+\s*=/i,
  /\bjavascript\s*:/i,
  /\bvbscript\s*:/i,
  /\bdata\s*:\s*text\/html/i,
  /\bon(?:error|load|click|mouseover|mouseenter|focus|blur|submit|change|input|animationstart|toggle)\s*=/i,
  /\bdocument\s*\.\s*(?:cookie|write|domain)\b/i,
  /\bwindow\s*\.\s*(?:location|open)\b/i,
  /\beval\s*\(/i,
  /\bexpression\s*\(/i,
  /&#\s*x?[0-9a-f]+\s*;?/i,
];

const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"'，。！？；、）】》]+/gi;

export interface ModerationResult {
  ok: boolean;
  reason?: string;
}

/** 基础文本清理：剥离控制字符、折叠异常连续换行、裁剪首尾空白。 */
export function sanitizeText(text: string): string {
  const safe = typeof text === 'string' ? text : '';
  // 注意：仅审核比对时才做 NFKC；最终存储保留用户原始全角标点（如「！？」）。
  return stripInvisible(safe)
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** 统计单条文本内出现的外链数量（支持 `https://` 与 `www.` 前缀）。 */
export function countUrls(text: string): number {
  const matches = normalizeLoose(text).match(URL_PATTERN);
  return matches ? matches.length : 0;
}

/**
 * 审核昵称与留言内容。
 * 校验顺序：长度 → XSS → 外链刷屏 → 敏感词。
 * 注意：先按原始输入做长度校验（sanitize 后的长度不应放宽限制）。
 */
export function moderateContent(nickname: string, content: string): ModerationResult {
  const rawNickname = typeof nickname === 'string' ? nickname : '';
  const rawContent = typeof content === 'string' ? content : '';
  const cleanNickname = rawNickname.trim();
  const cleanContent = rawContent.trim();

  if (charLength(cleanNickname) < NICKNAME_MIN_LENGTH) {
    return { ok: false, reason: '请填写昵称（1–20 个字）' };
  }
  if (charLength(cleanNickname) > NICKNAME_MAX_LENGTH) {
    return { ok: false, reason: '昵称最多 20 个字' };
  }
  if (charLength(cleanContent) < CONTENT_MIN_LENGTH) {
    return { ok: false, reason: '留言至少需要 2 个字' };
  }
  if (charLength(cleanContent) > CONTENT_MAX_LENGTH) {
    return { ok: false, reason: '留言最多 300 个字' };
  }

  const loose = normalizeLoose(`${cleanNickname}\n${cleanContent}`);

  for (const pattern of XSS_PATTERNS) {
    if (pattern.test(loose)) {
      return { ok: false, reason: '内容包含不安全的 HTML 标签或脚本，请使用纯文本' };
    }
  }

  if (countUrls(loose) >= 2) {
    return { ok: false, reason: '请勿在留言中发布多个外链或引流广告' };
  }

  const compact = normalizeForModeration(`${cleanNickname}\n${cleanContent}`);
  for (const term of SENSITIVE_TERMS) {
    // 敏感词表本身都是中文/字母，直接做子串匹配；紧凑文本已去掉干扰符号。
    if (compact.includes(term.toLowerCase())) {
      return { ok: false, reason: SENSITIVE_CONTENT_REASON };
    }
  }

  return { ok: true };
}
