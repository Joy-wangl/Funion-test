/* ---------- 黑品库（一级路由黑品库 · 二级各平台；V2 等级配置仍挂设置） ----------
   V1＝平台级黑品清单：限制标识＝系列编码（可多选，每系列带整系列/指定编码两档范围）／品牌／品类（品牌、品类＝系列编码的大分类，整品牌·整品类限制死，无指定编码档）＋ 加白店铺（豁免清单：选中店铺不受限，未选的本平台店铺全受限）；
   一行一标识：系列/品牌/品类各独立成条目，编码信息列前置实心类型标签（系列编码/品牌/品类）区分；
   平台维度由二级路由区分：清单/计数/检索/新增均按平台隔离，加白店铺仅可选本平台店铺；
   V2＝垃圾编码等级配置 S~D：行式条件组（订单数量/评价数量/差评率/差评数量/近X日内），命中编码由品控每日推送归档。 */
import { reactive } from 'vue';
import { shopBlCatalog, shopBlSeriesOf } from '../permission/shopBlacklistData';
import { qcShopGoods } from '../quality/qcOnlineData';

/* 黑品库二级路由＝在做平台：淘宝+天猫合并为「淘系」单路由（路由内再按平台 tab 切换），其余京喜/视频号/得物各一路由 */
export const BL_PLATS = ['淘系', '京喜', '视频号', '得物'];
/* 路由→其下平台：淘系含淘宝、天猫两平台（列表页顶部 tab 切换）；其余路由单平台（无 tab） */
export const BL_PLAT_GROUP: Record<string, string[]> = { 淘系: ['淘宝', '天猫'] };

/* ---------- V1 清单 ---------- */
/** 单个系列编码的限制范围：all=整系列（codes 空），part=系列下指定编码（codes 为受限编码） */
export interface PlatBlSeriesScope {
  name: string;
  scope: 'all' | 'part';
  codes: string[];
}
/* 品牌 / 商品品类目录（与店铺配置·限制编码配置同源口径）：品牌、品类是系列编码的大分类，
   平台级限制直接限制整个品牌 / 整个品类，不支持指定部分编码 */
export const BL_BRAND_OPTS = ['男士测试编码', '测试数据', '无需采购', '测试品牌', '保时捷入库', '罗小曼', '木兰朵', '小茶日记', '俏宝陈皮', '婧余', '恒源祥', '无', '咔巴熊', 'UIMO', '欧酷曼', '槐厅', '得力', '潮牛壹号', '天利vip', '优卓饰品', '煌上煌', '测试001', '匡匡', '★待下架-处理', '★已下架-禁用', '☆代拍产品', '☆耗材包材', '☆系统挂链', '☆供应链代发商品'];
export const BL_CAT_OPTS = ['左玉玲-品类'];
export interface PlatBlEntry {
  id: number;
  /** 归属平台（黑品库二级路由维度）：加白店铺仅可取本平台店铺 */
  platform: string;
  /** 限制标识值：系列编码（单条目单标识；一次多选添加时逐标识独立建行） */
  series: PlatBlSeriesScope[];
  /** 限制标识值：品牌（整品牌限制死，无编码范围） */
  brands: string[];
  /** 限制标识值：商品品类（整品类限制死，无编码范围） */
  cats: string[];
  /** 加白档位：all=全部店铺受限（无加白，shops 无效），part/缺省=指定加白店铺 */
  shopScope?: 'all' | 'part';
  /** 加白店铺（mvShops id）：仅这些店铺豁免不受限，本平台其余店铺均受限 */
  shops: string[];
  /** 创建信息：创建时间 / 创建人 */
  createdAt: string;
  createdBy: string;
  /** 更新信息：最近更新时间 / 操作人（保存限制配置时刷新） */
  updatedAt: string;
  updatedBy: string;
}

/* 当前登录成员（与顶栏同源）：新增与保存限制配置时记为创建人/操作人 */
const CUR_USER = '七妮妮';
const nowStr = () => new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-');

let seq = 1;
const entry = (
  platform: string,
  series: { name: string; scope?: 'all' | 'part'; codes?: string[] }[],
  shops: string[],
  extra: { shopScope?: 'all' | 'part' },
  trace: { createdAt: string; createdBy: string; updatedAt: string; updatedBy: string },
  ids?: { brands?: string[]; cats?: string[] },
): PlatBlEntry => ({
  id: seq++,
  platform,
  series: series.map((s) => ({ name: s.name, scope: s.scope === 'part' ? 'part' : 'all', codes: s.scope === 'part' ? [...(s.codes ?? [])] : [] })),
  brands: [...(ids?.brands ?? [])],
  cats: [...(ids?.cats ?? [])],
  shopScope: extra.shopScope,
  shops,
  ...trace,
});

