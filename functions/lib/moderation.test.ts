import { describe, expect, it } from 'vitest';
import {
  CONTENT_MAX_LENGTH,
  CONTENT_MIN_LENGTH,
  NICKNAME_MAX_LENGTH,
  SENSITIVE_CONTENT_REASON,
  countUrls,
  moderateContent,
  normalizeForModeration,
  sanitizeText,
} from './moderation';

describe('normalizeForModeration', () => {
  it('剥离零宽字符、控制字符并折叠空白与标点', () => {
    expect(normalizeForModeration('赌\u200B\u200C\u200D\uFEFF博')).toBe('赌博');
    expect(normalizeForModeration('赌\u0000\u0007 博！！')).toBe('赌博');
    expect(normalizeForModeration(' 赌\n\t博，。 ')).toBe('赌博');
  });

  it('NFKC 归一化全角字母、数字与符号', () => {
    expect(normalizeForModeration('ＪＡＶＡＳＣＲＩＰＴ：')).toBe('javascript');
    expect(normalizeForModeration('加Ｖ　信')).toBe('加v信');
    expect(normalizeForModeration('１２３ＡＢＣ')).toBe('123abc');
  });
});

describe('moderateContent 正常留言', () => {
  it('放行正常中文留言与链接（单条 1 个外链）', () => {
    expect(moderateContent('小枫', '这个工具很好用，许愿一个批量导出功能！')).toEqual({ ok: true });
    expect(
      moderateContent('访客', '文档在这里 https://example.com/docs 写得很清楚'),
    ).toEqual({ ok: true });
    expect(moderateContent('Cliff', 'Nice tool, thanks a lot!')).toEqual({ ok: true });
  });

  it('昵称与内容长度边界精确生效', () => {
    expect(moderateContent('a'.repeat(NICKNAME_MAX_LENGTH), '正常留言')).toEqual({ ok: true });
    expect(moderateContent('a'.repeat(NICKNAME_MAX_LENGTH + 1), '正常留言').ok).toBe(false);
    expect(moderateContent('', '正常留言').ok).toBe(false);
    expect(moderateContent('   ', '正常留言').ok).toBe(false);

    expect(moderateContent('访客', '好'.repeat(CONTENT_MIN_LENGTH))).toEqual({ ok: true });
    expect(moderateContent('访客', '好'.repeat(CONTENT_MIN_LENGTH - 1)).ok).toBe(false);
    expect(moderateContent('访客', '好'.repeat(CONTENT_MAX_LENGTH))).toEqual({ ok: true });
    expect(moderateContent('访客', '好'.repeat(CONTENT_MAX_LENGTH + 1)).ok).toBe(false);
  });
});

describe('moderateContent 内容安全拦截', () => {
  it('拦截常见违规敏感词并返回统一提示', () => {
    const cases = [
      ['访客', '这里可以赌博吗'],
      ['访客', '提供色情视频资源'],
      ['访客', '刷单兼职日赚千元'],
      ['访客', '出售冰毒枪支'],
      ['访客', '加微信领取福利'],
    ] as const;
    for (const [nickname, content] of cases) {
      const result = moderateContent(nickname, content);
      expect(result.ok, content).toBe(false);
      expect(result.reason).toBe(SENSITIVE_CONTENT_REASON);
    }
  });

  it('拦截零宽字符、全角空格与标点插字绕过', () => {
    const variants = ['赌\u200B博', '赌 博', '赌　博', '赌！博', '赌，博', '赌\n博', '赌*博'];
    for (const variant of variants) {
      const result = moderateContent('访客', variant);
      expect(result.ok, variant).toBe(false);
      expect(result.reason).toBe(SENSITIVE_CONTENT_REASON);
    }
  });

  it('昵称中的敏感词同样会被拦截', () => {
    expect(moderateContent('加微信', '你好呀').ok).toBe(false);
  });

  it('拦截 HTML / XSS 载荷', () => {
    const payloads = [
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '<svg onload=alert(1)>',
      'javascript:alert(1)',
      'java\u200Bscript:alert(1)',
      '<iframe src="https://evil.example"></iframe>',
      '"><img src=x onerror=alert(1)>',
      '${"<script>"}',
    ];
    for (const payload of payloads) {
      const result = moderateContent('访客', payload);
      expect(result.ok, payload).toBe(false);
    }
  });

  it('拦截单条留言中的多个 URL（刷屏 / 引流）', () => {
    expect(countUrls('https://a.example 和 https://b.example')).toBe(2);
    expect(countUrls('www.a.example www.b.example www.c.example')).toBe(3);
    expect(countUrls('没有任何链接')).toBe(0);
    expect(moderateContent('访客', 'https://a.example 和 https://b.example').ok).toBe(false);
    expect(moderateContent('访客', 'www.a.example www.b.example').ok).toBe(false);
    expect(moderateContent('访客', '只有 https://a.example 一个链接').ok).toBe(true);
  });
});

describe('sanitizeText', () => {
  it('去除首尾空白、零宽字符与控制字符，折叠异常连续换行', () => {
    expect(sanitizeText('  你好\u200B\r\n\r\n\r\n\r\n世界\u0000  ')).toBe('你好\n\n世界');
    expect(sanitizeText('a\t\tb')).toBe('a b');
    expect(sanitizeText('line1\nline2')).toBe('line1\nline2');
    expect(sanitizeText('')).toBe('');
  });
});
