/* ---------- 配置中心 · 指标配置：指标按「数据类型」配置——评价/售后为真实数据固定指标（无需大类小类），
   命中问题类＝跨大类合并的问题小类清单＋命中来源（AI分析/客服打标）；指标带自定义名称用于区分 ---------- */
import { onlineHitCats, type OnlineHitCat } from './qcOnlineData';
import { PLATFORM_PRESETS, type AuditPlat } from './qcAuditData';

export type CfgDim = '商品' | '物流' | '服务';
export const CFG_DIMS: CfgDim[] = ['商品', '物流', '服务'];
export const CFG_DIM_CN: Record<CfgDim, string> = { 商品: '商品分', 物流: '物流分', 服务: '服务分' };
/* 维度色档与权重页维度色同源 */
export const CFG_DIM_COLOR: Record<CfgDim, string> = { 商品: '#00b42a', 物流: '#ff7d00', 服务: '#f53f3f' };

/* ---------- 数据类型：差评率/物流类差评占比/服务类差评占比＝数据类型即指标（无二级指标下拉）；
   售后数据＝按归因拆分的固定指标选一；命中问题＝大类/小类自由配置。每个数据源全局只能被配置一次 ---------- */
export type CfgDType = '差评率' | '物流类差评占比' | '服务类差评占比' | '售后数据' | '命中问题';
export const CFG_DTYPES: CfgDType[] = ['差评率', '物流类差评占比', '服务类差评占比', '售后数据', '命中问题'];
/* 数据类型即指标的三个固定档：抽屉不再展示二级指标下拉 */
export const FIXED_REAL_TYPES: CfgDType[] = ['差评率', '物流类差评占比', '服务类差评占比'];
export const CFG_DTYPE_META: Record<CfgDType, { bg: string; color: string }> = {
  差评率: { bg: '#eef4ff', color: '#4f7cff' },
  物流类差评占比: { bg: '#e6fffb', color: '#0fc6c2' },
  服务类差评占比: { bg: '#ffece8', color: '#f5319d' },
  售后数据: { bg: '#fff7e8', color: '#ff7d00' },
  命中问题: { bg: '#f4edff', color: '#7c3aed' },
};

/* 真实数据类型的固定指标清单（单独成档、不需配置大类/小类） */
export interface RealMetricDef { name: string; caliber: string; }
export const REAL_METRIC_DEFS: Record<CfgDType, RealMetricDef[]> = {
  差评率: [{ name: '差评率', caliber: '差评条数 ÷ 评价总条数' }],
  物流类差评占比: [{ name: '物流类差评占比', caliber: '物流类差评条数 ÷ 评价总条数' }],
  服务类差评占比: [{ name: '服务类差评占比', caliber: '服务类差评条数 ÷ 评价总条数' }],
  售后数据: [
    { name: '售后率（排除退款）', caliber: '排除退款后的售后单量 ÷ 订单量' },
    { name: '发货后退款率', caliber: '发货后质量归因退款单 ÷ 订单量（品退）' },
    { name: '发货后退款率·物流', caliber: '发货后物流归因退款单 ÷ 订单量（物流品退/超期退款）' },
  ],
  命中问题: [],
};
export const realMetricNames = (t: CfgDType): string[] => REAL_METRIC_DEFS[t].map((m) => m.name);
export const realCaliberOf = (t: CfgDType, name: string): string =>
  REAL_METRIC_DEFS[t].find((m) => m.name === name)?.caliber ?? '';

/* 命中问题的两类数据来源：AI 自动分析 / 客服人工打标；配置支持全部或单源 */
export type HitScope = '全部' | 'AI分析' | '客服打标';
export const HIT_SCOPES: HitScope[] = ['全部', 'AI分析', '客服打标'];
export const HIT_SCOPE_LABEL: Record<HitScope, string> = { 全部: 'AI分析 + 客服打标', AI分析: '仅AI分析', 客服打标: '仅客服打标' };