/* 种子按平台分配：加白店铺仅取本平台店铺（all 档＝全店受限无加白）；品牌/品类各建独立条目（整品牌、整品类限制死） */
const list = reactive<PlatBlEntry[]>([
  entry('淘宝', [{ name: '户外系列', scope: 'all' }], ['s1', 's5', 's8'], {}, { createdAt: '2026-09-18 10:24:36', createdBy: '张三', updatedAt: '2026-11-12 15:08:22', updatedBy: '陈鑫' }),
  entry('淘宝', [{ name: '洗护系列', scope: 'part', codes: shopBlSeriesOf('洗护系列')?.codes.slice(0, 3) }], ['s2', 's6'], {}, { createdAt: '2026-10-08 09:12:05', createdBy: '李四', updatedAt: '2026-11-13 11:46:30', updatedBy: '李四' }),
  entry('淘宝', [{ name: '文具系列', scope: 'all' }], [], { shopScope: 'all' }, { createdAt: '2026-11-02 16:40:11', createdBy: '陈鑫', updatedAt: '2026-11-14 09:20:48', updatedBy: '张三' }),
  entry('淘宝', [], ['s1', 's8'], {}, { createdAt: '2026-11-05 11:32:09', createdBy: '李四', updatedAt: '2026-11-13 14:18:55', updatedBy: '张三' }, { brands: ['恒源祥'] }),
  entry('淘宝', [], [], { shopScope: 'all' }, { createdAt: '2026-11-07 09:26:40', createdBy: '陈鑫', updatedAt: '2026-11-14 10:42:18', updatedBy: '李四' }, { cats: ['左玉玲-品类'] }),
  entry('天猫', [{ name: '户外系列', scope: 'all' }], ['s3'], {}, { createdAt: '2026-10-21 14:02:47', createdBy: '张三', updatedAt: '2026-11-10 16:24:09', updatedBy: '张三' }),
  entry('京喜', [{ name: '洗护系列', scope: 'all' }], [], { shopScope: 'all' }, { createdAt: '2026-10-27 09:38:15', createdBy: '李四', updatedAt: '2026-11-11 14:47:52', updatedBy: '陈鑫' }),
  entry('得物', [{ name: '文具系列', scope: 'all' }], [], { shopScope: 'all' }, { createdAt: '2026-11-03 10:06:52', createdBy: '陈鑫', updatedAt: '2026-11-13 15:32:18', updatedBy: '张三' }),
  entry('视频号', [{ name: '文具系列', scope: 'part', codes: shopBlSeriesOf('文具系列')?.codes.slice(0, 2) }], ['v1'], {}, { createdAt: '2026-11-01 10:15:26', createdBy: '陈鑫', updatedAt: '2026-11-13 09:05:41', updatedBy: '李四' }),
  entry('视频号', [], ['v2'], {}, { createdAt: '2026-11-09 15:48:23', createdBy: '张三', updatedAt: '2026-11-14 11:20:36', updatedBy: '陈鑫' }, { brands: ['罗小曼'] }),
]);

export const platBlList = (platform: string): PlatBlEntry[] => list.filter((e) => e.platform === platform);
/** 清单条目总数（tab 计数）：按平台 */
export const platBlCount = (platform: string) => list.filter((e) => e.platform === platform).length;
export const platBlSearch = (platform: string, kw: string): PlatBlEntry[] => {
  const k = kw.trim().toLowerCase();
  const rows = platBlList(platform);
  if (!k) return rows;
  return rows.filter((x) =>
    x.series.some((s) => s.name.toLowerCase().includes(k) || s.codes.some((c) => c.toLowerCase().includes(k))) ||
    x.brands.some((b) => b.toLowerCase().includes(k)) ||
    x.cats.some((c) => c.toLowerCase().includes(k)),
  );
};
export const addPlatBl = (platform: string, e: { series: PlatBlSeriesScope[]; brands?: string[]; cats?: string[]; shops: string[]; shopScope?: 'all' | 'part' }) => {
  const at = nowStr();
  list.unshift({
    id: seq++,
    platform,
    series: e.series.map((s) => ({ name: s.name, scope: s.scope, codes: s.scope === 'part' ? [...s.codes] : [] })),
    brands: [...(e.brands ?? [])],
    cats: [...(e.cats ?? [])],
    shopScope: e.shopScope,
    shops: [...e.shops],
    createdAt: at, createdBy: CUR_USER, updatedAt: at, updatedBy: CUR_USER,
  });
};
export const removePlatBl = (id: number) => {
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list.splice(i, 1);
};
export const savePlatBlEntry = (id: number, patch: { series: PlatBlSeriesScope[]; brands?: string[]; cats?: string[]; shops: string[]; shopScope?: 'all' | 'part' }) => {
  const e = list.find((x) => x.id === id);
  if (!e) return;
  e.series = patch.series.map((s) => ({ name: s.name, scope: s.scope, codes: s.scope === 'part' ? [...s.codes] : [] }));
  e.brands = [...(patch.brands ?? [])];
  e.cats = [...(patch.cats ?? [])];
  e.shops = [...patch.shops];
  if (patch.shopScope) e.shopScope = patch.shopScope;
  e.updatedAt = nowStr();
  e.updatedBy = CUR_USER;
};

