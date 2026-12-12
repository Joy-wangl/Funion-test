/** 店铺商品模块数据：列表行 + 状态元信息 + 详情素材 */
import { ecMain } from './data';

export type SgStatus = 'selling' | 'auditing' | 'auditFail' | 'offSystem' | 'offManual' | 'offDeposit' | 'offBrand' | 'offBan' | 'draft' | 'jmOnsale' | 'jmPending' | 'jmRecycle';

/** 下架类型（已下架 tab 下的筛选维度） */
export type SgOffType = '自主下架' | '平台下架' | '保证金违规下架' | '品牌到期下架' | '封禁下架' | '库存不足自动下架' | '长期无动销下架';
export const SG_OFF_TYPES: SgOffType[] = ['自主下架', '平台下架', '保证金违规下架', '品牌到期下架', '封禁下架', '库存不足自动下架', '长期无动销下架'];
/** 需展示失败原因标签的下架类型 */
export const SG_OFF_FAIL_TYPES: SgOffType[] = ['平台下架', '保证金违规下架', '封禁下架', '库存不足自动下架', '长期无动销下架'];
/** 已下架状态下方展示分组：手动下架 / 平台下架（含品牌到期·保证金违规·封禁）/ 风控自动下架（长期无动销·库存不足） */
export const SG_OFF_GROUP: Record<SgOffType, string> = {
  自主下架: '手动下架',
  平台下架: '平台下架',
  品牌到期下架: '平台下架',
  保证金违规下架: '平台下架',
  封禁下架: '平台下架',
  库存不足自动下架: '风控自动下架',
  长期无动销下架: '风控自动下架',
};
/** 下架类型筛选选项（三组） */
export const SG_OFF_GROUPS: string[] = ['手动下架', '平台下架', '风控自动下架'];
/** 下架原因级联选择结构：组 → 具体原因 */
export const SG_OFF_CASCADE: { name: string; children: SgOffType[] }[] = SG_OFF_GROUPS.map((g) => ({
  name: g,
  children: SG_OFF_TYPES.filter((t) => SG_OFF_GROUP[t] === g),
}));

/** 预警类型枚举（用户给定五种）：仅这五类下架有预警；手动下架/平台下架无预警 */
export const SG_WARN_TYPES: SgOffType[] = ['保证金违规下架', '品牌到期下架', '封禁下架', '库存不足自动下架', '长期无动销下架'];

/** 预警类型：命中五类预警取下架类型本身，其余（手动下架/平台下架）无预警 */
export function sgWarnType(p: Pick<SgProduct, 'offType'>): string | null {
  if (!p.offType) return null;
  return SG_WARN_TYPES.includes(p.offType) ? p.offType : null;
}

/** 7日销量：按商品ID确定性生成 7 天序列（末位为今日），量级锚定近30日销量；无动销商品全 0 */
export function sgSales7(p: Pick<SgProduct, 'id' | 'sold30'>): number[] {
  const base = parseInt(String(p.sold30).replace(/,/g, ''), 10) || 0;
  if (!base) return [0, 0, 0, 0, 0, 0, 0];
  let h = 7;
  for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) % 997;
  const weights = [0.7, 1.1, 0.9, 1.3, 0.8, 1.2, 1];
  return weights.map((w, i) => Math.max(1, Math.round((base / 30) * 7 * w * (0.6 + ((h >> i) % 10) / 12))));
}

/** 前7日日均销量：今日之前 7 天（d-7~d-1）确定性序列取均值，与 sgSales7 同源口径；作时刻销量对比基准 */
export function sgPrev7Avg(p: Pick<SgProduct, 'id' | 'sold30'>): number {
  const base = parseInt(String(p.sold30).replace(/,/g, ''), 10) || 0;
  if (!base) return 0;
  let h = 7;
  for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) % 997;
  const weights = [1.2, 0.8, 1.1, 0.7, 1.3, 0.9, 1.1];
  const vals = weights.map((w, i) => Math.max(1, Math.round((base / 30) * 7 * w * (0.6 + ((h >> (i + 7)) % 10) / 12))));
  return vals.reduce((a, b) => a + b, 0) / 7;
}

export interface SgProduct {
  id: string;
  title: string;
  img: string;
  linkId: string;
  /** 系列编码 */
  seriesCode: string;
  status: SgStatus;
  strategy: string;
  /** 动销策略（阶梯控价）名称：仅视频号平台关联展示 */
  dsStrategy?: string;
  sales: string;
  reviews: string;
  /** 近30天销量 / 曝光 */
  sold30: string;
  exposure: string;
  publisher: string;
  store: string;
  storePlatform: string;
  source: string;
  /** 发布方式：蜂联 / 店铺发布 */
  publishMode?: '蜂联' | '店铺发布';
  version: string;
  operator: string;
  category: [string, string, string];
  publishTime: string;
  shelfTime?: string;
  submitTime?: string;
  offTime?: string;
  /** 下架类型（已下架行） */
  offType?: SgOffType;
  offReason?: string;
  rejectReason?: string;
  createTime?: string;
  /** 京麦列表扩展字段（SP-API listProducts）：SKU ID/货号/品牌/京东价/可用库存/类目路径 */
  skuId?: string;
  itemNo?: string;
  brand?: string;
  jdPrice?: string;
  stockAvail?: string;
  catPath?: string;
  /** 京麦待售子状态（待售商品管理：未上架/自主下架/系统下架） */
  jmSub?: '未上架' | '自主下架' | '系统下架';
}

export const SG_STATUS_META: Record<SgStatus, { label: string; dot: string; color: string }> = {
  selling: { label: '销售中', dot: '#22c07b', color: '#3d4657' },
  auditing: { label: '审核中', dot: '#4f7cff', color: '#3d4657' },
  auditFail: { label: '销售中', dot: '#22c07b', color: '#3d4657' },
  offSystem: { label: '已下架', dot: '#b3bac6', color: '#3d4657' },
  offManual: { label: '已下架', dot: '#b3bac6', color: '#3d4657' },
  offDeposit: { label: '已下架', dot: '#b3bac6', color: '#3d4657' },
  offBrand: { label: '已下架', dot: '#b3bac6', color: '#3d4657' },
  offBan: { label: '已下架', dot: '#b3bac6', color: '#3d4657' },
  draft: { label: '草稿', dot: '#f6a54c', color: '#8a92a1' },
  /* 京麦（京东 POP）商品列表状态：在售/待售/回收站 */
  jmOnsale: { label: '在售', dot: '#22c07b', color: '#3d4657' },
  jmPending: { label: '待售', dot: '#f6a54c', color: '#3d4657' },
  jmRecycle: { label: '回收站', dot: '#b3bac6', color: '#8a92a1' },
};

/** 列表行操作：按商品状态给出（店铺商品 / 运营管理操作列共用，保持同步） */
export function sgRowActions(status: SgStatus): string[] {
  switch (status) {
    case 'selling':
    case 'auditFail':
      return ['商品详情', '下架'];
    case 'auditing':
      return ['商品详情', '撤销审核'];
    case 'offSystem':
    case 'offManual':
    case 'offDeposit':
    case 'offBrand':
    case 'offBan':
      return ['商品详情', '立即上架'];
    case 'draft':
      return ['商品详情', '发布'];
    /* 京麦：列表商品基于不同商品状态平铺重点操作（含修改/复制/上架/下架/删除），其余收回「更多」 */
    case 'jmOnsale':
      return ['修改', '复制', '下架', '删除'];
    case 'jmPending':
      return ['修改', '复制', '上架', '删除'];
    case 'jmRecycle':
      return ['还原', '彻底删除'];
  }
}

