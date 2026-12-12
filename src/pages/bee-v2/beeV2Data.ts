/* 蜜蜂投流v2 数据层：毛利口径双ROI＋盈亏＋智能停投决策引擎（字段对齐微信营销开放接口）
   口径：结算成交 = 成交金额(order_amount) − 退款金额(refund_amount)；毛利额 = 结算成交 × 毛利率；盈亏 = 毛利额 − 消耗(cost)；
   成交ROI = 成交金额 / 消耗（平台口径，含退款）；毛利ROI = 毛利额 / 消耗（结算口径）；保本ROI = 1 / 毛利率。
   判定：毛利ROI < 保本ROI×止损系数 → 建议止损；介于止损线与目标线 → 观察；≥ 目标线 → 继续投放。
   硬止损：无消耗超阈值 / 日预算(daily_budget)撞线且计划开启自动关停 → 建议止损，不受热点保护。
   热点窗口保护：命中生效热点类目的计划，ROI 止损降级为观察。 */
import { reactive, ref, watch } from 'vue';
import type { DateRange, RangeKey } from '../quality/qcCenterData';

export const TODAY = '2026-11-24';
export const MIN_DATE = '2026-11-01';

export type PlanStatus = '投放中' | '已暂停' | '已结束';
export type AdviceKind = 'stop' | 'watch' | 'keep' | 'na';
/* 转化链路（视频号广告投放分析框架·平台场）：企微私域链路沉淀客户赚复购，支撑两层ROI算账 */
export type ConvLink = '小店商详' | '直播间' | '企微私域' | '小程序';
export const CONV_LINKS: ConvLink[] = ['小店商详', '直播间', '企微私域', '小程序'];

export interface BeePlan {
  id: string;
  name: string;
  goodsId: string;
  goodsName: string;
  seriesCode: string;
  store: string;
  category: string;
  target: string;
  account: string;
  accType: string;
  dept: string;
  status: PlanStatus;
  budget: number;
  bid: number;
  spend: number;
  gmv: number;
  orders: number;
  dealOrders: number;
  clicks: number;
  views: number;
  refund: number;
  margin: number;
  idleHours: number;
  autoStopOn: boolean;
  autoStopRule: string;
  dataDate: string;
  updatedAt: string;
  createdAt: string;
  remark: string;
  packageId?: string;
  convLink: ConvLink;
  /** 私域沉淀率（成交单中沉淀到企微的比例，0–1） */
  privRate: number;
  /** 私域单客复购毛利（元） */
  ltvGross: number;
}

export interface BeeStrategy {
  autoStop: boolean;
  stopCoef: number;
  targetProfit: number;
  idleStopHours: number;
  minSpend: number;
  hotProtect: boolean;
  /** 私域LTV计入判定：开启后企微私域链路计划按两层口径判定（默认关，仅首单毛利） */
  ltvJudge: boolean;
}

export interface BeeTopic {
  id: string;
  tid: string;
  name: string;
  platform: string;
  source: string;
  heat: number;
  trend: 'up' | 'down' | 'flat';
  strength: number;
  play: number;
  discuss: number;
  searchWow: number;
  lastYear: number;
  drive: string;
  categories: string[];
  windowStart: string;
  windowEnd: string;
  enabled: boolean;
  spark: number[];
  spark30: number[];
  sparkLY: number[];
  spark12: number[];
  desc: string;
}

export const HOT_DRIVES = ['预警驱动', '季节驱动', '活动驱动', '节点驱动', '内容驱动'];
export const HOT_PLATS = ['微博', '抖音', '小红书', '视频号', '快手'];
export const windowDaysOf = (t: BeeTopic) =>
  Math.round((new Date(t.windowEnd).getTime() - new Date(t.windowStart).getTime()) / 86400000) + 1;

/* 确定性曲线生成：同一种子同一形状，刷新/重开不漂移 */
const hashOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const rngOf = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const mkSeries = (id: string, n: number, shape: 'up' | 'down' | 'flat' | 'season', end: number): number[] => {
  const rnd = rngOf(hashOf(id));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const base = shape === 'up' ? end * (0.3 + 0.7 * t * t)
      : shape === 'down' ? end * (1.4 - 0.4 * t)
        : shape === 'flat' ? end * (0.92 + 0.08 * t)
          : end * (0.3 + 0.9 * Math.sin(Math.PI * t));
    out.push(Math.round(base * (0.94 + rnd() * 0.12) * 10) / 10);
  }
  if (shape !== 'season') out[n - 1] = end;
  return out;
};

export interface BeeLog {
  id: number;
  time: string;
  plan: string;
  action: string;
  detail: string;
}

/* ---------- 计算口径（退款结算：毛利只认扣退款后的真实成交） ---------- */
export const settledOf = (p: { gmv: number; refund: number }) => Math.max(0, p.gmv - p.refund);
export const grossOf = (p: { gmv: number; refund: number; margin: number }) => settledOf(p) * p.margin;
export const pnlOf = (p: { gmv: number; refund: number; margin: number; spend: number }) => grossOf(p) - p.spend;
export const roiDealOf = (p: { gmv: number; spend: number }) => (p.spend > 0 ? p.gmv / p.spend : 0);
export const roiGrossOf = (p: { gmv: number; refund: number; margin: number; spend: number }) => (p.spend > 0 ? grossOf(p) / p.spend : 0);
export const breakevenOf = (p: { margin: number }) => (p.margin > 0 ? 1 / p.margin : Infinity);
export const stopLineOf = (p: BeePlan, s: BeeStrategy) => breakevenOf(p) * s.stopCoef;
export const keepLineOf = (p: BeePlan, s: BeeStrategy) => breakevenOf(p) * (1 + s.targetProfit);
export const convCostOf = (p: { spend: number; dealOrders: number }) => (p.dealOrders > 0 ? p.spend / p.dealOrders : 0);
export const grossPerOrderOf = (p: { gmv: number; refund: number; margin: number; dealOrders: number }) => (p.dealOrders > 0 ? grossOf(p) / p.dealOrders : 0);
export const cpcOf = (p: { spend: number; clicks: number }) => (p.clicks > 0 ? p.spend / p.clicks : 0);
export const ctrOf = (p: { views: number; clicks: number }) => (p.views > 0 ? p.clicks / p.views : 0);
export const budgetPctOf = (p: BeePlan) => (p.budget > 0 ? p.spend / p.budget : 0);
export const bidUnitOf = (target: string) => (target === '商品点击' ? '/点击' : target === '商品成交' ? '/成交单' : '/预约');

/* ---------- 两层算账（首单ROI + 私域LTV ROI）：首单常保本微亏，利润赚在私域复购 ---------- */
export const hasPrivOf = (p: BeePlan) => p.convLink === '企微私域' && p.privRate > 0 && p.ltvGross > 0;
export const privOrdersOf = (p: BeePlan) => p.dealOrders * p.privRate;
export const privGrossOf = (p: BeePlan) => (hasPrivOf(p) ? privOrdersOf(p) * p.ltvGross : 0);
export const roiLtvOf = (p: BeePlan) => (p.spend > 0 ? (grossOf(p) + privGrossOf(p)) / p.spend : 0);
export const pnlLtvOf = (p: BeePlan) => grossOf(p) + privGrossOf(p) - p.spend;

