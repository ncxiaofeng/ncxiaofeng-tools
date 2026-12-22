export type RelationKey = '父' | '母' | '兄' | '弟' | '姐' | '妹' | '夫' | '妻' | '子' | '女';

export const RELATION_KEYS: readonly RelationKey[] = [
  '父',
  '母',
  '兄',
  '弟',
  '姐',
  '妹',
  '夫',
  '妻',
  '子',
  '女',
] as const;

export interface KinshipResult {
  title: string;
  description: string;
  gender: 'male' | 'female' | 'unknown';
}

type Gender = KinshipResult['gender'];
type SelfGender = 'male' | 'female';

interface Entry {
  title: string;
  gender: Gender;
}

/** 单步关系的字面称呼，用于兜底时逐级拼接。 */
const STEP_TITLE: Record<RelationKey, string> = {
  父: '爸爸',
  母: '妈妈',
  兄: '哥哥',
  弟: '弟弟',
  姐: '姐姐',
  妹: '妹妹',
  夫: '丈夫',
  妻: '妻子',
  子: '儿子',
  女: '女儿',
};

const STEP_GENDER: Record<RelationKey, Gender> = {
  父: 'male',
  母: 'female',
  兄: 'male',
  弟: 'male',
  姐: 'female',
  妹: 'female',
  夫: 'male',
  妻: 'female',
  子: 'male',
  女: 'female',
};

/** 常见多步关系：我称呼 TA。键为关系链的单字拼接。 */
const FORWARD: Readonly<Record<string, Entry>> = {
  父父: { title: '爷爷', gender: 'male' },
  父母: { title: '奶奶', gender: 'female' },
  母父: { title: '外公', gender: 'male' },
  母母: { title: '外婆', gender: 'female' },
  父兄: { title: '伯父', gender: 'male' },
  父弟: { title: '叔叔', gender: 'male' },
  父姐: { title: '姑妈', gender: 'female' },
  父妹: { title: '姑妈', gender: 'female' },
  母兄: { title: '舅舅', gender: 'male' },
  母弟: { title: '舅舅', gender: 'male' },
  母姐: { title: '姨妈', gender: 'female' },
  母妹: { title: '姨妈', gender: 'female' },
  兄子: { title: '侄子', gender: 'male' },
  弟子: { title: '侄子', gender: 'male' },
  姐子: { title: '外甥', gender: 'male' },
  妹子: { title: '外甥', gender: 'male' },
  兄女: { title: '侄女', gender: 'female' },
  姐女: { title: '外甥女', gender: 'female' },
  妻母: { title: '岳母', gender: 'female' },
  // 需求中「妻子→岳母」为同义写法，同时保留字面映射以兼容直接按链输入。
  妻子: { title: '岳母', gender: 'female' },
  妻父: { title: '岳父', gender: 'male' },
  夫父: { title: '公公', gender: 'male' },
  夫母: { title: '婆婆', gender: 'female' },
  父子: { title: '孙子', gender: 'male' },
  父女: { title: '孙女', gender: 'female' },
  女子: { title: '外孙', gender: 'male' },
  女女: { title: '外孙女', gender: 'female' },
  父父父: { title: '曾祖父', gender: 'male' },
  父父母: { title: '曾祖母', gender: 'female' },
};

function readableChain(chain: readonly RelationKey[]): string {
  return chain.map((key) => STEP_TITLE[key]).join('的');
}

function genderLabel(gender: Gender): string {
  if (gender === 'male') return '男性';
  if (gender === 'female') return '女性';
  return '不确定';
}

/** 我称呼 TA：从自己出发沿关系链逐级推导。 */
export function resolveKinship(
  chain: readonly RelationKey[],
  selfGender: SelfGender = 'male',
): KinshipResult {
  if (chain.length === 0) {
    return {
      title: '自己',
      description: '关系链为空，指你自己。',
      gender: selfGender,
    };
  }

  const readable = readableChain(chain);
  const exact = FORWARD[chain.join('')];
  if (exact) {
    return {
      title: exact.title,
      description: `你称呼对方为「${exact.title}」，关系链：${readable}（对方为${genderLabel(exact.gender)}）。`,
      gender: exact.gender,
    };
  }

  const last = chain[chain.length - 1]!;
  return {
    title: readable,
    description: `「${readable}」属于较少见的亲属关系，按关系链逐级称呼，各地叫法可能不同（对方为${genderLabel(STEP_GENDER[last])}）。`,
    gender: STEP_GENDER[last],
  };
}

/** TA 称呼我：结果描述的是「我」在这段关系中的身份。 */
export function reverseKinship(
  chain: readonly RelationKey[],
  selfGender: SelfGender = 'male',
): KinshipResult {
  if (chain.length === 0) {
    return {
      title: '自己',
      description: '关系链为空，TA 就是你本人。',
      gender: selfGender,
    };
  }

  const readable = readableChain(chain);
  const key = chain.join('');
  let title: string | undefined;

  if (key === '父' || key === '母') {
    title = selfGender === 'male' ? '儿子' : '女儿';
  } else if (key === '子' || key === '女') {
    title = selfGender === 'male' ? '爸爸' : '妈妈';
  } else if (key === '兄' || key === '姐') {
    title = selfGender === 'male' ? '弟弟' : '妹妹';
  } else if (key === '弟' || key === '妹') {
    title = selfGender === 'male' ? '哥哥' : '姐姐';
  } else if (key === '妻') {
    title = selfGender === 'male' ? '丈夫' : '妻子';
  } else if (key === '夫') {
    title = selfGender === 'female' ? '妻子' : '丈夫';
  } else if (key === '父父' || key === '父母') {
    title = selfGender === 'male' ? '孙子' : '孙女';
  } else if (key === '母父' || key === '母母') {
    title = selfGender === 'male' ? '外孙' : '外孙女';
  }

  if (title) {
    return {
      title,
      description: `对方称呼你为「${title}」，你在此关系中为${genderLabel(selfGender)}。`,
      gender: selfGender,
    };
  }

  return {
    title: '晚辈/亲戚',
    description: `「${readable}」是一条较少见的关系链，TA 通常按家庭习惯称呼你为晚辈或亲戚（你为${genderLabel(selfGender)}）。`,
    gender: selfGender,
  };
}