/** 下架状态 → 下架类型映射（列表行下架副标签用） */
const STATUS_OFF_TYPE: Partial<Record<SgStatus, SgOffType>> = {
  offSystem: '平台下架',
  offManual: '自主下架',
  offDeposit: '保证金违规下架',
  offBrand: '品牌到期下架',
  offBan: '封禁下架',
};
/** 按状态给出下架副标签（分组名 + 是否失败样式）；非下架状态返回 null */
export function sgOffTagOfStatus(s: SgStatus): { text: string; fail: boolean } | null {
  const t = STATUS_OFF_TYPE[s];
  return t ? { text: SG_OFF_GROUP[t], fail: SG_OFF_FAIL_TYPES.includes(t) } : null;
}

/** 状态 chip 分组：审核待处理=auditFail；已下架=offSystem+offManual */
export const SG_CHIPS: { key: string; label: string; match: (s: SgStatus) => boolean }[] = [
  { key: 'all', label: '全部', match: () => true },
  { key: 'selling', label: '销售中', match: (s) => s === 'selling' },
  { key: 'auditing', label: '审核中', match: (s) => s === 'auditing' },
  { key: 'pending', label: '审核待处理', match: (s) => s === 'auditFail' },
  { key: 'off', label: '已下架', match: (s) => s === 'offSystem' || s === 'offManual' || s === 'offDeposit' || s === 'offBrand' || s === 'offBan' },
  { key: 'draft', label: '草稿箱', match: (s) => s === 'draft' },
];

/** 京麦商品列表状态页签（对齐京麦 11.0 商品列表子菜单：全部商品=在售+待售聚合，回收站独立页签） */
export const JM_CHIPS: { key: string; label: string; match: (s: SgStatus) => boolean }[] = [
  { key: 'all', label: '全部商品', match: (s) => s === 'jmOnsale' || s === 'jmPending' },
  { key: 'onsale', label: '在售', match: (s) => s === 'jmOnsale' },
  { key: 'pending', label: '待售', match: (s) => s === 'jmPending' },
  { key: 'recycle', label: '回收站', match: (s) => s === 'jmRecycle' },
];

const T_MAIN = '德国指甲剪刀套装全套耳勺指甲刀指甲钳修剪专用斜口指甲钳剪刀';
const T_SERUM = 'PERDORA 玻尿酸修护精华液 补水保湿舒缓敏感肌 30ml 装';

const addSeriesCode = (rows: Omit<SgProduct, 'seriesCode'>[]) => rows.map((r) => ({ ...r, seriesCode: `XL-${r.id.slice(-6)}` }));