/* ---------- 时间范围（品控 QcRangeToggle 同构：快捷档＋自定义日历） ---------- */
export const B2_RANGE_LABELS: { key: RangeKey; label: string }[] = [
  { key: 'today', label: '今日' },
  { key: '7d', label: '近7天' },
  { key: '30d', label: '近30天' },
  { key: 'custom', label: '自定义' },
];
const shiftDays = (iso: string, n: number) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + n);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const rangeWindowOf = (key: RangeKey, custom: DateRange): DateRange => {
  if (key === 'today') return { start: TODAY, end: TODAY };
  if (key === '7d') return { start: shiftDays(TODAY, -6), end: TODAY };
  if (key === '30d') return { start: MIN_DATE, end: TODAY };
  return custom;
};

export const fmtMoney = (n: number) => `￥${n.toFixed(1)}`;
export const fmtRoi = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : '—');
export const fmtPct = (n: number) => `${(n * 100).toFixed(0)}%`;
export const fmtIdle = (h: number) => {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${hh}时${mm}分`;
};

/* ---------- 智能停投判定 ---------- */
export type EvTone = 'danger' | 'warn' | 'ok' | 'info' | 'mute';
export interface EvChip { k: string; v: string; tone: EvTone }
export interface Advice {
  kind: AdviceKind;
  label: string;
  reason: string;
  hot?: string;
  lines: string[];
  ev: EvChip[];
}

export const activeTopicOf = (p: BeePlan, topics: BeeTopic[], s: BeeStrategy): BeeTopic | undefined => {
  if (!s.hotProtect) return undefined;
  return topics.find((t) => t.enabled && TODAY >= t.windowStart && TODAY <= t.windowEnd && t.categories.includes(p.category));
};

export const judge = (p: BeePlan, s: BeeStrategy, topics: BeeTopic[]): Advice => {
  if (p.status !== '投放中') {
    return { kind: 'na', label: p.status === '已暂停' ? '已停投' : '已结束', reason: '非投放中计划不参与智能判定', lines: [], ev: [{ k: '计划状态', v: p.status, tone: 'mute' }, { k: '智能判定', v: '不参与', tone: 'mute' }] };
  }
  const breakeven = breakevenOf(p);
  const roiG = roiGrossOf(p);
  const ltvOn = s.ltvJudge && hasPrivOf(p);
  const roiEff = ltvOn ? roiLtvOf(p) : roiG;
  const roiLabel = ltvOn ? '私域LTV ROI' : '毛利ROI';
  const pnlEff = ltvOn ? pnlLtvOf(p) : pnlOf(p);
  const stopLine = stopLineOf(p, s);
  const keepLine = keepLineOf(p, s);
  const hot = activeTopicOf(p, topics, s);
  const settled = settledOf(p);
  const lines = [
    ...(p.refund > 0 ? [`结算成交 = 成交金额 ${fmtMoney(p.gmv)} − 退款金额 ${fmtMoney(p.refund)} = ${fmtMoney(settled)}`] : []),
    `毛利额 = ${p.refund > 0 ? '结算成交' : '成交金额'} ${fmtMoney(p.refund > 0 ? settled : p.gmv)} × 毛利率 ${fmtPct(p.margin)} = ${fmtMoney(grossOf(p))}`,
    `盈亏 = 毛利额 − 消耗 ${fmtMoney(p.spend)} = ${pnlOf(p) >= 0 ? '+' : ''}${fmtMoney(pnlOf(p))}`,
    `成交ROI ${fmtRoi(roiDealOf(p))} · 毛利ROI ${fmtRoi(roiG)} · 保本ROI ${fmtRoi(breakeven)}`,
    `止损线 = 保本ROI × ${s.stopCoef.toFixed(2)} = ${fmtRoi(stopLine)}；目标线 = 保本ROI × (1 + ${fmtPct(s.targetProfit)}) = ${fmtRoi(keepLine)}`,
    ...(p.dealOrders > 0 ? [`转化成本 = 消耗 / 成交单数 ${p.dealOrders} = ${fmtMoney(convCostOf(p))} · 单均毛利 ${fmtMoney(grossPerOrderOf(p))}`] : []),
    ...(ltvOn ? [`两层口径：私域复购毛利 ${fmtMoney(privGrossOf(p))} 计入判定 → 私域LTV ROI ${fmtRoi(roiEff)}（首单毛利ROI ${fmtRoi(roiG)}）· 两层盈亏 ${pnlEff >= 0 ? '+' : ''}${fmtMoney(pnlEff)}`] : []),
  ];
  if (p.idleHours >= s.idleStopHours) {
    return { kind: 'stop', label: '建议止损', reason: `无消耗 ${fmtIdle(p.idleHours)} ≥ 阈值 ${fmtIdle(s.idleStopHours)}，流量已断`, lines, ev: [{ k: '无消耗', v: fmtIdle(p.idleHours), tone: 'danger' }, { k: '阈值', v: fmtIdle(s.idleStopHours), tone: 'mute' }, { k: '流量', v: '已断', tone: 'danger' }] };
  }
  if (p.autoStopOn && p.spend >= p.budget) {
    return { kind: 'stop', label: '建议止损', reason: `预算撞线：消耗 ${fmtMoney(p.spend)} 已达日预算 ${fmtMoney(p.budget)}，平台自动关停`, lines, ev: [{ k: '消耗', v: fmtMoney(p.spend), tone: 'danger' }, { k: '日预算', v: fmtMoney(p.budget), tone: 'mute' }, { k: '平台', v: '自动关停', tone: 'warn' }] };
  }
  if (p.spend < s.minSpend) {
    return { kind: 'watch', label: '观察', reason: `消耗 ${fmtMoney(p.spend)} 未达门槛 ${fmtMoney(s.minSpend)}，样本不足暂缓判定`, lines, ev: [{ k: '消耗', v: fmtMoney(p.spend), tone: 'warn' }, { k: '门槛', v: fmtMoney(s.minSpend), tone: 'mute' }, { k: '样本', v: '不足暂缓判定', tone: 'warn' }] };
  }
  if (roiEff < stopLine) {
    if (hot) {
      return { kind: 'watch', label: '观察', reason: `${roiLabel} ${fmtRoi(roiEff)} 低于止损线 ${fmtRoi(stopLine)}，命中热点「${hot.name}」窗口保护`, hot: hot.name, lines, ev: [{ k: roiLabel, v: fmtRoi(roiEff), tone: 'danger' }, { k: '止损线', v: fmtRoi(stopLine), tone: 'mute' }, { k: '热点保护', v: hot.name, tone: 'info' }] };
    }
    return { kind: 'stop', label: '建议止损', reason: `${roiLabel} ${fmtRoi(roiEff)} < 止损线 ${fmtRoi(stopLine)}，盈亏 ${fmtMoney(pnlEff)}`, lines, ev: [{ k: roiLabel, v: fmtRoi(roiEff), tone: 'danger' }, { k: '止损线', v: fmtRoi(stopLine), tone: 'mute' }, { k: '盈亏', v: fmtMoney(pnlEff), tone: 'danger' }] };
  }
  if (roiEff < keepLine) {
    return { kind: 'watch', label: '观察', reason: `${roiLabel} ${fmtRoi(roiEff)} 介于止损线 ${fmtRoi(stopLine)} 与目标线 ${fmtRoi(keepLine)} 之间`, hot: hot?.name, lines, ev: [{ k: roiLabel, v: fmtRoi(roiEff), tone: 'warn' }, { k: '止损线', v: fmtRoi(stopLine), tone: 'mute' }, { k: '目标线', v: fmtRoi(keepLine), tone: 'mute' }] };
  }
  return { kind: 'keep', label: '继续投放', reason: `${roiLabel} ${fmtRoi(roiEff)} ≥ 目标线 ${fmtRoi(keepLine)}，盈亏 +${fmtMoney(pnlEff)}`, hot: hot?.name, lines, ev: [{ k: roiLabel, v: fmtRoi(roiEff), tone: 'ok' }, { k: '目标线', v: fmtRoi(keepLine), tone: 'mute' }, { k: '盈亏', v: `+${fmtMoney(pnlEff)}`, tone: 'ok' }] };
};

/* ---------- 种子数据（商品/店铺沿用蜜蜂智投·商品卡投放数据；系列编码对齐智能运营中心 XL- 口径） ---------- */
export const STORES = ['朋意瑞鹤家居好物', '真子佑冯五金店', '朋意绾羌百货店', '首力茹愕小店'];
export const TARGETS = ['商品点击', '商品成交', '直播预约'];
export const CATEGORIES = ['电竞外设', '家清劳保', '保暖防护', '家居收纳'];

const seedPlans = (): BeePlan[] => [
  {
    id: '7460978231', name: '手指套-商品点击', goodsId: '100091372845', goodsName: '手指套', seriesCode: 'XL-20261107-013',
    store: '朋意瑞鹤家居好物', category: '电竞外设', target: '商品点击', account: '18279169830', accType: '视频号',
    dept: '运营一部 / 王强', status: '投放中', budget: 500, bid: 1.2, spend: 216.4, gmv: 510.9, orders: 5, dealOrders: 2,
    clicks: 156, views: 2432, refund: 0, margin: 0.42, idleHours: 0, autoStopOn: true, autoStopRule: '消耗达500元自动关停',
    dataDate: TODAY, updatedAt: '2026-11-24 23:59:59', createdAt: '2026-11-24 09:20:15', remark: '',
    convLink: '小店商详', privRate: 0, ltvGross: 0,
  },
  {
    id: '7460978232', name: '银丝手套-商品成交', goodsId: '100091372846', goodsName: '银丝手套', seriesCode: 'XL-20261107-014',
    store: '真子佑冯五金店', category: '家清劳保', target: '商品成交', account: '18279169830', accType: '视频号',
    dept: '运营一部 / 王强', status: '投放中', budget: 300, bid: 18, spend: 300, gmv: 483.9, orders: 6, dealOrders: 3,
    clicks: 89, views: 1567, refund: 45.2, margin: 0.75, idleHours: 0, autoStopOn: true, autoStopRule: '消耗达300元自动关停',
    dataDate: TODAY, updatedAt: '2026-11-24 23:59:59', createdAt: '2026-11-24 08:00:02', remark: '',
    convLink: '小店商详', privRate: 0, ltvGross: 0,
  },
  {
    id: '7460978233', name: '保暖口罩-直播预约', goodsId: '100091372851', goodsName: '保暖口罩', seriesCode: 'XL-20261108-021',
    store: '朋意绾羌百货店', category: '保暖防护', target: '直播预约', account: '18279169830', accType: '小店',
    dept: '运营二部 / 李娟', status: '已暂停', budget: 400, bid: 15, spend: 108.7, gmv: 37.6, orders: 1, dealOrders: 0,
    clicks: 42, views: 861, refund: 0, margin: 0.55, idleHours: 1.4, autoStopOn: false, autoStopRule: '未设置',
    dataDate: '2026-11-23', updatedAt: '2026-11-23 23:59:59', createdAt: '2026-11-23 10:30:48', remark: '待支付',
    convLink: '直播间', privRate: 0, ltvGross: 0,
  },
  {
    id: '7460978241', name: '加热鞋垫-商品成交', goodsId: '100091372862', goodsName: '加热鞋垫', seriesCode: 'XL-20261112-034',
    store: '朋意瑞鹤家居好物', category: '保暖防护', target: '商品成交', account: '18279169830', accType: '视频号',
    dept: '运营一部 / 王强', status: '投放中', budget: 600, bid: 16, spend: 156.2, gmv: 620.4, orders: 9, dealOrders: 7,
    clicks: 203, views: 3120, refund: 0, margin: 0.62, idleHours: 0, autoStopOn: true, autoStopRule: '消耗达600元自动关停',
    dataDate: TODAY, updatedAt: '2026-11-24 23:59:59', createdAt: '2026-11-24 07:45:10', remark: '',
    convLink: '企微私域', privRate: 0.35, ltvGross: 150,
  },
  {
    id: '7460978245', name: '桌面收纳架-商品成交', goodsId: '100091372867', goodsName: '桌面收纳架', seriesCode: 'XL-20261113-041',
    store: '首力茹愕小店', category: '家居收纳', target: '商品成交', account: '18279169830', accType: '小店',
    dept: '运营二部 / 李娟', status: '投放中', budget: 200, bid: 14, spend: 88.5, gmv: 132.3, orders: 3, dealOrders: 2,
    clicks: 76, views: 1204, refund: 0, margin: 0.6, idleHours: 0, autoStopOn: false, autoStopRule: '未设置',
    dataDate: TODAY, updatedAt: '2026-11-24 23:59:59', createdAt: '2026-11-24 10:12:33', remark: '',
    convLink: '企微私域', privRate: 0.5, ltvGross: 120,
  },
  {
    id: '7460978248', name: '懒人手机支架-直播预约', goodsId: '100091372870', goodsName: '懒人手机支架', seriesCode: 'XL-20261115-052',
    store: '朋意绾羌百货店', category: '家居收纳', target: '直播预约', account: '18279169830', accType: '小店',
    dept: '运营二部 / 李娟', status: '投放中', budget: 300, bid: 12, spend: 45, gmv: 96.2, orders: 2, dealOrders: 1,
    clicks: 38, views: 690, refund: 0, margin: 0.58, idleHours: 0.3, autoStopOn: false, autoStopRule: '未设置',
    dataDate: TODAY, updatedAt: '2026-11-24 23:59:59', createdAt: '2026-11-24 11:05:27', remark: '',
    convLink: '直播间', privRate: 0, ltvGross: 0,
  },
  {
    id: '7460978252', name: '保暖护膝-商品成交', goodsId: '100091372875', goodsName: '保暖护膝', seriesCode: 'XL-20261118-063',
    store: '朋意瑞鹤家居好物', category: '保暖防护', target: '商品成交', account: '18279169830', accType: '视频号',
    dept: '运营一部 / 王强', status: '投放中', budget: 500, bid: 17, spend: 198.3, gmv: 236.1, orders: 4, dealOrders: 3,
    clicks: 112, views: 1830, refund: 0, margin: 0.52, idleHours: 0, autoStopOn: true, autoStopRule: '消耗达500元自动关停',
    dataDate: TODAY, updatedAt: '2026-11-24 23:59:59', createdAt: '2026-11-24 09:02:41', remark: '',
    convLink: '小店商详', privRate: 0, ltvGross: 0,
  },
  {
    id: '7460978256', name: '银丝洗碗巾-商品点击', goodsId: '100091372880', goodsName: '银丝洗碗巾', seriesCode: 'XL-20261119-071',
    store: '真子佑冯五金店', category: '家清劳保', target: '商品点击', account: '18279169830', accType: '视频号',
    dept: '运营一部 / 王强', status: '投放中', budget: 200, bid: 1.1, spend: 62.4, gmv: 88.6, orders: 2, dealOrders: 1,
    clicks: 51, views: 940, refund: 0, margin: 0.65, idleHours: 3.5, autoStopOn: true, autoStopRule: '消耗达200元自动关停',
    dataDate: TODAY, updatedAt: '2026-11-24 20:31:05', createdAt: '2026-11-24 08:30:00', remark: '',
    convLink: '小店商详', privRate: 0, ltvGross: 0,
  },
  {
    id: '7460978260', name: '暖手宝-商品点击', goodsId: '100091372883', goodsName: '暖手宝', seriesCode: 'XL-20261110-028',
    store: '首力茹愕小店', category: '保暖防护', target: '商品点击', account: '18279169830', accType: '小店',
    dept: '运营二部 / 李娟', status: '已结束', budget: 300, bid: 1.3, spend: 300, gmv: 412.5, orders: 7, dealOrders: 5,
    clicks: 187, views: 2755, refund: 0, margin: 0.5, idleHours: 0, autoStopOn: true, autoStopRule: '消耗达300元自动关停',
    dataDate: '2026-11-20', updatedAt: '2026-11-20 16:15:10', createdAt: '2026-11-20 08:00:02', remark: '自动关停已触发',
    convLink: '小店商详', privRate: 0, ltvGross: 0,
  },
];

export const DEFAULT_STRATEGY: BeeStrategy = {
  autoStop: true,
  stopCoef: 0.8,
  targetProfit: 0.15,
  idleStopHours: 2,
  minSpend: 50,
  hotProtect: true,
  ltvJudge: false,
};

const TOPIC_SOURCE: Record<string, string> = {
  微博: '微博热搜榜', 抖音: '抖音挑战页', 小红书: '小红书话题页', 视频号: '视频号热点榜', 快手: '快手热榜',
};

type TopicSeed = Omit<BeeTopic, 'source' | 'spark30' | 'sparkLY' | 'spark12'>;
const TOPIC_SEED: TopicSeed[] = [
  {
    id: 't-hanchao', tid: 'HT-2611-001', name: '寒潮来袭·保暖黑科技', platform: '微博', heat: 98.6, trend: 'up',
    strength: 0.86, play: 9.6, discuss: 86, searchWow: 210, lastYear: 61.2, drive: '预警驱动',
    categories: ['保暖防护'], windowStart: '2026-11-20', windowEnd: '2026-12-05', enabled: true,
    spark: [42, 48, 55, 61, 70, 82, 91, 98.6],
    desc: '中央气象台寒潮橙色预警，保暖类目搜索量周环比 +210%，口罩/护膝/鞋垫进入流量红利窗口。',
  },
  {
    id: 't-dasaichu', tid: 'HT-2611-002', name: '年终大扫除挑战', platform: '抖音', heat: 87.3, trend: 'up',
    strength: 0.612, play: 12.8, discuss: 124, searchWow: 165, lastYear: 54.8, drive: '内容驱动',
    categories: ['家清劳保'], windowStart: '2026-11-15', windowEnd: '2026-12-15', enabled: true,
    spark: [30, 36, 41, 52, 58, 66, 79, 87.3],
    desc: '#年终大扫除 话题播放 12.8 亿，清洁劳保用品进入囤货窗口，银丝手套/洗碗巾内容转化率走高。',
  },
  {
    id: 't-dianjing', tid: 'HT-2611-003', name: '电竞上分装备党', platform: '小红书', heat: 72.1, trend: 'flat',
    strength: 0.02, play: 3.2, discuss: 45, searchWow: 38, lastYear: 68.4, drive: '节点驱动',
    categories: ['电竞外设'], windowStart: '2026-11-01', windowEnd: '2026-11-22', enabled: true,
    spark: [55, 60, 58, 64, 66, 70, 71, 72.1],
    desc: 'S15 赛季末冲分潮收尾，窗口已于 11-22 结束，指套/外设类计划回归毛利口径判定。',
  },
  {
    id: 't-fanchang', tid: 'HT-2611-004', name: '双十一返场捡漏', platform: '视频号', heat: 64.8, trend: 'down',
    strength: -0.18, play: 5.8, discuss: 62, searchWow: -12, lastYear: 79.5, drive: '活动驱动',
    categories: ['家居收纳', '保暖防护'], windowStart: '2026-11-12', windowEnd: '2026-11-20', enabled: true,
    spark: [88, 92, 85, 79, 74, 70, 67, 64.8],
    desc: '返场流量收尾，窗口已结束，历史命中计划不再享受保护。',
  },
  {
    id: 't-nianhuo', tid: 'HT-2611-005', name: '年货节预热·冬季囤货', platform: '抖音', heat: 58.2, trend: 'up',
    strength: 0.44, play: 2.4, discuss: 31, searchWow: 57, lastYear: 40.1, drive: '活动驱动',
    categories: ['保暖防护', '家居收纳'], windowStart: '2026-12-01', windowEnd: '2026-12-20', enabled: false,
    spark: [12, 16, 22, 28, 35, 43, 51, 58.2],
    desc: '年货节招商启动，冬季囤货心智提前布局，窗口 12-01 开启后可启用保护。',
  },
  {
    id: 't-shuang11sn', tid: 'HT-2611-006', name: '双十一收纳好物清单', platform: '视频号', heat: 83.6, trend: 'down',
    strength: -0.4, play: 6.4, discuss: 71, searchWow: -35, lastYear: 88.1, drive: '活动驱动',
    categories: ['家居收纳'], windowStart: '2026-11-01', windowEnd: '2026-11-11', enabled: true,
    spark: [92, 96, 90, 86, 84, 82, 80, 83.6],
    desc: '大促收尾清单类内容回落，收纳类目回归日销毛利口径，历史命中不再保护。',
  },
  {
    id: 't-huanyi', tid: 'HT-2611-007', name: '换季衣橱整理术', platform: '小红书', heat: 70.5, trend: 'up',
    strength: 0.52, play: 2.6, discuss: 33, searchWow: 48, lastYear: 62.8, drive: '季节驱动',
    categories: ['家居收纳'], windowStart: '2026-11-28', windowEnd: '2026-12-12', enabled: true,
    spark: [22, 28, 35, 42, 50, 58, 65, 70.5],
    desc: '气温跳水带动换季整理内容起量，窗口 11-28 开启，收纳架/压缩袋可提前布局。',
  },
  {
    id: 't-huaxue', tid: 'HT-2611-008', name: '滑雪开板季装备', platform: '抖音', heat: 74.2, trend: 'up',
    strength: 0.63, play: 3.4, discuss: 47, searchWow: 62, lastYear: 55.4, drive: '季节驱动',
    categories: ['保暖防护'], windowStart: '2026-12-05', windowEnd: '2026-12-25', enabled: false,
    spark: [18, 24, 31, 40, 49, 58, 67, 74.2],
    desc: '北方雪场陆续开板，护具/保暖装备搜索抬头，窗口 12-05 开启后可启用保护。',
  },
  {
    id: 't-lidong', tid: 'HT-2611-009', name: '立冬进补穿搭', platform: '微博', heat: 66.9, trend: 'down',
    strength: -0.31, play: 3.0, discuss: 40, searchWow: -26, lastYear: 72.3, drive: '季节驱动',
    categories: ['保暖防护'], windowStart: '2026-11-05', windowEnd: '2026-11-12', enabled: false,
    spark: [78, 82, 76, 72, 70, 68, 66, 66.9],
    desc: '立冬节点热度已过峰，保暖穿搭内容回落，窗口已结束不再参与保护。',
  },
  {
    id: 't-s15', tid: 'HT-2611-010', name: 'S15 总决赛复盘', platform: '快手', heat: 55.4, trend: 'down',
    strength: -0.22, play: 4.1, discuss: 58, searchWow: -18, lastYear: 63.0, drive: '节点驱动',
    categories: ['电竞外设'], windowStart: '2026-11-08', windowEnd: '2026-11-16', enabled: true,
    spark: [80, 86, 74, 66, 60, 57, 54, 55.4],
    desc: '总决赛复盘二创集中释放后回落，外设类内容转化回归常态毛利口径。',
  },
  {
    id: 't-chufang', tid: 'HT-2611-011', name: '厨房油污清洁妙招', platform: '快手', heat: 61.7, trend: 'flat',
    strength: 0.01, play: 2.2, discuss: 27, searchWow: 3, lastYear: 58.6, drive: '内容驱动',
    categories: ['家清劳保'], windowStart: '2026-10-25', windowEnd: '2026-11-10', enabled: true,
    spark: [58, 60, 59, 61, 62, 60, 61, 61.7],
    desc: '清洁妙招长尾内容稳定带货，窗口已结束，家清类计划按毛利口径判定。',
  },
  {
    id: 't-kaixue', tid: 'HT-2611-012', name: '开学季宿舍改造', platform: '小红书', heat: 46.5, trend: 'flat',
    strength: -0.04, play: 1.8, discuss: 22, searchWow: 6, lastYear: 51.2, drive: '季节驱动',
    categories: ['家居收纳'], windowStart: '2026-08-20', windowEnd: '2026-09-10', enabled: true,
    spark: [50, 52, 49, 48, 47, 46, 46, 46.5],
    desc: '开学季宿舍收纳改造长尾流量，窗口早已结束，仅作历史热度参照。',
  },
  {
    id: 't-yuandan', tid: 'HT-2611-013', name: '元旦除旧迎新大扫除', platform: '视频号', heat: 41.3, trend: 'up',
    strength: 0.18, play: 0.9, discuss: 12, searchWow: 21, lastYear: 36.2, drive: '节点驱动',
    categories: ['家清劳保'], windowStart: '2026-12-26', windowEnd: '2027-01-05', enabled: false,
    spark: [10, 13, 17, 22, 27, 32, 37, 41.3],
    desc: '元旦除旧心智萌芽期，清洁劳保可沿用年终大扫除素材提前备量，窗口 12-26 开启。',
  },
];

const seedTopics = (): BeeTopic[] => TOPIC_SEED.map((t) => ({
  ...t,
  source: TOPIC_SOURCE[t.platform],
  spark30: mkSeries(`${t.id}:d30`, 30, t.trend, t.heat),
  sparkLY: mkSeries(`${t.id}:ly`, 30, t.trend, t.lastYear),
  spark12: mkSeries(`${t.id}:m12`, 12, 'season', t.heat),
}));

/* 旧档迁移：保留用户启停编辑，补齐新增字段与新话题 */
const mergeTopics = (saved: BeeTopic[]): BeeTopic[] =>
  seedTopics().map((s) => {
    const old = saved.find((x) => x && x.id === s.id);
    return old ? { ...s, enabled: old.enabled } : s;
  });

/* ---------- 流程模块：素材数据 / 计划包 / 投放记录 / 财务日报 ---------- */
/* 素材形式（分析框架·素材内容支）：口播/场景剧/测评/工厂溯源/直播切片/图文 */
export type MatForm = '口播' | '场景剧' | '测评' | '工厂溯源' | '直播切片' | '图文';
export const MAT_FORMS: MatForm[] = ['口播', '场景剧', '测评', '工厂溯源', '直播切片', '图文'];
export interface BeeMaterial {
  id: string; title: string; type: '视频' | '图片'; form: MatForm; goodsName: string; author: string; planIds: string[];
  likes: number; comments: number; shares: number; follows: number;
  compClicks: number; compUsers: number; reserves: number; createdAt: string;
}
export interface BeePackage { id: string; name: string; dailyBudget: number; createdAt: string }
export interface BeeRecord {
  id: string; goodsName: string; goodsTitle: string; account: string; dept: string;
  total: number; unit: number; ok: number; fail: number; paid: number;
  payStatus: '已支付' | '待支付'; remark: string; createdAt: string; planIds?: string[];
}

const nowStamp = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${TODAY} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/* 计划聚合口径：素材/计划包/财务共用，与投放数据页逐字段同源 */
export const aggPlans = (ps: BeePlan[]) => {
  const sum = (f: (p: BeePlan) => number) => ps.reduce((a, p) => a + f(p), 0);
  const spend = sum((p) => p.spend);
  const gmv = sum((p) => p.gmv);
  const refund = sum((p) => p.refund);
  const gross = sum((p) => grossOf(p));
  const dealOrders = sum((p) => p.dealOrders);
  const orders = sum((p) => p.orders);
  const clicks = sum((p) => p.clicks);
  const views = sum((p) => p.views);
  const budget = sum((p) => p.budget);
  return {
    spend, gmv, refund, gross, dealOrders, orders, clicks, views, budget,
    settled: Math.max(0, gmv - refund), pnl: gross - spend,
    roiDeal: spend > 0 ? gmv / spend : 0, roiG: spend > 0 ? gross / spend : 0,
  };
};

const SEED_MAT_FORM: Record<string, MatForm> = {
  'mt-01': '测评', 'mt-02': '工厂溯源', 'mt-03': '图文', 'mt-04': '测评',
  'mt-05': '口播', 'mt-06': '直播切片', 'mt-07': '测评', 'mt-08': '图文',
};
const seedMaterials = (): BeeMaterial[] => [
  { id: 'mt-01', title: '手指套防滑耐磨实拍素材', type: '视频', form: '测评', goodsName: '手指套', author: '运营一部 / 王强', planIds: ['7460978231'], likes: 156, comments: 12, shares: 5, follows: 8, compClicks: 12, compUsers: 8, reserves: 0, createdAt: '2026-11-10 09:18:36' },
  { id: 'mt-02', title: '银丝手套耐磨防割演示', type: '视频', form: '工厂溯源', goodsName: '银丝手套', author: '运营一部 / 王强', planIds: ['7460978232'], likes: 89, comments: 4, shares: 2, follows: 3, compClicks: 4, compUsers: 3, reserves: 0, createdAt: '2026-11-11 08:00:02' },
  { id: 'mt-03', title: '保暖口罩商品主图', type: '图片', form: '图文', goodsName: '保暖口罩', author: '运营二部 / 李娟', planIds: ['7460978233'], likes: 42, comments: 6, shares: 1, follows: 0, compClicks: 8, compUsers: 5, reserves: 12, createdAt: '2026-11-12 10:30:48' },
  { id: 'mt-04', title: '加热鞋垫恒温实拍', type: '视频', form: '测评', goodsName: '加热鞋垫', author: '运营一部 / 王强', planIds: ['7460978241'], likes: 203, comments: 18, shares: 9, follows: 14, compClicks: 21, compUsers: 15, reserves: 0, createdAt: '2026-11-12 09:40:12' },
  { id: 'mt-05', title: '桌面收纳架安装教程', type: '视频', form: '口播', goodsName: '桌面收纳架', author: '运营二部 / 李娟', planIds: ['7460978245'], likes: 67, comments: 9, shares: 3, follows: 5, compClicks: 9, compUsers: 6, reserves: 0, createdAt: '2026-11-13 14:05:26' },
  { id: 'mt-06', title: '懒人支架折叠演示', type: '视频', form: '直播切片', goodsName: '懒人手机支架', author: '运营二部 / 李娟', planIds: ['7460978248'], likes: 31, comments: 2, shares: 1, follows: 1, compClicks: 5, compUsers: 4, reserves: 9, createdAt: '2026-11-15 11:12:08' },
  { id: 'mt-07', title: '寒潮保暖护膝实测', type: '视频', form: '测评', goodsName: '保暖护膝', author: '运营一部 / 王强', planIds: ['7460978252'], likes: 148, comments: 15, shares: 7, follows: 11, compClicks: 17, compUsers: 12, reserves: 0, createdAt: '2026-11-18 08:55:41' },
  { id: 'mt-08', title: '银丝洗碗巾去污实测', type: '图片', form: '图文', goodsName: '银丝洗碗巾', author: '运营一部 / 王强', planIds: ['7460978256'], likes: 54, comments: 3, shares: 2, follows: 2, compClicks: 6, compUsers: 5, reserves: 0, createdAt: '2026-11-19 16:22:53' },
];
export const matMetrics = (m: BeeMaterial) => {
  const ps = m.planIds.map((id) => planById(id)).filter((p): p is BeePlan => !!p);
  return { ...aggPlans(ps), plans: ps };
};
export const removeMaterial = (id: string) => {
  const m = beeState.materials.find((x) => x.id === id);
  if (!m) return;
  beeState.materials = beeState.materials.filter((x) => x.id !== id);
  pushLog(m.title, '素材删除', `${m.type}素材已删除 · 关联 ${m.planIds.length} 个计划不受影响`);
};

const seedPackages = (): BeePackage[] => [
  { id: 'pkg-1', name: '手指套', dailyBudget: 300, createdAt: '2026-11-10 09:18:36' },
  { id: 'pkg-2', name: '银丝手套', dailyBudget: 500, createdAt: '2026-11-11 08:00:02' },
  { id: 'pkg-3', name: '懒人手机支架', dailyBudget: 400, createdAt: '2026-11-12 10:30:48' },
  { id: 'pkg-4', name: '保暖防护组合', dailyBudget: 600, createdAt: '2026-11-18 08:55:41' },
];
const SEED_PKG_OF: Record<string, string> = {
  '7460978231': 'pkg-1', '7460978232': 'pkg-2', '7460978248': 'pkg-3',
  '7460978233': 'pkg-4', '7460978241': 'pkg-4', '7460978252': 'pkg-4',
};
export const packageMembers = (id: string) => beeState.plans.filter((p) => p.packageId === id);
export const savePackage = (id: string | null, name: string, dailyBudget: number) => {
  if (id) {
    const pk = beeState.packages.find((x) => x.id === id);
    if (pk) { pk.name = name; pk.dailyBudget = dailyBudget; pushLog(name, '计划包编辑', `每日消耗预算 ${fmtMoney(dailyBudget)}`); }
    return pk;
  }
  const pk: BeePackage = { id: `pkg-${Date.now()}`, name, dailyBudget, createdAt: nowStamp() };
  beeState.packages.unshift(pk);
  pushLog(name, '计划包创建', `每日消耗预算 ${fmtMoney(dailyBudget)}`);
  return pk;
};
export const removePackage = (id: string) => {
  const pk = beeState.packages.find((x) => x.id === id);
  if (!pk) return;
  const n = packageMembers(id).length;
  beeState.plans.forEach((p) => { if (p.packageId === id) p.packageId = undefined; });
  beeState.packages = beeState.packages.filter((x) => x.id !== id);
  pushLog(pk.name, '计划包删除', `已解除 ${n} 个计划归属 · 计划本身不受影响`);
};

const SEED_RC_PLANIDS: Record<string, string[]> = {
  'rc-1': ['7460978231'], 'rc-2': ['7460978232'], 'rc-3': ['7460978248'], 'rc-4': ['7460978233'],
};
const seedRecords = (): BeeRecord[] => [
  { id: 'rc-1', goodsName: '手指套', goodsTitle: '手指套 防滑耐磨 电竞手游指套', account: '18279169830', dept: '运营一部 / 王强', total: 500, unit: 100, ok: 5, fail: 0, paid: 5, payStatus: '已支付', remark: '', createdAt: '2026-11-13 09:30:00', planIds: ['7460978231'] },
  { id: 'rc-2', goodsName: '银丝手套', goodsTitle: '银丝手套 耐磨防割 家务清洁手套', account: '18279169830', dept: '运营一部 / 王强', total: 300, unit: 100, ok: 3, fail: 0, paid: 3, payStatus: '已支付', remark: '', createdAt: '2026-11-12 18:10:00', planIds: ['7460978232'] },
  { id: 'rc-3', goodsName: '懒人手机支架', goodsTitle: '懒人手机支架 折叠桌面直播支架', account: '18279169830', dept: '运营二部 / 李娟', total: 400, unit: 100, ok: 4, fail: 1, paid: 3, payStatus: '已支付', remark: '1 条出价校验失败未投放', createdAt: '2026-11-20 10:05:00', planIds: ['7460978248'] },
  { id: 'rc-4', goodsName: '保暖口罩', goodsTitle: '保暖口罩 防风防寒 透气骑行口罩', account: '18279169830', dept: '运营二部 / 李娟', total: 400, unit: 100, ok: 4, fail: 0, paid: 0, payStatus: '待支付', remark: '待支付确认后开始投放', createdAt: `${TODAY} 08:40:00`, planIds: ['7460978233'] },
];
export const payRecord = (id: string): string[] => {
  const r = beeState.records.find((x) => x.id === id);
  if (!r || r.payStatus === '已支付') return [];
  r.payStatus = '已支付';
  r.paid = r.ok;
  const resumed: string[] = [];
  (r.planIds ?? []).forEach((pid) => {
    const p = planById(pid);
    if (p && p.status === '已暂停') {
      p.status = '投放中';
      p.remark = '';
      p.dataDate = TODAY;
      p.updatedAt = `${TODAY} 23:59:59`;
      resumed.push(p.name);
    }
  });
  r.remark = resumed.length ? `已支付，${resumed.length} 个关联计划恢复投放` : '已支付';
  pushLog(r.goodsName, '记录支付', resumed.length
    ? `投放记录支付 ${fmtMoney(r.total)} · 关联计划 ${resumed.join('、')} 恢复投放`
    : `投放记录支付 ${fmtMoney(r.total)}`);
  return resumed;
};

/* 财务日报：今日行＝全量计划按部门实时聚合（与投放数据页全量KPI对账），历史行按确定性系数回溯 */
export interface FinRow {
  date: string; dept: string; budget: number; spend: number; gmv: number; refund: number; settled: number;
  gross: number; pnl: number; dealOrders: number; clicks: number; views: number;
  roiDeal: number; roiG: number; convCost: number; cpm: number; ctr: number;
}
export const DEPTS = ['运营一部 / 王强', '运营二部 / 李娟'];
export const financeRowsOf = (start: string, end: string, dept: string): FinRow[] => {
  const rows: FinRow[] = [];
  const d = new Date(start);
  const last = new Date(end);
  let guard = 0;
  while (d <= last && guard++ < 62) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    for (const dp of DEPTS) {
      if (dept !== '全部' && dept !== dp) continue;
      const a = aggPlans(beeState.plans.filter((p) => p.dept === dp));
      const fs = iso === TODAY ? 1 : 0.45 + rngOf(hashOf(`${iso}:${dp}:s`))() * 0.5;
      const fg = iso === TODAY ? 1 : 0.45 + rngOf(hashOf(`${iso}:${dp}:g`))() * 0.55;
      const spend = Math.round(a.spend * fs * 10) / 10;
      const gmv = Math.round(a.gmv * fg * 10) / 10;
      const refund = Math.round(a.refund * fg * 10) / 10;
      const gross = Math.round(a.gross * fg * 10) / 10;
      const dealOrders = Math.round(a.dealOrders * fg);
      const clicks = Math.round(a.clicks * fs);
      const views = Math.round(a.views * fs);
      const settled = Math.max(0, gmv - refund);
      rows.push({
        date: iso, dept: dp, budget: a.budget, spend, gmv, refund, settled, gross,
        pnl: Math.round((gross - spend) * 10) / 10, dealOrders, clicks, views,
        roiDeal: spend > 0 ? gmv / spend : 0, roiG: spend > 0 ? gross / spend : 0,
        convCost: dealOrders > 0 ? spend / dealOrders : 0, cpm: views > 0 ? (spend / views) * 1000 : 0, ctr: views > 0 ? clicks / views : 0,
      });
    }
    d.setDate(d.getDate() + 1);
  }
  return rows.sort((x, y) => (x.date === y.date ? x.dept.localeCompare(y.dept) : y.date.localeCompare(x.date)));
};

/* ---------- 状态存档（localStorage 持久化，刷新/重开不丢编辑） ---------- */
interface BeeState {
  plans: BeePlan[];
  strategy: BeeStrategy;
  topics: BeeTopic[];
  log: BeeLog[];
  materials: BeeMaterial[];
  packages: BeePackage[];
  records: BeeRecord[];
}

const LS_KEY = 'funion:beeV2:v1';
/* 旧档迁移：补齐转化链路与私域参数（种子计划按业务属性回填，其余默认小店商详） */
const SEED_LINK_OF: Record<string, { convLink: ConvLink; privRate: number; ltvGross: number }> = {
  '7460978241': { convLink: '企微私域', privRate: 0.35, ltvGross: 150 },
  '7460978245': { convLink: '企微私域', privRate: 0.5, ltvGross: 120 },
  '7460978233': { convLink: '直播间', privRate: 0, ltvGross: 0 },
  '7460978248': { convLink: '直播间', privRate: 0, ltvGross: 0 },
};
const withLink = (p: BeePlan): BeePlan =>
  p.convLink ? p : { ...p, ...(SEED_LINK_OF[p.id] ?? { convLink: '小店商详' as ConvLink, privRate: 0, ltvGross: 0 }) };
const withForm = (m: BeeMaterial): BeeMaterial =>
  m.form ? m : { ...m, form: SEED_MAT_FORM[m.id] ?? (m.type === '图片' ? '图文' : '测评') };
const load = (): BeeState => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const s = JSON.parse(raw) as BeeState;
      if (Array.isArray(s.plans) && s.plans.length && s.strategy && Array.isArray(s.topics)) {
        return {
          plans: s.plans.map((p) => withLink(p.packageId !== undefined ? p : { ...p, packageId: SEED_PKG_OF[p.id] })),
          strategy: { ...DEFAULT_STRATEGY, ...s.strategy }, topics: mergeTopics(s.topics), log: s.log ?? [],
          materials: (Array.isArray(s.materials) ? s.materials : seedMaterials()).map(withForm),
          packages: Array.isArray(s.packages) ? s.packages : seedPackages(),
          records: (Array.isArray(s.records) ? s.records : seedRecords()).map((r) => (r.planIds ? r : { ...r, planIds: SEED_RC_PLANIDS[r.id] })),
        };
      }
    }
  } catch { /* 存档损坏回落种子 */ }
  return {
    plans: seedPlans().map((p) => ({ ...p, packageId: SEED_PKG_OF[p.id] })),
    strategy: { ...DEFAULT_STRATEGY }, topics: seedTopics(), log: [],
    materials: seedMaterials(), packages: seedPackages(), records: seedRecords(),
  };
};

export const beeState = reactive<BeeState>(load());
watch(beeState, () => {
  try { localStorage.setItem(LS_KEY, JSON.stringify(beeState)); } catch { /* 忽略隐私模式异常 */ }
}, { deep: true });

let logSeq = Date.now();
export const pushLog = (plan: string, action: string, detail: string) => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  beeState.log.unshift({
    id: ++logSeq,
    time: `${TODAY} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    plan, action, detail,
  });
  if (beeState.log.length > 60) beeState.log.length = 60;
};

