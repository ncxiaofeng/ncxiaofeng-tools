/**
 * 中国大陆 31 个省级行政区车牌代码归属地离线数据。
 * 直辖市使用 A–Z（去除易混淆的 I/O）覆盖其全部发牌字母；其他省份内置主要城市代码。
 */

export interface PlateCity {
  code: string;
  city: string;
}

export interface ProvincePlate {
  name: string;
  abbreviation: string;
  aliases: readonly string[];
  codes: readonly PlateCity[];
}

export interface PlateEntry {
  /** 完整车牌代码，如 赣A */
  code: string;
  abbr: string;
  letter: string;
  /** 省级行政区全称 */
  province: string;
  /** 归属地（市/州/地区或直辖市） */
  city: string;
}

const MUNICIPALITY_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split('');

const municipalityCodes = (city: string): PlateCity[] =>
  MUNICIPALITY_LETTERS.map((code) => ({ code, city }));

const codes = (...entries: readonly [string, string][]): PlateCity[] =>
  entries.map(([code, city]) => ({ code, city }));

export const PROVINCES: readonly ProvincePlate[] = [
  {
    name: '北京市',
    abbreviation: '京',
    aliases: ['北京'],
    codes: municipalityCodes('北京市'),
  },
  {
    name: '天津市',
    abbreviation: '津',
    aliases: ['天津'],
    codes: municipalityCodes('天津市'),
  },
  {
    name: '河北省',
    abbreviation: '冀',
    aliases: ['河北'],
    codes: codes(
      ['A', '石家庄市'],
      ['B', '唐山市'],
      ['C', '秦皇岛市'],
      ['D', '邯郸市'],
      ['E', '邢台市'],
      ['F', '保定市'],
      ['G', '张家口市'],
      ['H', '承德市'],
      ['J', '沧州市'],
      ['R', '廊坊市'],
      ['T', '衡水市'],
    ),
  },
  {
    name: '山西省',
    abbreviation: '晋',
    aliases: ['山西'],
    codes: codes(
      ['A', '太原市'],
      ['B', '大同市'],
      ['C', '阳泉市'],
      ['D', '长治市'],
      ['E', '晋城市'],
      ['F', '朔州市'],
      ['G', '晋中市'],
      ['H', '运城市'],
      ['J', '忻州市'],
      ['K', '临汾市'],
      ['L', '吕梁市'],
    ),
  },
  {
    name: '内蒙古自治区',
    abbreviation: '蒙',
    aliases: ['内蒙古'],
    codes: codes(
      ['A', '呼和浩特市'],
      ['B', '包头市'],
      ['C', '乌海市'],
      ['D', '赤峰市'],
      ['E', '呼伦贝尔市'],
      ['F', '兴安盟'],
      ['G', '通辽市'],
      ['H', '锡林郭勒盟'],
      ['J', '乌兰察布市'],
      ['K', '鄂尔多斯市'],
      ['L', '巴彦淖尔市'],
      ['M', '阿拉善盟'],
    ),
  },
  {
    name: '辽宁省',
    abbreviation: '辽',
    aliases: ['辽宁'],
    codes: codes(
      ['A', '沈阳市'],
      ['B', '大连市'],
      ['C', '鞍山市'],
      ['D', '抚顺市'],
      ['E', '本溪市'],
      ['F', '丹东市'],
      ['G', '锦州市'],
      ['H', '营口市'],
      ['J', '阜新市'],
      ['K', '辽阳市'],
      ['L', '盘锦市'],
      ['M', '铁岭市'],
      ['N', '朝阳市'],
      ['P', '葫芦岛市'],
    ),
  },
  {
    name: '吉林省',
    abbreviation: '吉',
    aliases: ['吉林'],
    codes: codes(
      ['A', '长春市'],
      ['B', '吉林市'],
      ['C', '四平市'],
      ['D', '辽源市'],
      ['E', '通化市'],
      ['F', '白山市'],
      ['G', '松原市'],
      ['H', '白城市'],
      ['J', '延边朝鲜族自治州'],
    ),
  },
  {
    name: '黑龙江省',
    abbreviation: '黑',
    aliases: ['黑龙江'],
    codes: codes(
      ['A', '哈尔滨市'],
      ['B', '齐齐哈尔市'],
      ['C', '牡丹江市'],
      ['D', '佳木斯市'],
      ['E', '大庆市'],
      ['F', '伊春市'],
      ['G', '鸡西市'],
      ['H', '鹤岗市'],
      ['J', '双鸭山市'],
      ['K', '七台河市'],
      ['L', '绥化市'],
      ['M', '黑河市'],
      ['N', '大兴安岭地区'],
      ['P', '黑龙江省农垦总局'],
    ),
  },
  {
    name: '上海市',
    abbreviation: '沪',
    aliases: ['上海'],
    codes: municipalityCodes('上海市'),
  },
  {
    name: '江苏省',
    abbreviation: '苏',
    aliases: ['江苏'],
    codes: codes(
      ['A', '南京市'],
      ['B', '无锡市'],
      ['C', '徐州市'],
      ['D', '常州市'],
      ['E', '苏州市'],
      ['F', '南通市'],
      ['G', '连云港市'],
      ['H', '淮安市'],
      ['J', '盐城市'],
      ['K', '扬州市'],
      ['L', '镇江市'],
      ['M', '泰州市'],
      ['N', '宿迁市'],
    ),
  },
  {
    name: '浙江省',
    abbreviation: '浙',
    aliases: ['浙江'],
    codes: codes(
      ['A', '杭州市'],
      ['B', '宁波市'],
      ['C', '温州市'],
      ['D', '绍兴市'],
      ['E', '湖州市'],
      ['F', '嘉兴市'],
      ['G', '金华市'],
      ['H', '衢州市'],
      ['J', '台州市'],
      ['K', '丽水市'],
      ['L', '舟山市'],
    ),
  },
  {
    name: '安徽省',
    abbreviation: '皖',
    aliases: ['安徽'],
    codes: codes(
      ['A', '合肥市'],
      ['B', '芜湖市'],
      ['C', '蚌埠市'],
      ['D', '淮南市'],
      ['E', '马鞍山市'],
      ['F', '淮北市'],
      ['G', '铜陵市'],
      ['H', '安庆市'],
      ['J', '黄山市'],
      ['K', '阜阳市'],
      ['L', '宿州市'],
      ['M', '滁州市'],
      ['N', '六安市'],
      ['P', '宣城市'],
      ['R', '池州市'],
      ['S', '亳州市'],
    ),
  },
  {
    name: '福建省',
    abbreviation: '闽',
    aliases: ['福建'],
    codes: codes(
      ['A', '福州市'],
      ['B', '莆田市'],
      ['C', '泉州市'],
      ['D', '厦门市'],
      ['E', '漳州市'],
      ['F', '龙岩市'],
      ['G', '三明市'],
      ['H', '南平市'],
      ['J', '宁德市'],
    ),
  },
  {
    name: '江西省',
    abbreviation: '赣',
    aliases: ['江西'],
    codes: codes(
      ['A', '南昌市'],
      ['B', '赣州市'],
      ['C', '宜春市'],
      ['D', '吉安市'],
      ['E', '上饶市'],
      ['F', '抚州市'],
      ['G', '九江市'],
      ['H', '景德镇市'],
      ['J', '萍乡市'],
      ['K', '新余市'],
      ['L', '鹰潭市'],
    ),
  },
  {
    name: '山东省',
    abbreviation: '鲁',
    aliases: ['山东'],
    codes: codes(
      ['A', '济南市'],
      ['B', '青岛市'],
      ['C', '淄博市'],
      ['D', '枣庄市'],
      ['E', '东营市'],
      ['F', '烟台市'],
      ['G', '潍坊市'],
      ['H', '济宁市'],
      ['J', '泰安市'],
      ['K', '威海市'],
      ['L', '日照市'],
      ['M', '滨州市'],
      ['N', '德州市'],
      ['P', '聊城市'],
      ['Q', '临沂市'],
      ['R', '菏泽市'],
      ['S', '莱芜市（现济南市莱芜区）'],
      ['U', '青岛市'],
      ['V', '潍坊市'],
      ['Y', '烟台市'],
    ),
  },
  {
    name: '河南省',
    abbreviation: '豫',
    aliases: ['河南'],
    codes: codes(
      ['A', '郑州市'],
      ['B', '开封市'],
      ['C', '洛阳市'],
      ['D', '平顶山市'],
      ['E', '安阳市'],
      ['F', '鹤壁市'],
      ['G', '新乡市'],
      ['H', '焦作市'],
      ['J', '濮阳市'],
      ['K', '许昌市'],
      ['L', '漯河市'],
      ['M', '三门峡市'],
      ['N', '商丘市'],
      ['P', '周口市'],
      ['Q', '驻马店市'],
      ['R', '南阳市'],
      ['S', '信阳市'],
      ['U', '济源市'],
    ),
  },
  {
    name: '湖北省',
    abbreviation: '鄂',
    aliases: ['湖北'],
    codes: codes(
      ['A', '武汉市'],
      ['B', '黄石市'],
      ['C', '十堰市'],
      ['D', '荆州市'],
      ['E', '宜昌市'],
      ['F', '襄阳市'],
      ['G', '鄂州市'],
      ['H', '荆门市'],
      ['J', '黄冈市'],
      ['K', '孝感市'],
      ['L', '咸宁市'],
      ['M', '随州市'],
      ['N', '恩施土家族苗族自治州'],
      ['P', '仙桃市'],
      ['Q', '潜江市'],
      ['R', '天门市'],
      ['S', '神农架林区'],
    ),
  },
  {
    name: '湖南省',
    abbreviation: '湘',
    aliases: ['湖南'],
    codes: codes(
      ['A', '长沙市'],
      ['B', '株洲市'],
      ['C', '湘潭市'],
      ['D', '衡阳市'],
      ['E', '邵阳市'],
      ['F', '岳阳市'],
      ['G', '常德市'],
      ['H', '张家界市'],
      ['J', '益阳市'],
      ['K', '郴州市'],
      ['L', '永州市'],
      ['M', '怀化市'],
      ['N', '娄底市'],
      ['U', '湘西土家族苗族自治州'],
    ),
  },
  {
    name: '广东省',
    abbreviation: '粤',
    aliases: ['广东'],
    codes: codes(
      ['A', '广州市'],
      ['B', '深圳市'],
      ['C', '珠海市'],
      ['D', '汕头市'],
      ['E', '佛山市'],
      ['F', '韶关市'],
      ['G', '湛江市'],
      ['H', '肇庆市'],
      ['J', '江门市'],
      ['K', '茂名市'],
      ['L', '惠州市'],
      ['M', '梅州市'],
      ['N', '汕尾市'],
      ['P', '河源市'],
      ['Q', '阳江市'],
      ['R', '清远市'],
      ['S', '东莞市'],
      ['T', '中山市'],
      ['U', '潮州市'],
      ['V', '揭阳市'],
      ['W', '云浮市'],
      ['X', '佛山市顺德区'],
      ['Y', '佛山市南海区'],
      ['Z', '港澳入出境车辆'],
    ),
  },
  {
    name: '广西壮族自治区',
    abbreviation: '桂',
    aliases: ['广西'],
    codes: codes(
      ['A', '南宁市'],
      ['B', '柳州市'],
      ['C', '桂林市'],
      ['D', '梧州市'],
      ['E', '北海市'],
      ['F', '崇左市'],
      ['G', '来宾市'],
      ['H', '钦州市'],
      ['J', '贵港市'],
      ['K', '玉林市'],
      ['L', '百色市'],
      ['M', '贺州市'],
      ['N', '河池市'],
      ['P', '防城港市'],
    ),
  },
  {
    name: '海南省',
    abbreviation: '琼',
    aliases: ['海南'],
    codes: codes(
      ['A', '海口市'],
      ['B', '三亚市'],
      ['C', '琼海市'],
      ['D', '儋州市'],
      ['E', '洋浦经济开发区'],
      ['F', '三沙市'],
    ),
  },
  {
    name: '重庆市',
    abbreviation: '渝',
    aliases: ['重庆'],
    codes: codes(
      ['A', '重庆市主城区'],
      ['B', '重庆市万州 / 涪陵 / 黔江等'],
      ['C', '重庆市永川 / 合川 / 江津等'],
      ['D', '重庆市主城区'],
      ['E', '重庆市'],
      ['F', '重庆市万州区'],
      ['G', '重庆市涪陵区'],
      ['H', '重庆市黔江区'],
    ),
  },
  {
    name: '四川省',
    abbreviation: '川',
    aliases: ['四川', '蜀'],
    codes: codes(
      ['A', '成都市'],
      ['B', '绵阳市'],
      ['C', '自贡市'],
      ['D', '攀枝花市'],
      ['E', '泸州市'],
      ['F', '德阳市'],
      ['G', '广元市'],
      ['H', '遂宁市'],
      ['J', '内江市'],
      ['K', '乐山市'],
      ['L', '南充市'],
      ['M', '眉山市'],
      ['Q', '宜宾市'],
      ['R', '广安市'],
      ['S', '达州市'],
      ['T', '雅安市'],
      ['U', '阿坝藏族羌族自治州'],
      ['V', '甘孜藏族自治州'],
      ['W', '凉山彝族自治州'],
      ['X', '巴中市'],
      ['Y', '资阳市'],
      ['Z', '眉山市'],
    ),
  },
  {
    name: '贵州省',
    abbreviation: '贵',
    aliases: ['贵州', '黔'],
    codes: codes(
      ['A', '贵阳市'],
      ['B', '六盘水市'],
      ['C', '遵义市'],
      ['D', '铜仁市'],
      ['E', '黔西南布依族苗族自治州'],
      ['F', '毕节市'],
      ['G', '黔东南苗族侗族自治州'],
      ['H', '黔南布依族苗族自治州'],
      ['J', '安顺市'],
    ),
  },
  {
    name: '云南省',
    abbreviation: '云',
    aliases: ['云南', '滇'],
    codes: codes(
      ['A', '昆明市'],
      ['B', '昆明市东川区'],
      ['C', '昭通市'],
      ['D', '曲靖市'],
      ['E', '楚雄彝族自治州'],
      ['F', '玉溪市'],
      ['G', '红河哈尼族彝族自治州'],
      ['H', '文山壮族苗族自治州'],
      ['J', '普洱市'],
      ['K', '西双版纳傣族自治州'],
      ['L', '大理白族自治州'],
      ['M', '保山市'],
      ['N', '德宏傣族景颇族自治州'],
      ['P', '丽江市'],
      ['Q', '怒江傈僳族自治州'],
      ['R', '迪庆藏族自治州'],
      ['S', '临沧市'],
    ),
  },
  {
    name: '西藏自治区',
    abbreviation: '藏',
    aliases: ['西藏'],
    codes: codes(
      ['A', '拉萨市'],
      ['B', '昌都市'],
      ['C', '山南市'],
      ['D', '日喀则市'],
      ['E', '那曲市'],
      ['F', '阿里地区'],
      ['G', '林芝市'],
    ),
  },
  {
    name: '陕西省',
    abbreviation: '陕',
    aliases: ['陕西', '秦'],
    codes: codes(
      ['A', '西安市'],
      ['B', '铜川市'],
      ['C', '宝鸡市'],
      ['D', '咸阳市'],
      ['E', '渭南市'],
      ['F', '汉中市'],
      ['G', '安康市'],
      ['H', '商洛市'],
      ['J', '延安市'],
      ['K', '榆林市'],
      ['V', '杨凌农业高新技术产业示范区'],
    ),
  },
  {
    name: '甘肃省',
    abbreviation: '甘',
    aliases: ['甘肃', '陇'],
    codes: codes(
      ['A', '兰州市'],
      ['B', '嘉峪关市'],
      ['C', '金昌市'],
      ['D', '白银市'],
      ['E', '天水市'],
      ['F', '武威市'],
      ['G', '张掖市'],
      ['H', '平凉市'],
      ['J', '酒泉市'],
      ['K', '庆阳市'],
      ['L', '定西市'],
      ['M', '陇南市'],
      ['N', '临夏回族自治州'],
      ['P', '甘南藏族自治州'],
    ),
  },
  {
    name: '青海省',
    abbreviation: '青',
    aliases: ['青海'],
    codes: codes(
      ['A', '西宁市'],
      ['B', '海东市'],
      ['C', '海北藏族自治州'],
      ['D', '黄南藏族自治州'],
      ['E', '海南藏族自治州'],
      ['F', '果洛藏族自治州'],
      ['G', '玉树藏族自治州'],
      ['H', '海西蒙古族藏族自治州'],
    ),
  },
  {
    name: '宁夏回族自治区',
    abbreviation: '宁',
    aliases: ['宁夏'],
    codes: codes(
      ['A', '银川市'],
      ['B', '石嘴山市'],
      ['C', '吴忠市'],
      ['D', '固原市'],
      ['E', '中卫市'],
    ),
  },
  {
    name: '新疆维吾尔自治区',
    abbreviation: '新',
    aliases: ['新疆'],
    codes: codes(
      ['A', '乌鲁木齐市'],
      ['B', '昌吉回族自治州'],
      ['C', '石河子市'],
      ['D', '奎屯市'],
      ['E', '博尔塔拉蒙古自治州'],
      ['F', '伊犁哈萨克自治州'],
      ['G', '塔城地区'],
      ['H', '阿勒泰地区'],
      ['J', '克拉玛依市'],
      ['K', '吐鲁番市'],
      ['L', '哈密市'],
      ['M', '巴音郭楞蒙古自治州'],
      ['N', '阿克苏地区'],
      ['P', '喀什地区'],
      ['Q', '和田地区'],
      ['R', '克孜勒苏柯尔克孜自治州'],
    ),
  },
] as const;