const sgProductBase: Record<'视频号' | '淘宝', Omit<SgProduct, 'seriesCode'>[]> = {
  视频号: [
    {
      id: '8888777776666', title: T_SERUM, img: ecMain(0), linkId: '8888777776666',
      status: 'selling', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736834', operator: '张三', category: ['美妆个护', '面部护理', '精华液'], publishMode: '店铺发布',
      publishTime: '2026-04-12 12:00:00', shelfTime: '2026-04-12 12:00:00',
    },
    {
      id: '8888777776667', title: T_SERUM, img: ecMain(1), linkId: '8888777776667',
      status: 'auditing', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736835', operator: '张三', category: ['美妆个护', '面部护理', '精华液'], publishMode: '店铺发布',
      publishTime: '2026-08-14 09:30:00', submitTime: '2026-08-14 09:30:00',
    },
    {
      id: '8888777776668', title: T_SERUM, img: ecMain(2), linkId: '8888777776668',
      status: 'auditFail', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736836', operator: '张三', category: ['美妆个护', '面部护理', '精华液'], publishMode: '蜂联',
      publishTime: '2026-04-12 12:00:00', shelfTime: '2026-04-12 12:00:00',
      rejectReason: '商品主图不符合规范：存在营销文案牛皮癣，请更换纯商品图后重新提交',
    },
    {
      id: '8888777776669', title: T_SERUM, img: ecMain(3), linkId: '8888777776669',
      status: 'offSystem', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736837', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishMode: '蜂联',
      publishTime: '2026-04-12 12:00:00', offTime: '2026-07-02 18:20:00',
      offType: '平台下架', offReason: '平台质检不合格，平台自动下架',
    },
    {
      id: '8888777776670', title: T_SERUM, img: ecMain(4), linkId: '8888777776670',
      status: 'offManual', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736838', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishMode: '店铺发布',
      publishTime: '2026-04-12 12:00:00', offTime: '2026-06-18 10:05:00',
      offType: '自主下架', offReason: '库存不足，人工手动下架',
    },
    {
      id: '8888777776674', title: T_SERUM, img: ecMain(5), linkId: '8888777776674',
      status: 'offDeposit', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736842', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishMode: '蜂联',
      publishTime: '2026-04-12 12:00:00', offTime: '2026-07-30 11:00:00',
      offType: '保证金违规下架', offReason: '保证金余额不足且存在违规记录，平台强制下架',
    },
    {
      id: '8888777776675', title: T_MAIN, img: ecMain(6), linkId: '8888777776675',
      status: 'offBrand', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: '天猫Funion旗舰店', storePlatform: '天猫', source: '链接商品库',
      version: '7887998736843', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'], publishMode: '蜂联',
      publishTime: '2026-03-02 10:00:00', offTime: '2026-08-01 09:00:00',
      offType: '品牌到期下架', offReason: '品牌授权到期，商品自动下架',
    },
    {
      id: '8888777776676', title: T_SERUM, img: ecMain(7), linkId: '8888777776676',
      status: 'offBan', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736844', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishMode: '店铺发布',
      publishTime: '2026-04-12 12:00:00', offTime: '2026-08-05 16:30:00',
      offType: '封禁下架', offReason: '店铺涉嫌售假被平台封禁，商品强制下架',
    },
    {
      id: '8888777776677', title: T_SERUM, img: ecMain(8), linkId: '8888777776677',
      status: 'offSystem', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: 'AAA小店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736845', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishMode: '蜂联',
      publishTime: '2026-04-12 12:00:00', offTime: '2026-08-10 09:40:00',
      offType: '库存不足自动下架', offReason: '系列编码可用库存为 0，已自动下架',
    },
    {
      id: '8888777776678', title: T_MAIN, img: ecMain(9), linkId: '8888777776678',
      status: 'offSystem', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: '天猫Funion旗舰店', storePlatform: '天猫', source: '内部商机',
      version: '7887998736846', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'], publishMode: '蜂联',
      publishTime: '2026-03-02 10:00:00', offTime: '2026-08-12 10:20:00',
      offType: '长期无动销下架', offReason: '商品20天内无动销，已自动下架',
    },
    {
      id: '8888777776671', title: T_MAIN, img: ecMain(10), linkId: '8888777776671',
      status: 'selling', strategy: '默认发布策略', dsStrategy: '短视频渠道动销提价', sales: '1,286', reviews: '342', sold30: '126', exposure: '5,602',
      publisher: '自己', store: '天猫Funion旗舰店', storePlatform: '天猫', source: '内部商机',
      version: '7887998736839', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'], publishMode: '蜂联',
      publishTime: '2026-03-02 10:00:00', shelfTime: '2026-03-02 10:00:00',
    },
    {
      id: '8888777776672', title: T_MAIN, img: ecMain(11), linkId: '8888777776672',
      status: 'draft', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: '天猫Funion旗舰店', storePlatform: '天猫', source: '链接商品库',
      version: '7887998736840', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'], publishMode: '店铺发布',
      publishTime: '-', createTime: '2026-08-10 15:20:00',
    },
    {
      id: '8888777776673', title: T_SERUM, img: ecMain(12), linkId: '8888777776673',
      status: 'selling', strategy: '高利润策略', dsStrategy: '短视频渠道动销提价', sales: '866', reviews: '120', sold30: '98', exposure: '3,208',
      publisher: '李四', store: '拼多多优品店', storePlatform: '拼多多', source: '市场商机',
      version: '7887998736841', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishMode: '蜂联',
      publishTime: '2026-05-20 08:00:00', shelfTime: '2026-05-20 08:00:00',
    },
    /* 驾驶舱「出单链接排行」同源商品：商品ID 与排行榜一致，点图可按 ID 定位 */
    {
      id: '3720194821', title: '纯棉加厚四件套 床品套装 四季通用', img: '/materials/ec-16.webp', linkId: '3720194821',
      status: 'selling', strategy: '默认发布策略', sales: '1,286', reviews: '264', sold30: '156', exposure: '6,842',
      publisher: '张敏', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736901', operator: '张敏', category: ['家纺', '床品套件', '四件套'], publishMode: '店铺发布',
      publishTime: '2026-05-06 10:20:00', shelfTime: '2026-05-06 10:20:00',
    },
    {
      id: '3720194835', title: '厨房免打孔置物架 壁挂式收纳架', img: '/materials/ec-17.webp', linkId: '3720194835',
      status: 'selling', strategy: '默认发布策略', sales: '1,098', reviews: '187', sold30: '132', exposure: '5,410',
      publisher: '李静', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736902', operator: '李静', category: ['家居日用', '收纳整理', '置物架'], publishMode: '店铺发布',
      publishTime: '2026-05-12 14:10:00', shelfTime: '2026-05-12 14:10:00',
    },
    {
      id: '3720194812', title: '便携折叠收纳箱 车载后备箱整理箱', img: '/materials/ec-18.webp', linkId: '3720194812',
      status: 'selling', strategy: '默认发布策略', sales: '964', reviews: '156', sold30: '118', exposure: '4,986',
      publisher: '王芳', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736903', operator: '王芳', category: ['家居日用', '收纳整理', '收纳箱'], publishMode: '店铺发布',
      publishTime: '2026-05-18 09:40:00', shelfTime: '2026-05-18 09:40:00',
    },
    {
      id: '3720194867', title: '四季通用乳胶枕 护颈助眠枕头', img: '/materials/ec-19.webp', linkId: '3720194867',
      status: 'selling', strategy: '默认发布策略', sales: '842', reviews: '132', sold30: '96', exposure: '4,220',
      publisher: '陈晨', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736904', operator: '陈晨', category: ['家纺', '枕芯', '乳胶枕'], publishMode: '店铺发布',
      publishTime: '2026-05-22 16:30:00', shelfTime: '2026-05-22 16:30:00',
    },
    {
      id: '3720194803', title: '家用多功能清洁刷 浴室长柄刷', img: '/materials/ec-20.webp', linkId: '3720194803',
      status: 'selling', strategy: '默认发布策略', sales: '806', reviews: '148', sold30: '102', exposure: '3,860',
      publisher: '刘洋', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736905', operator: '刘洋', category: ['家居日用', '清洁工具', '清洁刷'], publishMode: '店铺发布',
      publishTime: '2026-06-02 11:05:00', shelfTime: '2026-06-02 11:05:00',
    },
    {
      id: '3720194859', title: '女生宿舍遮光床帘 上下铺专用', img: '/materials/ec-21.webp', linkId: '3720194859',
      status: 'selling', strategy: '默认发布策略', sales: '728', reviews: '96', sold30: '86', exposure: '3,240',
      publisher: '赵磊', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736906', operator: '赵磊', category: ['家纺', '床品套件', '床帘'], publishMode: '店铺发布',
      publishTime: '2026-06-08 15:25:00', shelfTime: '2026-06-08 15:25:00',
    },
    {
      id: '3720194871', title: '不锈钢保温杯 500ml 大容量', img: '/materials/ec-22.webp', linkId: '3720194871',
      status: 'selling', strategy: '默认发布策略', sales: '684', reviews: '110', sold30: '78', exposure: '2,980',
      publisher: '周婷', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736907', operator: '周婷', category: ['家居日用', '杯具', '保温杯'], publishMode: '店铺发布',
      publishTime: '2026-06-15 08:50:00', shelfTime: '2026-06-15 08:50:00',
    },
    {
      id: '3720194828', title: '桌面分层收纳盒 办公文具整理架', img: '/materials/ec-23.webp', linkId: '3720194828',
      status: 'selling', strategy: '默认发布策略', sales: '612', reviews: '88', sold30: '64', exposure: '2,640',
      publisher: '吴昊', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736908', operator: '吴昊', category: ['办公文具', '桌游收纳', '收纳盒'], publishMode: '店铺发布',
      publishTime: '2026-06-21 13:15:00', shelfTime: '2026-06-21 13:15:00',
    },
    {
      id: '3720194843', title: '加厚棉麻沙发套 全包防滑沙发巾', img: '/materials/ec-24.webp', linkId: '3720194843',
      status: 'selling', strategy: '默认发布策略', sales: '546', reviews: '72', sold30: '58', exposure: '2,180',
      publisher: '郑雪', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736909', operator: '郑雪', category: ['家纺', '沙发套', '沙发巾'], publishMode: '店铺发布',
      publishTime: '2026-07-03 10:35:00', shelfTime: '2026-07-03 10:35:00',
    },
    {
      id: '3720194856', title: '便携运动水壶 大容量健身水瓶', img: '/materials/ec-01.webp', linkId: '3720194856',
      status: 'selling', strategy: '默认发布策略', sales: '482', reviews: '64', sold30: '52', exposure: '1,960',
      publisher: '孙悦', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736910', operator: '孙悦', category: ['运动户外', '水具', '运动水壶'], publishMode: '店铺发布',
      publishTime: '2026-07-09 17:45:00', shelfTime: '2026-07-09 17:45:00',
    },
    {
      id: '3720194808', title: '加厚防滑浴室地垫 吸水速干门口垫', img: '/materials/ec-02.webp', linkId: '3720194808',
      status: 'selling', strategy: '默认发布策略', sales: '438', reviews: '58', sold30: '46', exposure: '1,820',
      publisher: '郑雪', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736911', operator: '郑雪', category: ['家居日用', '地垫', '浴室垫'], publishMode: '店铺发布',
      publishTime: '2026-07-14 09:20:00', shelfTime: '2026-07-14 09:20:00',
    },
    {
      id: '3720194877', title: '伸缩晾衣杆 免打孔阳台晾衣架', img: '/materials/ec-03.webp', linkId: '3720194877',
      status: 'selling', strategy: '默认发布策略', sales: '396', reviews: '52', sold30: '42', exposure: '1,680',
      publisher: '郑婷', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736912', operator: '郑婷', category: ['家居日用', '晾晒', '晾衣杆'], publishMode: '店铺发布',
      publishTime: '2026-07-18 14:10:00', shelfTime: '2026-07-18 14:10:00',
    },
    {
      id: '3720194816', title: '家用抽纸巾盒 客厅桌面收纳盒', img: '/materials/ec-04.webp', linkId: '3720194816',
      status: 'selling', strategy: '默认发布策略', sales: '354', reviews: '46', sold30: '38', exposure: '1,520',
      publisher: '高翔', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736913', operator: '高翔', category: ['家居日用', '收纳整理', '纸巾盒'], publishMode: '店铺发布',
      publishTime: '2026-07-23 10:05:00', shelfTime: '2026-07-23 10:05:00',
    },
    {
      id: '3720194838', title: '便携旅行洗漱包 大容量防水收纳袋', img: '/materials/ec-05.webp', linkId: '3720194838',
      status: 'selling', strategy: '默认发布策略', sales: '312', reviews: '42', sold30: '34', exposure: '1,380',
      publisher: '陈晓', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736914', operator: '陈晓', category: ['箱包', '收纳包', '洗漱包'], publishMode: '店铺发布',
      publishTime: '2026-07-28 16:40:00', shelfTime: '2026-07-28 16:40:00',
    },
    {
      id: '3720194852', title: '厨房硅胶铲勺套装 不粘锅专用', img: '/materials/ec-06.webp', linkId: '3720194852',
      status: 'selling', strategy: '默认发布策略', sales: '276', reviews: '38', sold30: '28', exposure: '1,240',
      publisher: '何静', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736915', operator: '何静', category: ['厨房用品', '烹饪工具', '铲勺'], publishMode: '店铺发布',
      publishTime: '2026-08-02 08:55:00', shelfTime: '2026-08-02 08:55:00',
    },
    {
      id: '3720194862', title: '折叠护眼台灯 宿舍学习阅读灯', img: '/materials/ec-07.webp', linkId: '3720194862',
      status: 'selling', strategy: '默认发布策略', sales: '242', reviews: '34', sold30: '24', exposure: '1,080',
      publisher: '罗彬', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736916', operator: '罗彬', category: ['灯具', '台灯', '护眼灯'], publishMode: '店铺发布',
      publishTime: '2026-08-07 11:30:00', shelfTime: '2026-08-07 11:30:00',
    },
    {
      id: '3720194879', title: '加厚防尘衣柜罩 全包衣物防尘袋', img: '/materials/ec-08.webp', linkId: '3720194879',
      status: 'selling', strategy: '默认发布策略', sales: '208', reviews: '28', sold30: '22', exposure: '940',
      publisher: '孙倩', store: '快乐小店-佰得小站', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736917', operator: '孙倩', category: ['家居日用', '收纳整理', '防尘罩'], publishMode: '店铺发布',
      publishTime: '2026-08-11 15:15:00', shelfTime: '2026-08-11 15:15:00',
    },
    {
      id: '3720194885', title: '简约陶瓷马克杯 办公室咖啡杯', img: '/materials/ec-09.webp', linkId: '3720194885',
      status: 'selling', strategy: '默认发布策略', sales: '176', reviews: '22', sold30: '18', exposure: '820',
      publisher: '孙悦', store: '快乐小店-歪歪轩', storePlatform: '视频号', source: '链接商品库',
      version: '7887998736918', operator: '孙悦', category: ['家居日用', '杯具', '马克杯'], publishMode: '店铺发布',
      publishTime: '2026-08-16 13:05:00', shelfTime: '2026-08-16 13:05:00',
    },
  ],
  淘宝: [
    {
      id: '9911223344551', title: T_MAIN, img: ecMain(13), linkId: '9911223344551',
      status: 'selling', strategy: '默认发布策略', sales: '2,050', reviews: '518', sold30: '210', exposure: '8,431',
      publisher: '自己', store: '淘宝心选店', storePlatform: '淘宝', source: '内部商机',
      version: '7887998736851', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'],
      publishTime: '2026-02-11 09:00:00', shelfTime: '2026-02-11 09:00:00',
    },
    {
      id: '9911223344552', title: T_SERUM, img: ecMain(14), linkId: '9911223344552',
      status: 'auditing', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: '天猫Funion旗舰店', storePlatform: '天猫', source: '链接商品库',
      version: '7887998736852', operator: '李四', category: ['美妆个护', '面部护理', '精华液'],
      publishTime: '2026-08-13 16:40:00', submitTime: '2026-08-13 16:40:00',
    },
    {
      id: '9911223344553', title: T_SERUM, img: '/products/serum.png', linkId: '9911223344553',
      status: 'offManual', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: '拼多多优品店', storePlatform: '拼多多', source: '市场商机',
      version: '7887998736853', operator: '李四', category: ['美妆个护', '面部护理', '精华液'],
      publishTime: '2026-03-30 12:00:00', offTime: '2026-07-22 14:00:00',
      offType: '自主下架', offReason: '活动结束，人工手动下架',
    },
    {
      id: '9911223344554', title: T_MAIN, img: '/products/main.png', linkId: '9911223344554',
      status: 'draft', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: '淘宝心选店', storePlatform: '淘宝', source: '链接商品库',
      version: '7887998736854', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'],
      publishTime: '-', createTime: '2026-08-08 11:12:00',
    },
  ],
};

