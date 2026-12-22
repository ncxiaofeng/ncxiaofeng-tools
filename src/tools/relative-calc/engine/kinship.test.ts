import { describe, expect, it } from 'vitest';
import {
  RELATION_KEYS,
  resolveKinship,
  reverseKinship,
  type KinshipResult,
  type RelationKey,
} from './kinship';

function toChain(text: string): RelationKey[] {
  return text.split('') as RelationKey[];
}

describe('relative-calc 亲戚称呼引擎', () => {
  it('导出全部 10 个关系键且顺序固定', () => {
    expect(RELATION_KEYS).toEqual(['父', '母', '兄', '弟', '姐', '妹', '夫', '妻', '子', '女']);
  });

  const singleCases: Array<[string, string]> = [
    ['父', '爸爸'],
    ['母', '妈妈'],
    ['兄', '哥哥'],
    ['弟', '弟弟'],
    ['姐', '姐姐'],
    ['妹', '妹妹'],
    ['夫', '丈夫'],
    ['妻', '妻子'],
    ['子', '儿子'],
    ['女', '女儿'],
  ];

  it.each(singleCases)('单步关系 %s 称呼为 %s', (input, expected) => {
    expect(resolveKinship(toChain(input)).title).toBe(expected);
  });

  const grandparentCases: Array<[string, string]> = [
    ['父父', '爷爷'],
    ['父母', '奶奶'],
    ['母父', '外公'],
    ['母母', '外婆'],
  ];

  it.each(grandparentCases)('祖辈链 %s 称呼为 %s', (input, expected) => {
    expect(resolveKinship(toChain(input)).title).toBe(expected);
  });

  const parentSiblingCases: Array<[string, string]> = [
    ['父兄', '伯父'],
    ['父弟', '叔叔'],
    ['父姐', '姑妈'],
    ['父妹', '姑妈'],
    ['母兄', '舅舅'],
    ['母弟', '舅舅'],
    ['母姐', '姨妈'],
    ['母妹', '姨妈'],
  ];

  it.each(parentSiblingCases)('父母兄弟姐妹链 %s 称呼为 %s', (input, expected) => {
    expect(resolveKinship(toChain(input)).title).toBe(expected);
  });

  const siblingChildCases: Array<[string, string]> = [
    ['兄子', '侄子'],
    ['弟子', '侄子'],
    ['姐子', '外甥'],
    ['妹子', '外甥'],
    ['兄女', '侄女'],
    ['姐女', '外甥女'],
  ];

  it.each(siblingChildCases)('兄弟姐妹子女链 %s 称呼为 %s', (input, expected) => {
    expect(resolveKinship(toChain(input)).title).toBe(expected);
  });

  const inLawCases: Array<[string, string]> = [
    ['妻子', '岳母'],
    ['妻母', '岳母'],
    ['妻父', '岳父'],
    ['夫父', '公公'],
    ['夫母', '婆婆'],
  ];

  it.each(inLawCases)('配偶父母链 %s 称呼为 %s', (input, expected) => {
    expect(resolveKinship(toChain(input)).title).toBe(expected);
  });

  const descendantCases: Array<[string, string]> = [
    ['父子', '孙子'],
    ['父女', '孙女'],
    ['女子', '外孙'],
    ['女女', '外孙女'],
  ];

  it.each(descendantCases)('孙辈链 %s 称呼为 %s', (input, expected) => {
    expect(resolveKinship(toChain(input)).title).toBe(expected);
  });

  it('曾祖辈链映射准确', () => {
    expect(resolveKinship(toChain('父父父')).title).toBe('曾祖父');
    expect(resolveKinship(toChain('父父母')).title).toBe('曾祖母');
  });

  it('性别反映最终人物且可推断', () => {
    const expectations: Array<[string, KinshipResult['gender']]> = [
      ['父', 'male'],
      ['母', 'female'],
      ['父父', 'male'],
      ['父母', 'female'],
      ['父姐', 'female'],
    ];
    for (const [input, gender] of expectations) {
      expect(resolveKinship(toChain(input)).gender).toBe(gender);
    }
    // 兜底链根据最后一步推断性别。
    expect(resolveKinship(toChain('父父父父')).gender).toBe('male');
    expect(resolveKinship(toChain('父父父母')).gender).toBe('female');
  });

  it('空链返回自己且性别跟随自身', () => {
    const male = resolveKinship([]);
    const female = resolveKinship([], 'female');
    expect(male.title).toBe('自己');
    expect(female.title).toBe('自己');
    expect(male.gender).toBe('male');
    expect(female.gender).toBe('female');
  });

  it('少见长链按关系逐级拼接并给出说明', () => {
    const result = resolveKinship(toChain('父父父父'));
    expect(result.title).toBe('爸爸的爸爸的爸爸的爸爸');
    expect(result.description).toContain('较少见');
    expect(result.title.split('的')).toHaveLength(4);
  });

  it('反向称呼：父母辈对自身的称呼随性别变化', () => {
    expect(reverseKinship(toChain('父')).title).toBe('儿子');
    expect(reverseKinship(toChain('父'), 'female').title).toBe('女儿');
    expect(reverseKinship(toChain('母')).title).toBe('儿子');
    expect(reverseKinship(toChain('母'), 'female').title).toBe('女儿');
  });

  it('反向称呼：子女辈对自身的称呼随性别变化', () => {
    expect(reverseKinship(toChain('子')).title).toBe('爸爸');
    expect(reverseKinship(toChain('子'), 'female').title).toBe('妈妈');
    expect(reverseKinship(toChain('女')).title).toBe('爸爸');
    expect(reverseKinship(toChain('女'), 'female').title).toBe('妈妈');
  });

  it('反向称呼：兄弟姐妹随性别变化', () => {
    expect(reverseKinship(toChain('兄')).title).toBe('弟弟');
    expect(reverseKinship(toChain('兄'), 'female').title).toBe('妹妹');
    expect(reverseKinship(toChain('弟')).title).toBe('哥哥');
    expect(reverseKinship(toChain('弟'), 'female').title).toBe('姐姐');
    expect(reverseKinship(toChain('姐')).title).toBe('弟弟');
    expect(reverseKinship(toChain('姐'), 'female').title).toBe('妹妹');
    expect(reverseKinship(toChain('妹')).title).toBe('哥哥');
    expect(reverseKinship(toChain('妹'), 'female').title).toBe('姐姐');
  });

  it('反向称呼：祖辈与配偶的称呼', () => {
    expect(reverseKinship(toChain('父父')).title).toBe('孙子');
    expect(reverseKinship(toChain('父父'), 'female').title).toBe('孙女');
    expect(reverseKinship(toChain('父母')).title).toBe('孙子');
    expect(reverseKinship(toChain('母父'), 'female').title).toBe('外孙女');
    expect(reverseKinship(toChain('妻')).title).toBe('丈夫');
    expect(reverseKinship(toChain('夫'), 'female').title).toBe('妻子');
  });

  it('反向称呼结果携带自身性别', () => {
    expect(reverseKinship(toChain('父')).gender).toBe('male');
    const female = reverseKinship(toChain('父'), 'female');
    expect(female.gender).toBe('female');
    expect(female.description).toContain('女性');
  });

  it('反向称呼少见链给出可读兜底', () => {
    const result = reverseKinship(toChain('父父父'));
    expect(result.title).toBe('晚辈/亲戚');
    expect(result.description).toContain('爸爸的爸爸的爸爸');
    expect(result.description).toContain('较少见');
    expect(result.gender).toBe('male');
  });

  it('反向空链返回自己', () => {
    expect(reverseKinship([]).title).toBe('自己');
    expect(reverseKinship([], 'female').gender).toBe('female');
  });
});