/** 命中问题选中小类：sub 空＝该大类全部小类（按大类口径） */
export interface CfgHitSel { cat: string; sub: string; }
export const hitSelLabel = (h: CfgHitSel): string => (h.sub ? h.sub : `${h.cat}·全部`);

export interface CfgMetric {
  id: string;
  dim: CfgDim;
  dtype: CfgDType;
  /** 自定义指标名称：同维度多指标的区分标识 */
  name: string;
  /** 真实数据类型：固定指标名 */
  metric: string;
  /** 命中问题类：合并统计的问题小类清单（可跨大类勾选，合并为同一指标统计） */
  hits: CfgHitSel[];
  /** 命中问题类命中来源；真实数据类型不使用 */
  scope: HitScope;
  /** 维度内权重 %（同维度合计建议 100，与权重配置页指标权重同源） */
  weight: number;
  /** 满分线：实际值 ≤ 该值 得 100 分 */
  fullLine: number;
  /** 零分线：实际值 ≥ 该值 得 0 分（区间内线性折算） */
  zeroLine: number;
  /** 计算说明页示例实际值（%）：可手动改写即时重算 */
  demo: number;
  updatedAt: string;
}

export const metricNameOf = (m: Pick<CfgMetric, 'name' | 'dtype' | 'metric' | 'hits'>): string =>
  m.name || (m.dtype === '命中问题' ? (m.hits[0] ? hitSelLabel(m.hits[0]) : '未命名指标') : m.metric);
/** 数据来源列口径：命中问题＝命中来源档；真实数据＝自身数据类型 */
export const srcLabelsOf = (m: Pick<CfgMetric, 'dtype' | 'scope'>): string[] =>
  m.dtype === '命中问题' ? [HIT_SCOPE_LABEL[m.scope]] : [m.dtype];

export const hitCats = (): OnlineHitCat[] => onlineHitCats();
export const catNames = (): string[] => onlineHitCats().map((c) => c.name);
/** 大类下可配置小类（系统兜底「其它」不参与指标配置） */
export const subsOfCat = (cat: string): string[] => {
  const c = onlineHitCats().find((x) => x.name === cat);
  return c ? c.subs.filter((s) => !s.fixed).map((s) => s.name) : [];
};

const T = '2026-11-10 09:00:00';

/* 指标配置＝原权重表写死指标的配置化表达：每行映射一个稽查指标 key，权重/满分线/零分线随平台预设取数。
   命中问题行＝跨大类合并的小类清单＋命中来源档（AI分析/客服打标/全部）。 */
interface CfgSeedSpec {
  id: string; dim: CfgDim; dtype: CfgDType; name: string; metric: string; hits: CfgHitSel[]; scope: HitScope;
  indKey: string; demo: number;
}
const CFG_SEED_SPECS: CfgSeedSpec[] = [
  { id: 'cfg-prod-badrate', dim: '商品', dtype: '差评率', name: '商品差评率', metric: '差评率', hits: [], scope: '全部', indKey: 'prod-badrate', demo: 3.6 },
  { id: 'cfg-prod-after', dim: '商品', dtype: '售后数据', name: '商品售后率', metric: '售后率（排除退款）', hits: [], scope: '全部', indKey: 'prod-after', demo: 1.8 },
  { id: 'cfg-prod-refund', dim: '商品', dtype: '售后数据', name: '商品品退率', metric: '发货后退款率', hits: [], scope: '全部', indKey: 'prod-prerefund', demo: 1.2 },
  {
    id: 'cfg-prod-quality', dim: '商品', dtype: '命中问题', name: '商品质量命中', metric: '', scope: '全部', indKey: 'prod-chatq', demo: 4.8,
    hits: [{ cat: '商品质量问题', sub: '有异味/刺鼻气味' }, { cat: '商品质量问题', sub: '做工瑕疵（开线/毛边/划痕/变形）' }],
  },
  { id: 'cfg-logi-badrate', dim: '物流', dtype: '物流类差评占比', name: '物流差评占比', metric: '物流类差评占比', hits: [], scope: '全部', indKey: 'logi-badrate', demo: 1.0 },
  {
    id: 'cfg-logi-chat', dim: '物流', dtype: '命中问题', name: '物流配送命中', metric: '', scope: 'AI分析', indKey: 'logi-chat', demo: 2.7,
    hits: [{ cat: '物流配送问题', sub: '物流停滞/长时间不更新' }, { cat: '物流配送问题', sub: '快递丢件/全程未收到' }],
  },
  { id: 'cfg-logi-refund', dim: '物流', dtype: '售后数据', name: '物流品退率', metric: '发货后退款率·物流', hits: [], scope: '全部', indKey: 'logi-postrefund', demo: 1.4 },
  { id: 'cfg-serv-badrate', dim: '服务', dtype: '服务类差评占比', name: '服务差评占比', metric: '服务类差评占比', hits: [], scope: '全部', indKey: 'serv-badrate', demo: 3.1 },
  {
    id: 'cfg-serv-chat', dim: '服务', dtype: '命中问题', name: '服务体验命中', metric: '', scope: '客服打标', indKey: 'serv-chat', demo: 3.2,
    hits: [{ cat: '服务体验问题', sub: '客服回复慢/服务态度差' }, { cat: '服务体验问题', sub: '售后推诿/问题无跟进' }],
  },
];