/* ---------- 可发布店铺的商品种子：素材发布店铺（淘宝/天猫/视频号）在本模块同源有商品 ----------
   商品ID与店铺1V1：历史发布批次挂的商品ID（6720…）在对应店铺下可查；系列编码与系列编码知识库同源（XL-A100 等）；
   素材发布创建抽屉「选择店铺商品」按 店铺＋平台 过滤本目录，操作列「发布商品素材」复用同一创建表单 */
const sgPubGoods: SgProduct[] = [
  {
    id: '6720880109', title: '韩系缎面抓夹 醋酸板材高级感发夹', img: '/products/hairpin.png', linkId: '6720880109', seriesCode: 'XL-A100',
    status: 'selling', strategy: '默认发布策略', sales: '1,286', reviews: '342', sold30: '156', exposure: '6,842',
    publisher: '自己', store: '云朵礼遇', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736921', operator: '张三', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-09-02 10:00:00', shelfTime: '2026-09-02 10:00:00',
  },
  {
    id: '6720720107', title: '玻尿酸保湿精华 30ml 补水修护', img: '/products/serum.png', linkId: '6720720107', seriesCode: 'XL-B200',
    status: 'selling', strategy: '默认发布策略', sales: '968', reviews: '210', sold30: '118', exposure: '4,986',
    publisher: '自己', store: '云朵礼遇', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736922', operator: '张三', category: ['美妆个护', '面部护理', '精华液'], publishTime: '2026-09-05 09:30:00', shelfTime: '2026-09-05 09:30:00',
  },
  {
    id: '6720880110', title: '韩系缎面抓夹 礼盒三只装', img: '/products/hairpin.png', linkId: '6720880110', seriesCode: 'XL-A100',
    status: 'selling', strategy: '默认发布策略', sales: '642', reviews: '96', sold30: '72', exposure: '3,120',
    publisher: '自己', store: '云朵礼遇', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736923', operator: '李四', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-09-18 14:00:00', shelfTime: '2026-09-18 14:00:00',
  },
  {
    id: '6720510107', title: '德系指甲修剪套装 6件套礼盒', img: '/products/main.png', linkId: '6720510107', seriesCode: 'XL-C300',
    status: 'selling', strategy: '默认发布策略', sales: '806', reviews: '148', sold30: '102', exposure: '3,860',
    publisher: '自己', store: '优家日用百货店', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736924', operator: '张三', category: ['个护', '修剪工具', '指甲剪套装'], publishTime: '2026-08-21 11:00:00', shelfTime: '2026-08-21 11:00:00',
  },
  {
    id: '6720510110', title: '指甲修剪套装 便携旅行装', img: '/products/main.png', linkId: '6720510110', seriesCode: 'XL-C300',
    status: 'auditing', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
    publisher: '自己', store: '优家日用百货店', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736925', operator: '李四', category: ['个护', '修剪工具', '指甲剪套装'], publishTime: '2026-11-12 09:30:00', submitTime: '2026-11-12 09:30:00',
  },
  {
    id: '6720510209', title: '德系指甲修剪套装 旗舰礼盒', img: '/products/main.png', linkId: '6720510209', seriesCode: 'XL-C300',
    status: 'selling', strategy: '默认发布策略', sales: '1,098', reviews: '187', sold30: '132', exposure: '5,410',
    publisher: '自己', store: '全球好物严选PU', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736926', operator: '张三', category: ['个护', '修剪工具', '指甲剪套装'], publishTime: '2026-08-15 10:20:00', shelfTime: '2026-08-15 10:20:00',
  },
  {
    id: '6720510210', title: '指甲剪 6件套 家用升级款', img: '/products/main.png', linkId: '6720510210', seriesCode: 'XL-C300',
    status: 'selling', strategy: '默认发布策略', sales: '546', reviews: '72', sold30: '58', exposure: '2,180',
    publisher: '自己', store: '全球好物严选PU', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736927', operator: '李四', category: ['个护', '修剪工具', '指甲剪套装'], publishTime: '2026-09-26 15:40:00', shelfTime: '2026-09-26 15:40:00',
  },
  {
    id: '6720330101', title: '便携榨汁杯 无线充电款', img: '/materials/ec-12.webp', linkId: '6720330101', seriesCode: 'XL-D400',
    status: 'selling', strategy: '默认发布策略', sales: '438', reviews: '58', sold30: '46', exposure: '1,820',
    publisher: '自己', store: '一点就到百货', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736928', operator: '张三', category: ['小家电', '厨房电器', '榨汁杯'], publishTime: '2026-10-08 09:00:00', shelfTime: '2026-10-08 09:00:00',
  },
  {
    id: '6720330102', title: '便携榨汁杯 替换杯身', img: '/materials/ec-13.webp', linkId: '6720330102', seriesCode: 'XL-D400',
    status: 'draft', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
    publisher: '自己', store: '一点就到百货', storePlatform: '淘宝', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736929', operator: '李四', category: ['小家电', '厨房电器', '榨汁杯'], publishTime: '-', createTime: '2026-11-10 15:20:00',
  },
  {
    id: '6720880205', title: '韩系缎面抓夹 旗舰主推款', img: '/products/hairpin.png', linkId: '6720880205', seriesCode: 'XL-A100',
    status: 'selling', strategy: '默认发布策略', sales: '2,050', reviews: '518', sold30: '210', exposure: '8,431',
    publisher: '自己', store: 'Funion旗舰店', storePlatform: '天猫', source: '内部商机', publishMode: '蜂联',
    version: '7887998736930', operator: '张三', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-07-12 10:00:00', shelfTime: '2026-07-12 10:00:00',
  },
  {
    id: '6720880206', title: '缎面抓夹 奥莱特惠款', img: '/products/hairpin.png', linkId: '6720880206', seriesCode: 'XL-A100',
    status: 'selling', strategy: '高利润策略', sales: '728', reviews: '96', sold30: '86', exposure: '3,240',
    publisher: '自己', store: 'Funion旗舰店', storePlatform: '天猫', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736931', operator: '李四', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-08-30 13:30:00', shelfTime: '2026-08-30 13:30:00',
  },
  {
    id: '6720880301', title: '韩系缎面抓夹 专营店款', img: '/products/hairpin.png', linkId: '6720880301', seriesCode: 'XL-A100',
    status: 'selling', strategy: '默认发布策略', sales: '354', reviews: '46', sold30: '38', exposure: '1,520',
    publisher: '自己', store: 'Funion专营店', storePlatform: '天猫', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736932', operator: '张三', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-09-12 10:40:00', shelfTime: '2026-09-12 10:40:00',
  },
  {
    id: '6720880302', title: '玻尿酸保湿精华 50ml 大促装', img: '/products/serum.png', linkId: '6720880302', seriesCode: 'XL-B200',
    status: 'auditing', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
    publisher: '自己', store: 'Funion专营店', storePlatform: '天猫', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736933', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishTime: '2026-11-15 14:20:00', submitTime: '2026-11-15 14:20:00',
  },
  {
    id: '6720910101', title: '缎面抓夹 视频号专供款', img: '/products/hairpin.png', linkId: '6720910101', seriesCode: 'XL-A100',
    status: 'selling', strategy: '默认发布策略', sales: '312', reviews: '42', sold30: '34', exposure: '1,380',
    publisher: '自己', store: '首礼茹额小店', storePlatform: '视频号', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736934', operator: '张三', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-09-08 10:10:00', shelfTime: '2026-09-08 10:10:00',
  },
  {
    id: '6720910102', title: '玻尿酸精华 30ml 视频号装', img: '/products/serum.png', linkId: '6720910102', seriesCode: 'XL-B200',
    status: 'selling', strategy: '默认发布策略', sales: '276', reviews: '38', sold30: '28', exposure: '1,240',
    publisher: '自己', store: '首礼茹额小店', storePlatform: '视频号', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736935', operator: '李四', category: ['美妆个护', '面部护理', '精华液'], publishTime: '2026-09-20 11:30:00', shelfTime: '2026-09-20 11:30:00',
  },
  {
    id: '6720910104', title: '缎面抓夹 臻选礼盒', img: '/products/hairpin.png', linkId: '6720910104', seriesCode: 'XL-A100',
    status: 'selling', strategy: '默认发布策略', sales: '842', reviews: '132', sold30: '96', exposure: '4,220',
    publisher: '自己', store: '臻子精品', storePlatform: '视频号', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736936', operator: '张三', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-08-26 09:50:00', shelfTime: '2026-08-26 09:50:00',
  },
  {
    id: '6720910105', title: '指甲修剪套装 视频号礼盒', img: '/products/main.png', linkId: '6720910105', seriesCode: 'XL-C300',
    status: 'selling', strategy: '默认发布策略', sales: '208', reviews: '28', sold30: '22', exposure: '940',
    publisher: '自己', store: '臻子精品', storePlatform: '视频号', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736937', operator: '李四', category: ['个护', '修剪工具', '指甲剪套装'], publishTime: '2026-10-15 14:50:00', shelfTime: '2026-10-15 14:50:00',
  },
  {
    id: '6720910201', title: '便携榨汁杯 云享款', img: '/materials/ec-12.webp', linkId: '6720910201', seriesCode: 'XL-D400',
    status: 'selling', strategy: '默认发布策略', sales: '176', reviews: '22', sold30: '18', exposure: '820',
    publisher: '自己', store: '云享生活小店', storePlatform: '视频号', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736938', operator: '张三', category: ['小家电', '厨房电器', '榨汁杯'], publishTime: '2026-10-22 10:30:00', shelfTime: '2026-10-22 10:30:00',
  },
  {
    id: '6720910202', title: '韩系缎面抓夹 云享专供', img: '/products/hairpin.png', linkId: '6720910202', seriesCode: 'XL-A100',
    status: 'selling', strategy: '默认发布策略', sales: '148', reviews: '18', sold30: '16', exposure: '720',
    publisher: '自己', store: '云享生活小店', storePlatform: '视频号', source: '链接商品库', publishMode: '店铺发布',
    version: '7887998736939', operator: '李四', category: ['饰品', '发饰', '抓夹'], publishTime: '2026-11-02 16:10:00', shelfTime: '2026-11-02 16:10:00',
  },
];