/* ---------- 业务动作 ---------- */
export const planById = (id: string) => beeState.plans.find((p) => p.id === id);

export const setMargin = (id: string, margin: number) => {
  const p = planById(id);
  if (!p) return;
  const old = p.margin;
  p.margin = margin;
  pushLog(p.name, '毛利率调整', `${fmtPct(old)} → ${fmtPct(margin)}，毛利额/盈亏/双ROI 已重算`);
};

export const setBid = (id: string, bid: number) => {
  const p = planById(id);
  if (!p) return;
  const old = p.bid;
  p.bid = bid;
  pushLog(p.name, '出价调整', `${fmtMoney(old)} → ${fmtMoney(bid)}${bidUnitOf(p.target)} · 历史消耗与成交不变，冷启动学习期建议小步调价`);
};

export const setPriv = (id: string, privRate: number, ltvGross: number) => {
  const p = planById(id);
  if (!p) return;
  p.privRate = privRate;
  p.ltvGross = ltvGross;
  pushLog(p.name, '私域参数调整', `沉淀率 ${fmtPct(privRate)} · 单客复购毛利 ${fmtMoney(ltvGross)}，私域LTV ROI 已重算`);
};

export const stopPlan = (id: string, source: string) => {
  const p = planById(id);
  if (!p || p.status !== '投放中') return;
  p.status = '已暂停';
  p.remark = source;
  pushLog(p.name, source, `消耗 ${fmtMoney(p.spend)} · 盈亏 ${fmtMoney(pnlOf(p))} · 毛利ROI ${fmtRoi(roiGrossOf(p))}`);
};