const seedOf = (p: AuditPlat): CfgMetric[] => {
  const inds = PLATFORM_PRESETS[p].indicators;
  return CFG_SEED_SPECS.map((s) => {
    const ind = inds.find((x) => x.key === s.indKey);
    return {
      id: s.id, dim: s.dim, dtype: s.dtype, name: s.name, metric: s.metric,
      hits: s.hits.map((h) => ({ ...h })), scope: s.scope,
      weight: ind?.weight ?? 0, fullLine: ind?.fullLine ?? 0, zeroLine: ind?.zeroLine ?? 0,
      demo: s.demo, updatedAt: T,
    } as CfgMetric;
  });
};

export const DEFAULT_CFG_METRICS: CfgMetric[] = seedOf('淘宝');

/* 配置按平台分键存储：funion:metricCfgV3:<平台>（V2 为单大类单小类+数据来源多选旧模型，视为过期不复用） */
const CFG_KEY = (p: AuditPlat) => `funion:metricCfgV3:${p}`;
export const seedCfgMetrics = (p: AuditPlat): CfgMetric[] => seedOf(p);
/* 旧档迁移：①「评价数据」按其指标名拆到独立数据类型（差评数量并入差评率），固定档指标名＝数据类型名；
   ②物流维旧「发货后退款率」改为「发货后退款率·物流」，与商品维同指标区分（数据源全局唯一） */
const LEGACY_EVAL: Record<string, CfgDType> = { 差评数量: '差评率', 差评率: '差评率', 物流类差评占比: '物流类差评占比', 服务类差评占比: '服务类差评占比' };
const migrate = (list: CfgMetric[]): CfgMetric[] => list.map((m) => {
  if ((m.dtype as string) === '评价数据') {
    const dt = LEGACY_EVAL[m.metric] ?? '差评率';
    return { ...m, dtype: dt, metric: dt };
  }
  if (m.dim === '物流' && m.metric === '发货后退款率') return { ...m, metric: '发货后退款率·物流' };
  return m;
});
export const loadCfgMetrics = (p: AuditPlat): CfgMetric[] => {
  try {
    const raw = localStorage.getItem(CFG_KEY(p));
    if (raw) {
      const list = JSON.parse(raw) as CfgMetric[];
      if (Array.isArray(list) && list.length && list.every((x) => x && typeof x.weight === 'number' && typeof x.dtype === 'string' && typeof x.name === 'string' && Array.isArray(x.hits))) return migrate(list);
    }
  } catch { /* 损坏回退种子 */ }
  return seedOf(p);
};
export const saveCfgMetrics = (p: AuditPlat, list: CfgMetric[]) => localStorage.setItem(CFG_KEY(p), JSON.stringify(list));