export type SgTab = '视频号' | '淘宝' | '京喜' | '得物' | '京麦';
/* 京喜 内容与视频号保持一致；得物与视频号一致但不含审核相关商品；京麦为京东 POP 平台独立数据；
   发布店铺商品按平台落入对应页签（淘系含天猫），京喜/得物镜像口径不变 */
export const sgProducts: Record<SgTab, SgProduct[]> = {
  视频号: [...addSeriesCode(sgProductBase.视频号), ...sgPubGoods.filter((p) => p.storePlatform === '视频号')],
  淘宝: [...addSeriesCode(sgProductBase.淘宝), ...sgPubGoods.filter((p) => p.storePlatform === '淘宝' || p.storePlatform === '天猫')],
  京喜: addSeriesCode(sgProductBase.视频号),
  得物: addSeriesCode(sgProductBase.视频号.filter((r) => r.status !== 'auditing' && r.status !== 'auditFail')),
  京麦: addSeriesCode([
    /* 在售：上架销售中，可修改/复制/下架/删除 */
    {
      id: '100012345678', title: T_MAIN, img: '/products/main.png', linkId: '100012345678',
      status: 'jmOnsale', strategy: '默认发布策略', sales: '1,866', reviews: '426', sold30: '186', exposure: '7,208',
      publisher: '自己', store: '京东Funion旗舰店', storePlatform: '京麦', source: '内部商机',
      version: '7887998736861', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'],
      publishTime: '2026-03-12 10:00:00', shelfTime: '2026-03-12 10:00:00',
      skuId: '1000123456781', itemNo: 'JM-2201', brand: 'Funion', jdPrice: '39.90', stockAvail: '120', catPath: '居家用品/厨房用具/刀具',
    },
    {
      id: '100012345683', title: T_SERUM, img: '/products/serum.png', linkId: '100012345683',
      status: 'jmOnsale', strategy: '高利润策略', sales: '866', reviews: '120', sold30: '98', exposure: '3,208',
      publisher: '李四', store: '京东Funion旗舰店', storePlatform: '京麦', source: '链接商品库',
      version: '7887998736866', operator: '李四', category: ['美妆个护', '面部护理', '精华液'],
      publishTime: '2026-05-20 08:00:00', shelfTime: '2026-05-20 08:00:00',
      skuId: '1000123456831', itemNo: 'JM-2203', brand: 'PERDORA', jdPrice: '129.00', stockAvail: '86', catPath: '美妆护肤/面部护肤/精华液',
    },
    /* 待售·未上架：新品审核通过后入仓库，未上架 */
    {
      id: '100012345684', title: T_MAIN, img: '/products/main.png', linkId: '100012345684',
      status: 'jmPending', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: '京东Funion旗舰店', storePlatform: '京麦', source: '内部商机',
      version: '7887998736867', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'],
      publishTime: '2026-08-20 14:00:00',
      skuId: '1000123456841', itemNo: 'JM-2204', brand: 'Funion', jdPrice: '49.90', stockAvail: '200', catPath: '居家用品/厨房用具/刀具',
      jmSub: '未上架',
    },
    /* 待售·自主下架：在售手动下架后入待售，可自行上架 */
    {
      id: '100012345681', title: T_MAIN, img: '/products/main.png', linkId: '100012345681',
      status: 'jmPending', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: '京东Funion旗舰店', storePlatform: '京麦', source: '内部商机',
      version: '7887998736864', operator: '张三', category: ['厨房电器', '料理机', '多功能料理机'],
      publishTime: '2026-02-20 12:00:00', offTime: '2026-07-18 10:05:00',
      skuId: '1000123456811', itemNo: 'JM-2202', brand: 'Funion', jdPrice: '39.90', stockAvail: '0', catPath: '居家用品/厨房用具/刀具',
      jmSub: '自主下架', offReason: '库存不足，人工手动下架',
    },
    /* 待售·系统下架：滞销/风控下架后入待售，可自行上架 */
    {
      id: '100012345685', title: T_SERUM, img: '/products/serum.png', linkId: '100012345685',
      status: 'jmPending', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '李四', store: '京东Funion旗舰店', storePlatform: '京麦', source: '链接商品库',
      version: '7887998736868', operator: '李四', category: ['美妆个护', '面部护理', '精华液'],
      publishTime: '2026-04-02 09:00:00', offTime: '2026-08-25 03:00:00',
      skuId: '1000123456851', itemNo: 'JM-2205', brand: 'PERDORA', jdPrice: '129.00', stockAvail: '46', catPath: '美妆护肤/面部护肤/精华液',
      jmSub: '系统下架', offReason: '商品 90 天无动销，系统自动下架',
    },
    /* 回收站：待售删除后保留 45 天，可还原/彻底删除 */
    {
      id: '100012345682', title: T_SERUM, img: '/products/serum.png', linkId: '100012345682',
      status: 'jmRecycle', strategy: '未关联', sales: '-', reviews: '-', sold30: '0', exposure: '0',
      publisher: '自己', store: '京东Funion旗舰店', storePlatform: '京麦', source: '链接商品库',
      version: '7887998736865', operator: '张三', category: ['美妆个护', '面部护理', '精华液'],
      publishTime: '-', createTime: '2026-08-11 15:20:00', offTime: '2026-09-01 10:00:00',
      skuId: '1000123456821', itemNo: 'JM-2208', brand: 'PERDORA', jdPrice: '129.00', stockAvail: '0', catPath: '美妆护肤/面部护肤/精华液',
    },
  ]),
};