export const resumePlan = (id: string) => {
  const p = planById(id);
  if (!p || p.status !== '已暂停') return;
  p.status = '投放中';
  p.remark = '';
  /* 恢复不产生新消耗：无消耗时长继续累计，流量未恢复则仍按阈值判定 */
  pushLog(p.name, '恢复投放', '恢复后按当前策略重新参与智能判定');
};

export const relaunchPlan = (id: string) => {
  const p = planById(id);
  if (!p || p.status !== '已结束') return;
  p.status = '投放中';
  p.remark = '计划复投';
  p.idleHours = 0;
  p.dataDate = TODAY;
  pushLog(p.name, '计划复投', '历史消耗与成交保留，继续按毛利口径核算');
};

/* 投流推荐 → 创建计划跨页桥：推荐页写入预设，投放数据页挂载时消费并预填创建弹窗 */
export interface CreatePreset {
  goodsName: string; store: string; target: string; budget: number; marginPct: number; accType: string; bid: number; category?: string;
  convLink?: ConvLink; privRate?: number; ltvGross?: number;
}
export const createPreset = ref<CreatePreset | null>(null);
/* 投放数据 → 素材数据跨页桥：迭代动作「换素材」带入商品名搜索预设 */
export const materialPreset = ref<string | null>(null);