export const PLATE_CODES: readonly PlateEntry[] = PROVINCES.flatMap((province) =>
  province.codes.map((entry) => ({
    code: `${province.abbreviation}${entry.code}`,
    abbr: province.abbreviation,
    letter: entry.code,
    province: province.name,
    city: entry.city,
  })),
);

const PLATE_MAP: ReadonlyMap<string, PlateEntry> = new Map(
  PLATE_CODES.map((entry) => [entry.code, entry]),
);

export function normalizePlateInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const full = /[\u4e00-\u9fff]\s*[A-Za-z]/.exec(trimmed);
  if (full) return `${full[0].replace(/\s+/g, '').slice(0, 1)}${full[0].replace(/\s+/g, '').slice(-1).toUpperCase()}`;
  return trimmed.replace(/\s+/g, '').toUpperCase();
}

/** 精确查询车牌归属地；支持「赣A」「赣a」「赣 A」「赣A12345」等输入。 */
export function lookupPlate(input: string): PlateEntry | undefined {
  const normalized = normalizePlateInput(input);
  if (!normalized) return undefined;
  const exact = PLATE_MAP.get(normalized);
  if (exact) return exact;
  const match = /^([\u4e00-\u9fff])([A-Z])/.exec(normalized);
  return match ? PLATE_MAP.get(`${match[1]}${match[2]}`) : undefined;
}

/** 按代码、省份、简称或归属地城市即时检索；空查询返回全部。 */
export function searchPlates(query: string, entries: readonly PlateEntry[] = PLATE_CODES): PlateEntry[] {
  const needle = query.trim().toLowerCase().replace(/\s+/g, '');
  if (!needle) return [...entries];
  const exact = lookupPlate(query);
  const matched = entries.filter((entry) => {
    const province = PROVINCES.find((item) => item.abbreviation === entry.abbr);
    const haystack = [
      entry.code,
      entry.province,
      entry.city,
      entry.letter,
      ...(province?.aliases ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
  if (exact) {
    const first = matched.find((entry) => entry.code === exact.code);
    return first ? [first, ...matched.filter((entry) => entry.code !== exact.code)] : matched;
  }
  return matched;
}

export const POPULAR_PLATES: readonly string[] = ['京A', '沪A', '粤B', '赣A', '苏E', '川A', '浙A', '陕A'];