/** 详情静态素材（规格/SKU/图集）；SKU = 颜色分类 × 规格 笛卡尔积，名称为两维规格组合（同淘宝发布页规格信息） */
export const sgDetail = {
  colors: ['黑色', '白色'],
  styles: ['a款', 'b款'],
  skus: [
    { color: '黑色', style: 'a款', name: '黑色 a款', code: 'JSZJDAO-001', series: '编码A', cost: '25.00', price: '2026.00', stock: '120' },
    { color: '黑色', style: 'b款', name: '黑色 b款', code: 'JSZJDAO-002', series: '编码B', cost: '25.00', price: '2026.00', stock: '86' },
    { color: '白色', style: 'a款', name: '白色 a款', code: 'JSZJDAO-003', series: '编码C', cost: '25.00', price: '2026.00', stock: '64' },
    { color: '白色', style: 'b款', name: '白色 b款', code: 'JSZJDAO-004', series: '编码D', cost: '25.00', price: '2026.00', stock: '32' },
  ],
  price: '2026',
  mainImgs: ['/products/serum.png', '/products/main.png', '/products/serum.png', '/products/main.png'],
  detailImgs: [
    '/products/serum.png', '/products/main.png', '/products/serum.png', '/products/main.png',
    '/products/serum.png', '/products/main.png', '/products/serum.png', '/products/main.png',
  ],
  videos: ['/products/serum.png', '/products/main.png', '/products/serum.png'],
  whiteImg: '/products/serum.png',
  sceneImg: '/products/serum.png',
};