export const addPlan = (input: { goodsName: string; store: string; target: string; budget: number; margin: number; accType: string; bid: number; category?: string; packageId?: string; convLink?: ConvLink; privRate?: number; ltvGross?: number }) => {
  const seq = beeState.plans.length + 1;
  const gid = `10009137${String(2900 + seq)}`;
  const pid = `746097${String(8300 + seq)}`;
  const pad = (n: number) => String(n).padStart(2, '0');
  const p: BeePlan = {
    id: pid, name: `${input.goodsName}-${input.target}`, goodsId: gid, goodsName: input.goodsName,
    seriesCode: `XL-${TODAY.replace(/-/g, '')}-${pad(seq + 80)}`,
    store: input.store, category: input.category ?? CATEGORIES[seq % CATEGORIES.length], target: input.target,
    account: '18279169830', accType: input.accType, dept: '运营一部 / 王强', status: '投放中',
    budget: input.budget, bid: input.bid, spend: 0, gmv: 0, orders: 0, dealOrders: 0, clicks: 0, views: 0, refund: 0,
    margin: input.margin, idleHours: 0, autoStopOn: true, autoStopRule: `消耗达${input.budget}元自动关停`,
    dataDate: TODAY, updatedAt: `${TODAY} 23:59:59`, createdAt: `${TODAY} 23:59:59`, remark: '',
    packageId: input.packageId || undefined,
    convLink: input.convLink ?? '小店商详',
    privRate: input.convLink === '企微私域' ? (input.privRate ?? 0) : 0,
    ltvGross: input.convLink === '企微私域' ? (input.ltvGross ?? 0) : 0,
  };
  beeState.plans.unshift(p);
  beeState.records.unshift({
    id: `rc-${Date.now()}`, goodsName: p.goodsName, goodsTitle: p.goodsName, account: p.account, dept: p.dept,
    total: input.budget, unit: input.budget, ok: 1, fail: 0, paid: 1, payStatus: '已支付', remark: '', createdAt: nowStamp(), planIds: [p.id],
  });
  pushLog(p.name, '创建计划', `预算 ${fmtMoney(p.budget)} · 毛利率 ${fmtPct(p.margin)} · 等待起量`);
  return p;
};