/* ---------- V1 母链接（商品ID）清单：整品维度限制，无限制编码范围；店铺口径同系列编码清单 ---------- */
export interface PlatBlGoodsRef { id: string; name: string; }
export interface PlatBlGoodsEntry {
  id: number;
  /** 归属平台（黑品库二级路由维度） */
  platform: string;
  /** 受限母链接（单条目单母链接；一次多选添加时逐母链接独立建行） */
  goods: PlatBlGoodsRef[];
  shopScope?: 'all' | 'part';
  shops: string[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}
const glist = reactive<PlatBlGoodsEntry[]>([]);
let gseeded = false;
const gentry = (
  platform: string,
  gi: number[],
  shops: string[],
  extra: { shopScope?: 'all' | 'part' },
  trace: { createdAt: string; createdBy: string; updatedAt: string; updatedBy: string },
): PlatBlGoodsEntry | null => {
  const goods = gi.map((i) => qcShopGoods.value[i]).filter(Boolean).map((g) => ({ id: g.id, name: g.name }));
  if (!goods.length) return null;
  return { id: seq++, platform, goods, shopScope: extra.shopScope, shops, ...trace };
};
const ensureGl = () => {
  if (gseeded) return;
  gseeded = true;
  const seeds = [
    gentry('淘宝', [1], ['s1', 's5'], {}, { createdAt: '2026-09-22 14:05:18', createdBy: '张三', updatedAt: '2026-11-11 10:32:40', updatedBy: '陈鑫' }),
    gentry('淘宝', [4], ['s2', 's6', 's8'], {}, { createdAt: '2026-10-15 11:20:07', createdBy: '李四', updatedAt: '2026-11-13 16:08:52', updatedBy: '李四' }),
    gentry('淘宝', [7], ['s2', 's6', 's8'], {}, { createdAt: '2026-10-15 11:20:07', createdBy: '李四', updatedAt: '2026-11-13 16:08:52', updatedBy: '李四' }),
    gentry('京喜', [6], [], { shopScope: 'all' }, { createdAt: '2026-11-05 09:41:33', createdBy: '陈鑫', updatedAt: '2026-11-14 08:15:26', updatedBy: '张三' }),
    gentry('得物', [2], [], { shopScope: 'all' }, { createdAt: '2026-11-06 13:22:41', createdBy: '张三', updatedAt: '2026-11-13 17:04:55', updatedBy: '李四' }),
    gentry('视频号', [3], ['v3'], {}, { createdAt: '2026-10-30 15:26:44', createdBy: '李四', updatedAt: '2026-11-12 09:58:13', updatedBy: '张三' }),
  ];
  seeds.forEach((s) => { if (s) glist.push(s); });
};
export const platGlList = (platform: string): PlatBlGoodsEntry[] => { ensureGl(); return glist.filter((e) => e.platform === platform); };
export const platGlCount = (platform: string) => { ensureGl(); return glist.filter((e) => e.platform === platform).length; };
export const platGlSearch = (platform: string, kw: string): PlatBlGoodsEntry[] => {
  ensureGl();
  const k = kw.trim().toLowerCase();
  const rows = platGlList(platform);
  if (!k) return rows;
  return rows.filter((x) => x.goods.some((g) => g.name.toLowerCase().includes(k) || g.id.toLowerCase().includes(k)));
};
/** 母链接检索候选（名称 / 商品ID 模糊匹配） */
export const platGlGoodsOptions = (): PlatBlGoodsRef[] =>
  qcShopGoods.value.map((g) => ({ id: g.id, name: g.name }));
export const addPlatGl = (platform: string, e: { goods: PlatBlGoodsRef[]; shops: string[]; shopScope?: 'all' | 'part' }) => {
  const at = nowStr();
  glist.unshift({
    id: seq++, platform, goods: e.goods.map((g) => ({ ...g })), shopScope: e.shopScope, shops: [...e.shops],
    createdAt: at, createdBy: CUR_USER, updatedAt: at, updatedBy: CUR_USER,
  });
};
export const removePlatGl = (id: number) => {
  const i = glist.findIndex((x) => x.id === id);
  if (i >= 0) glist.splice(i, 1);
};
export const savePlatGlEntry = (id: number, patch: { goods: PlatBlGoodsRef[]; shops: string[]; shopScope?: 'all' | 'part' }) => {
  const e = glist.find((x) => x.id === id);
  if (!e) return;
  e.goods = patch.goods.map((g) => ({ ...g }));
  e.shops = [...patch.shops];
  if (patch.shopScope) e.shopScope = patch.shopScope;
  e.updatedAt = nowStr();
  e.updatedBy = CUR_USER;
};

/* ---------- V2 等级配置 ---------- */
export const BL_GRADES = ['S', 'A', 'B', 'C', 'D'] as const;
export type BlGrade = (typeof BL_GRADES)[number];
export const BL_GRADE_COLOR: Record<BlGrade, string> = { S: '#f2555f', A: '#ff9f43', B: '#f7b52c', C: '#4f7cff', D: '#8b92a1' };
export interface BlCondMetric { name: string; unit: string; ops: string[] }
const NUM_OPS = ['大于', '小于', '大于等于', '小于等于'];
export const BL_COND_METRICS: BlCondMetric[] = [
  { name: '订单数量', unit: '单', ops: NUM_OPS },
  { name: '评价数量', unit: '条', ops: NUM_OPS },
  { name: '差评率', unit: '%', ops: NUM_OPS },
  { name: '差评数量', unit: '条', ops: NUM_OPS },
  /* 统计窗口行：无运算符，阈值单位＝日 */
  { name: '近X日内', unit: '日', ops: [] },
];
export const BL_METRIC_NAMES = BL_COND_METRICS.map((x) => x.name);
export const blMetricMeta = (m: string) => BL_COND_METRICS.find((x) => x.name === m) ?? BL_COND_METRICS[0];
export interface BlCondRow { key: number; conj: '且' | '或'; metric: string; op: string; v1: string }
let ck = 1;
export const blRow = (conj: '且' | '或', metric: string, op: string, v1: string): BlCondRow => ({ key: ck++, conj, metric, op, v1 });
export const blCondText = (rows: BlCondRow[]) =>
  rows.map((r, i) => `${i === 0 ? '' : ` ${r.conj} `}${r.metric === '近X日内' ? `近${r.v1}日内` : `${r.metric}${r.op}${r.v1}${blMetricMeta(r.metric).unit}`}`).join('') || '未配置条件';

export interface BlGradeRule { rows: BlCondRow[]; savedAt: string }
const rules = reactive<Record<BlGrade, BlGradeRule>>({
  S: { rows: [blRow('且', '订单数量', '大于', '300'), blRow('且', '差评率', '大于', '10'), blRow('且', '近X日内', '', '30')], savedAt: '2026-11-10 09:12:40' },
  A: { rows: [blRow('且', '订单数量', '大于', '150'), blRow('且', '差评数量', '大于', '50'), blRow('且', '近X日内', '', '30')], savedAt: '2026-11-10 09:13:22' },
  B: { rows: [blRow('且', '订单数量', '大于', '80'), blRow('且', '评价数量', '大于', '100'), blRow('且', '近X日内', '', '60')], savedAt: '2026-11-08 17:41:05' },
  C: { rows: [blRow('且', '评价数量', '小于', '30'), blRow('或', '差评率', '大于', '5'), blRow('且', '近X日内', '', '90')], savedAt: '2026-11-06 10:02:18' },
  D: { rows: [blRow('且', '订单数量', '小于', '10'), blRow('且', '近X日内', '', '180')], savedAt: '2026-10-29 15:26:47' },
});
export const blRuleOf = (g: BlGrade): BlGradeRule => rules[g];
export const blSaveRule = (g: BlGrade, rows: BlCondRow[]) => {
  rules[g].rows = rows.map((r) => ({ ...r }));
  rules[g].savedAt = new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-');
};

/* 命中垃圾编码：品控每日推送归档（按等级确定性播种）；实测值与条件维度同列回显 */
export interface BlHitRow { code: string; series: string; orders: number; reviews: number; badRate: string; pushTime: string }
export const blGradeHits = (g: BlGrade): BlHitRow[] => {
  const gi = BL_GRADES.indexOf(g);
  const out: BlHitRow[] = [];
  shopBlCatalog().forEach((s, i) => {
    if (i % 5 !== gi) return;
    s.codes.slice(gi % 2, (gi % 2) + 2).forEach((code, k) => {
      out.push({
        code,
        series: s.series,
        orders: 320 - gi * 70 + i * 13 + k * 5,
        reviews: 120 - gi * 18 + i * 7 + k * 3,
        badRate: `${12 - gi * 2 + (i % 3)}.${(i + k) % 10}%`,
        pushTime: k % 2 === 0 ? '2026-11-14 02:00:06' : '2026-11-13 02:00:11',
      });
    });
  });
  return out;
};