/* 视频号详情数据按商品持久化（key = 商品 linkId）：详情页与列表「详」快捷编辑弹窗共用同一份，
   弹窗里复制/改的 SKU 就是详情页表格里的那一条，详情页改的值弹窗再开也在 */
export const sgDetailStore: Record<string, typeof sgDetail> = {};
export const getSgDetail = (key: string) => {
  const k = key || '__default__';
  if (!sgDetailStore[k]) sgDetailStore[k] = JSON.parse(JSON.stringify(sgDetail));
  return sgDetailStore[k];
};

/** 京麦（京东 POP）详情静态素材：字段映射京麦开放平台 SP-API 商品接口
 *  主图=material.mainImages；长图=rectangleImages；透明图=transparentImages；白底图=whiteBackGroundImages；
 *  场景图=SKU素材 sku-materials；详情图=productDetailDesc.desc(PC)/mobileDesc(APP)；SKU=skuList */
export const sgJmDetail = {
  productId: '100012345678',
  itemNum: 'JM-2201',
  brand: 'Funion',
  colType: 'SOP',
  saleAttrs: [
    { name: '颜色', values: ['黑色', '白色'] },
    { name: '规格', values: ['标准款', '升级款'] },
  ],
  skus: [
    { name: '黑色 标准款', attrs: '颜色:黑色 规格:标准款', jdPrice: '39.90', marketPrice: '59.90', stock: '120', outerId: 'JM-2201-B', series: '编码A', cost: '25.00', upc: '6901234567890', status: '上架' },
    { name: '黑色 升级款', attrs: '颜色:黑色 规格:升级款', jdPrice: '49.90', marketPrice: '69.90', stock: '86', outerId: 'JM-2201-S', series: '编码B', cost: '32.00', upc: '6901234567891', status: '上架' },
    { name: '白色 标准款', attrs: '颜色:白色 规格:标准款', jdPrice: '39.90', marketPrice: '59.90', stock: '0', outerId: 'JM-2202-B', series: '编码C', cost: '25.00', upc: '6901234567892', status: '下架' },
    { name: '白色 升级款', attrs: '颜色:白色 规格:升级款', jdPrice: '49.90', marketPrice: '69.90', stock: '64', outerId: 'JM-2202-S', series: '编码D', cost: '32.00', upc: '6901234567893', status: '上架' },
  ],
  mainImgs: ['/products/main.png', '/products/serum.png', '/products/main.png', '/products/serum.png'],
  rectImgs: ['/products/serum.png'],
  detailPc: ['/products/main.png', '/products/serum.png', '/products/main.png', '/products/serum.png'],
  detailApp: ['/products/serum.png', '/products/main.png', '/products/serum.png', '/products/main.png'],
  whiteImg: '/products/serum.png',
  transparentImg: '/products/main.png',
  sceneImg: '/products/main.png',
  videos: ['/products/main.png', '/products/serum.png'],
  delivery: '浙江杭州',
  transport: '运费模板-默认（1021）',
  packListing: '主机 ×1、说明书 ×1',
  afterService: '7天无理由退货，整机保修1年',
  weight: '0.85',
  dims: '120 × 90 × 60',
};

/* 京麦商品创建：按行独立详情种子（不同商品规格维度数不同：0/1/2），key = row.link */
export const jmDetailSeeds: Record<string, typeof sgJmDetail> = {
  'https://item.jd.com/100012345601.html?template=JM20260815-01': sgJmDetail,
  'https://item.jd.com/100012345602.html?template=JM20260815-02': {
    ...sgJmDetail,
    productId: '100012345679',
    itemNum: 'JM-2202',
    saleAttrs: [{ name: '颜色', values: ['黑色', '白色', '蓝色'] }],
    skus: [
      { name: '黑色', attrs: '颜色:黑色', jdPrice: '129.00', marketPrice: '199.00', stock: '56', outerId: 'JM-2202-BK', series: '编码A', cost: '78.00', upc: '6901234567900', status: '上架' },
      { name: '白色', attrs: '颜色:白色', jdPrice: '129.00', marketPrice: '199.00', stock: '32', outerId: 'JM-2202-WH', series: '编码B', cost: '78.00', upc: '6901234567901', status: '上架' },
      { name: '蓝色', attrs: '颜色:蓝色', jdPrice: '139.00', marketPrice: '209.00', stock: '18', outerId: 'JM-2202-BL', series: '编码C', cost: '82.00', upc: '6901234567902', status: '上架' },
    ],
  },
  'https://item.jd.com/100012345603.html?template=JM20260815-03': {
    ...sgJmDetail,
    productId: '100012345680',
    itemNum: 'JM-2203',
    saleAttrs: [],
    skus: [
      { name: 'PERDORA 玻尿酸修护精华液 30ml', attrs: '', jdPrice: '89.00', marketPrice: '139.00', stock: '200', outerId: 'JM-2203-30', series: '编码A', cost: '42.00', upc: '6901234567910', status: '上架' },
    ],
  },
  'https://item.jd.com/100012345604.html?template=JM20260815-04': {
    ...sgJmDetail,
    productId: '100012345681',
    itemNum: 'JM-2204',
    saleAttrs: [
      { name: '颜色', values: ['透明', '白色'] },
      { name: '承重', values: ['5kg', '10kg'] },
    ],
    skus: [
      { name: '透明 5kg', attrs: '颜色:透明 承重:5kg', jdPrice: '9.90', marketPrice: '19.90', stock: '500', outerId: 'JM-2204-T5', series: '编码A', cost: '3.50', upc: '6901234567920', status: '上架' },
      { name: '透明 10kg', attrs: '颜色:透明 承重:10kg', jdPrice: '14.90', marketPrice: '24.90', stock: '320', outerId: 'JM-2204-T10', series: '编码B', cost: '5.20', upc: '6901234567921', status: '上架' },
      { name: '白色 5kg', attrs: '颜色:白色 承重:5kg', jdPrice: '9.90', marketPrice: '19.90', stock: '0', outerId: 'JM-2204-W5', series: '编码C', cost: '3.50', upc: '6901234567922', status: '下架' },
      { name: '白色 10kg', attrs: '颜色:白色 承重:10kg', jdPrice: '14.90', marketPrice: '24.90', stock: '180', outerId: 'JM-2204-W10', series: '编码D', cost: '5.20', upc: '6901234567923', status: '上架' },
    ],
  },
};