/* 刷新＝模拟实时同步：投放中计划按当前成交ROI小幅推进消耗与成交，盈亏/建议随之变化 */
export const refreshPlans = () => {
  beeState.plans.forEach((p) => {
    if (p.status !== '投放中') return;
    const addSpend = Math.min(p.budget - p.spend, p.budget * (0.01 + Math.random() * 0.03));
    if (addSpend <= 0) return;
    const roi = roiDealOf(p) || 1.5;
    p.spend = Math.round((p.spend + addSpend) * 10) / 10;
    p.gmv = Math.round((p.gmv + addSpend * roi * (0.9 + Math.random() * 0.2)) * 10) / 10;
    p.idleHours = 0;
    p.clicks += Math.round(addSpend / 1.4);
    p.views += Math.round(addSpend / 0.018);
    p.updatedAt = `${TODAY} 23:59:59`;
  });
  pushLog('全部计划', '数据刷新', '已同步最新投放数据，盈亏与智能建议已重算');
};

export const resetStrategy = () => {
  Object.assign(beeState.strategy, DEFAULT_STRATEGY);
  pushLog('停投策略', '恢复默认', '止损系数 0.80 · 目标利润率 15% · 无消耗阈值 2时 · 门槛 ￥50');
};

export const toggleTopic = (id: string) => {
  const t = beeState.topics.find((x) => x.id === id);
  if (!t) return;
  t.enabled = !t.enabled;
  pushLog(t.name, t.enabled ? '启用热点窗口' : '停用热点窗口', `类目：${t.categories.join('、')} · 窗口 ${t.windowStart} → ${t.windowEnd}`);
};

export const topicState = (t: BeeTopic): '窗口内' | '未开始' | '已结束' => {
  if (TODAY < t.windowStart) return '未开始';
  if (TODAY > t.windowEnd) return '已结束';
  return '窗口内';
};