/* ================= 商品操作日志（全流程） =================
   入口：商品详情右上「操作日志」（运营管理 / 店铺商品）；
   数据结合已开发功能聚合：商品创建发布 / 上下架操作 / 批量调价 / 标题与 SKU 修改，
   时间基于商品自身创建/上架/下架字段推导，倒序展示 */
export interface SgOpsLog {
  time: string;
  person: string;
  type: '商品创建' | '上架' | '下架' | '修改标题' | '修改价格' | '修改SKU';
  detail: string;
}
const logDay = (base: string, add: number, hm: string) => {
  const d = new Date(base.replace(' ', 'T'));
  d.setDate(d.getDate() + add);
  const p2 = (n: number) => `${n}`.padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${hm}`;
};
export function sgOpsLogOf(p: SgProduct): SgOpsLog[] {
  const create = p.createTime ?? p.publishTime ?? '2026-07-10 17:39';
  const owner = p.operator && p.operator !== '-' ? p.operator : (p.publisher || '张三');
  const logs: SgOpsLog[] = [
    { time: create, person: owner, type: '商品创建', detail: `商品创建新建并发布（${p.publishMode ?? '蜂联'}），商品ID：${p.id}` },
    { time: logDay(create, 2, '09:24'), person: '李四', type: '修改标题', detail: `标题修改为「${p.title}」` },
    { time: logDay(create, 3, '14:05'), person: '李四', type: '修改价格', detail: '批量调价（运营管理-批量操作），4 个 SKU 一口价同步调整' },
    { time: logDay(create, 5, '10:42'), person: '赵六', type: '修改SKU', detail: '修改 SKU「黑色 a款」（JSZJDAO-001）商品编码与库存' },
  ];
  if (p.shelfTime) logs.push({ time: p.shelfTime, person: owner, type: '上架', detail: `发布上架，上架店铺：${p.store}` });
  if (p.offTime) {
    logs.push({ time: p.offTime, person: p.status === 'offSystem' ? '系统' : owner, type: '下架', detail: p.offReason ?? '手动下架' });
  }
  return logs.sort((a, b) => (a.time < b.time ? 1 : -1));
}
/** 日志类型徽章色：创建/修改类橙、上架绿、下架灰 */
export const sgOpsLogCls = (t: SgOpsLog['type']) => (t === '上架' ? 'badge-green' : t === '下架' ? 'badge-gray' : 'badge-orange');

/** 销量变化节点：每个操作节点触发的销量增量与节点后累计销量（按时间正序，与日志倒序互补） */
export interface SgOpsSalesNode {
  time: string;
  person: string;
  type: SgOpsLog['type'];
  /** 本节点期间销量增量（下架后销量停增为 0） */
  delta: number;
  /** 节点后累计销量 */
  total: number;
}
const SALES_DELTA: Record<SgOpsLog['type'], number> = {
  商品创建: 0,
  上架: 86,
  修改标题: 214,
  修改价格: 452,
  修改SKU: 128,
  下架: 0,
};
export function sgOpsSalesOf(p: SgProduct): SgOpsSalesNode[] {
  const asc = [...sgOpsLogOf(p)].reverse();
  let total = 0;
  return asc.map((l) => {
    const delta = SALES_DELTA[l.type];
    total += delta;
    return { time: l.time, person: l.person, type: l.type, delta, total };
  });
}

/* ================= 调价 / 涨价记录（「是否调价」筛选 + 详情调价记录） =================
   语义：商品链接是否使用过「批量调价 / 批量涨价」功能（运营管理·店铺商品列表 → 批量操作）。
   调价/涨价仅对「出售中」链接生效，故仅在售（含审核未通过在售）商品可能有记录。
   记录含：商品上架时的初始利润率，及每次调价/涨价执行的时间、类型、改价后利润与利润率。 */
export interface SgPriceRecord {
  time: string;
  /** 类型：调价（可上可下）/ 涨价（仅上调） */
  type: '调价' | '涨价';
  /** 改价后利润（元） */
  profit: number;
  /** 改价后利润率（%） */
  rate: number;
  person: string;
}
const priceHash = (id: string) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return h; };
/** 商品上架时的初始利润率（%）：按商品ID确定性生成，锚定 12~28% */
export function sgListingRate(p: Pick<SgProduct, 'id'>): number {
  return 12 + (priceHash(p.id) % 17);
}
/** 调价/涨价记录：按商品ID确定性生成 0~3 条（非在售恒空），倒序返回（最近一次在前） */
export function sgPriceRecords(p: SgProduct): SgPriceRecord[] {
  if (p.status !== 'selling' && p.status !== 'auditFail') return [];
  const h = priceHash(p.id);
  const n = h % 4;
  if (!n) return [];
  const base = p.shelfTime ?? p.publishTime ?? '2026-06-01 10:00:00';
  const listing = sgListingRate(p);
  const baseProfit = 15 + (h % 30);
  let rate = listing;
  const recs: SgPriceRecord[] = [];
  for (let i = 0; i < n; i++) {
    const type: '调价' | '涨价' = ((h >> (i + 1)) & 1) ? '涨价' : '调价';
    const delta = type === '涨价' ? 2 + ((h >> i) % 5) : -(((h >> i) % 4) + 1);
    rate = Math.max(3, Math.min(60, rate + delta));
    /* 利润随利润率同向变动：以上架利润为基准按 rate/listing 折算，涨价利润增、调价利润减 */
    const profit = Math.round(baseProfit * (rate / listing) * 100) / 100;
    recs.push({
      time: logDay(base, 3 + i * 4, `${9 + ((h >> i) % 8)}:${(h >> i) & 1 ? '30' : '15'}:00`),
      type, profit, rate,
      person: (h >> i) & 1 ? '李四' : '张三',
    });
  }
  return recs.reverse();
}
/** 是否调价：链接是否使用过调价/涨价功能（有记录即「是」） */
export const sgHasPriceRecord = (p: SgProduct) => sgPriceRecords(p).length > 0;

/** 商品策略→报活动关联字段（活动信息/控制模式两列取数；未关联全「-」） */
export const SG_STRATEGY_ACT: Record<string, { join: string; type: string; mode: string; rate: string }> = {
  默认发布策略: { join: '-', type: '-', mode: '控活动价利润', rate: '4元' },
  高利润策略: { join: '是', type: '顺买', mode: '控活动价利润率', rate: '20%' },
};
export const SG_ACT_EMPTY = { join: '-', type: '-', mode: '-', rate: '-' };
export const sgActOf = (p: SgProduct) => SG_STRATEGY_ACT[p.strategy] ?? SG_ACT_EMPTY;
