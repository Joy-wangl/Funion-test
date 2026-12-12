/* ---------- 品控-线上 · 店铺销量影响分析 数据模块 ----------
   五源（售后/聊天/客服标签/违规/评价）× 销量日序列 × 事件节点：
   日序列以店铺列表同源汇总为总量锚（跨页闭合：逐日合计恒等于店铺列表「订单总数/售后订单/风险会话/差评数」），
   按周末季节＋种子噪声＋违规压制＋优化提振生成后整数化分配；
   事件影响Δ＝事件后 7 日均值 vs 前 7 日均值（取自同一日序列，内部自洽；两侧不足 3 天＝观察中）。
   窗口＝近 90 天（末端锚定真实今天），页面按 7/30/90 切片展示。 ---------- */
import { QC_VIOLATIONS, VIO_SEVERITY_COLOR, type VioRecord } from './qcViolationData';
import { codeCsHits, onlineSeries, qcShops, qcShopGoods, shopGoodOfCode, shopGoodHitTypes, type OnlineShop, type ShopGood } from './qcOnlineData';

export const IMPACT_N = 90;
const DAY_MS = 86400000;
const pad2 = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseDay = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

export type ImpactEventKind = 'violation' | 'optStart' | 'optEnd' | 'monitorEnd' | 'afterSpike' | 'riskSpike' | 'badSpike' | 'csSpike';
export const IMPACT_KIND_LABEL: Record<ImpactEventKind, string> = {
  violation: '违规', optStart: '优化启动', optEnd: '优化结束', monitorEnd: '结束监控',
  afterSpike: '售后集中', riskSpike: '风险会话', badSpike: '差评集中', csSpike: '打标集中',
};

export interface ImpactEvent {
  id: string;
  date: string;
  kind: ImpactEventKind;
  title: string;
  sub: string;
  color: string;
  /** 全窗口日序列下标（供事件对照迷你趋势切片） */
  idx: number;
  /** 销量影响Δ%（后7日均值 vs 前7日均值）；null＝事件两侧不足 3 天，观察中 */
  deltaPct: number | null;
  beforeAvg: number;
  afterAvg: number;
}
export interface ImpactDay {
  date: string;
  orders: number;
  afterSales: number;
  riskSessions: number;
  badReviews: number;
  csTags: number;
  /** 当日处于任一优化周期内（趋势图绿色色带） */
  opt: boolean;
}
export interface ImpactOptBand { start: string; end: string; title: string; ongoing: boolean; }
export interface ShopImpact {
  shop: OnlineShop;
  /** 近 90 天日序列（末端＝今天） */
  days: ImpactDay[];
  /** 窗口内事件节点（按日期升序） */
  events: ImpactEvent[];
  /** 窗口内优化周期色带（起止已裁剪到窗口） */
  bands: ImpactOptBand[];
  /** 该店全部违规记录（不限窗口，明细块展示） */
  violations: VioRecord[];
  /** 客服打标命中（按大类计数降序） */
  csTypes: { type: string; count: number }[];
  /** 问题命中（风险会话＋差评＋售后按全局占比拆包，同店铺列表「近30天命中问题」列） */
  hitTypes: { type: string; count: number }[];
  goods: ShopGood[];
  totals: {
    orders: number; afterSales: number; afterRate: number;
    sessions: number; riskSessions: number; riskRate: number;
    reviews: number; badReviews: number; badRate: number;
    csTags: number; vioCount: number; deductPts: number; fineAmt: number;
  };
}

/* 处置档位 → 销量压制权重（越重压制越深） */
const SEV_W: Record<string, number> = {
  '封店/清退': 0.62, '店铺限制/冻结': 0.45, 店铺降权: 0.3, 商品处置: 0.18, 违规扣分: 0.12, '罚款/违约金': 0.08, '警告/公示': 0.04,
};
const sevW = (s: string) => SEV_W[s] ?? 0.08;

/* 五源异常事件源：从日序列识别「集中发生」日（≥3 且≥日常均值2.2倍，单条零星记录不成事件），
   每源取间隔≥4天的前2高值日，作为「什么时候发生了什么事」的事件节点，与违规/优化事件同列对照销量 */
const SPIKE_SRC: { key: 'afterSales' | 'riskSessions' | 'badReviews' | 'csTags'; kind: ImpactEventKind; color: string; label: string; unit: string }[] = [
  { key: 'afterSales', kind: 'afterSpike', color: '#ff7d00', label: '售后集中发起', unit: '单' },
  { key: 'riskSessions', kind: 'riskSpike', color: '#f53f3f', label: '风险会话集中', unit: '条' },
  { key: 'badReviews', kind: 'badSpike', color: '#e93d82', label: '差评集中出现', unit: '条' },
  { key: 'csTags', kind: 'csSpike', color: '#7c3aed', label: '客服打标集中', unit: '次' },
];

/* FNV 哈希取种子（同店铺列表命中趋势口径，避免键碰撞致序列重合） */
const seedOf = (key: string) => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return (h % 89) + 3;
};

/* 整数化分配：按权重把总量拆到逐日（最大余数法），合计恒等于总量 */
const apportion = (weights: number[], total: number): number[] => {
  if (total <= 0) return weights.map(() => 0);
  const wSum = weights.reduce((a, w) => a + w, 0) || 1;
  const raw = weights.map((w) => (total * w) / wSum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, v) => a + v, 0);
  const order = raw.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length].i] += 1;
  return out;
};

/* ---------- 客服打标（店铺维度）：编码→店铺商品归属索引（懒建一次），店铺＝其名下全部编码的 codeCsHits 求和 ---------- */
let codeShopIdx: Map<string, string> | null = null;
const codeShopIndex = (): Map<string, string> => {
  if (!codeShopIdx) {
    codeShopIdx = new Map();
    for (const s of onlineSeries()) {
      for (const c of s.codes) {
        const g = shopGoodOfCode(c.code);
        if (g) codeShopIdx.set(c.code, g.shopId);
      }
    }
  }
  return codeShopIdx;
};
const csTypesCache = new Map<string, { type: string; count: number }[]>();
export const shopCsTypesOf = (shopId: string): { type: string; count: number }[] => {
  const hit = csTypesCache.get(shopId);
  if (hit) return hit;
  const idx = codeShopIndex();
  const acc = new Map<string, number>();
  idx.forEach((sid, code) => {
    if (sid !== shopId) return;
    codeCsHits(code).forEach(({ type, count }) => acc.set(type, (acc.get(type) ?? 0) + count));
  });
  const out = [...acc.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
  csTypesCache.set(shopId, out);
  return out;
};

/* ---------- 优化周期收集：当前任务（按 todoId＋周期去重，多商品共享同一店铺任务只计一次）＋历史周期 ---------- */
interface OptCycle { start: string; end: string; openEnd: boolean; title: string; plan: string; }
const optCyclesOf = (goods: ShopGood[]): OptCycle[] => {
  const seen = new Set<string>();
  const out: OptCycle[] = [];
  goods.forEach((g) => {
    const t = g.optTask;
    if (t) {
      const key = `${t.todoId ?? g.id}|${t.start}|${t.end}`;
      if (!seen.has(key)) {
        seen.add(key);
        const shared = goods.filter((x) => x.optTask && `${x.optTask.todoId ?? x.id}|${x.optTask.start}|${x.optTask.end}` === key);
        out.push({ start: t.start, end: t.end, openEnd: !!t.openEnd, title: shared.length > 1 ? `${g.name} 等${shared.length}件商品` : g.name, plan: '商品整改' });
      }
    }
    (g.optHistory ?? []).forEach((h) => {
      const key = `H|${h.id}`;
      if (!seen.has(key)) { seen.add(key); out.push({ start: h.start, end: h.end, openEnd: false, title: h.title, plan: h.plan ?? '商品整改' }); }
    });
  });
  return out;
};

/* 违规压制：事件日起 2 天爬坡到峰值，随后按 ~9 天半衰期衰减 */
const dipAt = (t: number, w: number) => (t < 0 ? 0 : w * (t < 2 ? (t + 1) / 2 : Math.exp(-(t - 2) / 9)));
/* 优化提振：启动 3 天爬坡，周期内维持，结束后按 ~22 天半衰期缓释（改善留存） */
const upliftAt = (t: number, sinceEnd: number, u: number) => {
  if (t < 0) return 0;
  const ramp = Math.min(1, (t + 1) / 3);
  return sinceEnd >= 0 ? u * Math.exp(-sinceEnd / 22) : u * ramp;
};
/* 问题量脉冲：违规后 lag 天起冲高（售后/风险/差评/打标各有滞后），按 decay 衰减 */
const spikeAt = (t: number, lag: number, amp: number, decay: number) => (t < lag ? 0 : amp * Math.exp(-(t - lag) / decay));
/* 优化期问题量压降：启动 lag 天后 3 天爬坡，结束后缓释 */
const reduceAt = (t: number, sinceEnd: number, r: number, lag: number) => {
  if (t < lag) return 0;
  const ramp = Math.min(1, (t - lag + 1) / 3);
  return sinceEnd >= 0 ? r * Math.exp(-sinceEnd / 18) : r * ramp;
};

export const buildShopImpact = (shopId: string): ShopImpact | null => {
  const shop = qcShops.value.find((s) => s.id === shopId);
  if (!shop) return null;
  const goods = qcShopGoods.value.filter((g) => g.shopId === shopId);
  const sum = (f: (g: ShopGood) => number) => goods.reduce((a, g) => a + f(g), 0);
  const orders = sum((g) => g.orders);
  const afterSales = sum((g) => g.afterSales);
  const sessions = sum((g) => g.sessions);
  const riskSessions = sum((g) => g.riskSessions);
  const reviews = sum((g) => g.reviews);
  const badReviews = sum((g) => g.badReviews);
  const csTypes = shopCsTypesOf(shopId);
  const csTags = csTypes.reduce((a, t) => a + t.count, 0);
  const violations = QC_VIOLATIONS.filter((r) => r.shopId === shopId);
  const deductPts = violations.reduce((a, r) => a + r.deductPts, 0);
  const fineAmt = violations.reduce((a, r) => a + r.fineAmt, 0);
  const hitAcc = new Map<string, number>();
  goods.forEach((g) => shopGoodHitTypes(g).forEach(({ type, count }) => hitAcc.set(type, (hitAcc.get(type) ?? 0) + count)));
  const hitTypes = [...hitAcc.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);

  /* 窗口：近 90 天，末端＝今天 */
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end.getTime() - (IMPACT_N - 1) * DAY_MS);
  const todayIso = isoOf(end);
  const startIso = isoOf(start);
  const idxOf = (iso: string) => Math.round((parseDay(iso).getTime() - start.getTime()) / DAY_MS);
  const inWin = (iso: string) => iso >= startIso && iso <= todayIso;
  const dates = Array.from({ length: IMPACT_N }, (_, i) => isoOf(new Date(start.getTime() + i * DAY_MS)));

  /* 事件原料：窗口内违规＋优化启动/结束＋结束监控 */
  const cycles = optCyclesOf(goods);
  const evRaw: { id: string; date: string; kind: ImpactEventKind; title: string; sub: string; color: string; w: number }[] = [];
  violations.forEach((r) => {
    if (r.time === '--' || !inWin(r.time)) return;
    const parts = [r.severity];
    if (r.restrict) parts.push(r.restrict);
    if (r.deductPts) parts.push(`扣${r.deductPts}分`);
    if (r.fineAmt) parts.push(`罚¥${r.fineAmt.toLocaleString()}`);
    evRaw.push({ id: `V-${r.id}`, date: r.time, kind: 'violation', title: `${r.type} · ${r.sub}`, sub: parts.join(' · '), color: VIO_SEVERITY_COLOR[r.severity] ?? '#f5222d', w: sevW(r.severity) });
  });
  cycles.forEach((c, ci) => {
    const u = c.plan === '放宽售后' ? 0.1 : 0.14;
    if (inWin(c.start)) evRaw.push({ id: `OS-${ci}`, date: c.start, kind: 'optStart', title: `优化启动 · ${c.title}`, sub: `${c.plan} · 周期 ${c.start.slice(5)} ~ ${c.openEnd ? '达标结束' : c.end.slice(5)}`, color: '#00b42a', w: -u });
    if (!c.openEnd && c.end <= todayIso && inWin(c.end)) evRaw.push({ id: `OE-${ci}`, date: c.end, kind: 'optEnd', title: `优化结束 · ${c.title}`, sub: `${c.plan} · 周期 ${c.start.slice(5)} ~ ${c.end.slice(5)}`, color: '#12a594', w: 0 });
  });
  if (shop.handle === '结束监控' && shop.endedAt) {
    const d = `2026-${shop.endedAt}`;
    if (inWin(d)) evRaw.push({ id: 'ME', date: d, kind: 'monitorEnd', title: '结束监控', sub: shop.endReason ?? '', color: '#86909c', w: 0 });
  }
  evRaw.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));

  /* 逐日权重：缓趋势×周季节×自相关噪声×活动脉冲×(1−Σ违规压制)×(1+Σ优化提振) */
  const seed = seedOf('impact-' + shopId);
  let rs = seed * 2654435761 >>> 0;
  const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; return rs / 4294967296; };
  const SEASON = [0.97, 0.98, 1.0, 1.01, 1.04, 1.09, 1.06];
  const drift = (rnd() - 0.5) * 0.24;
  const bumps = Array.from({ length: 2 }, () => ({ c: 8 + rnd() * (IMPACT_N - 16), w: 2.5 + rnd() * 2.5, a: 0.08 + rnd() * 0.1 }));
  const vioEv = evRaw.filter((e) => e.kind === 'violation');
  const optEv = cycles.map((c) => ({ ...c, si: idxOf(c.start), ei: idxOf(c.end) }));
  const base = orders / IMPACT_N;
  const orderW: number[] = [];
  const afterW: number[] = [];
  const riskW: number[] = [];
  const badW: number[] = [];
  const csW: number[] = [];
  const optFlags: boolean[] = [];
  let ar = 0;
  for (let i = 0; i < IMPACT_N; i++) {
    const d = parseDay(dates[i]);
    const season = SEASON[d.getDay()];
    ar = 0.64 * ar + 0.35 * (rnd() * 2 - 1) * 0.16;
    const trend = 1 + drift * (i / (IMPACT_N - 1) - 0.5);
    const promo = bumps.reduce((a, b) => a + b.a * Math.exp(-((i - b.c) ** 2) / (2 * b.w * b.w)), 0);
    const noise = (1 + ar) * trend * (1 + promo);
    let dip = 0;
    vioEv.forEach((e) => { dip += dipAt(i - idxOf(e.date), e.w); });
    dip = Math.min(dip, 0.72);
    let uplift = 0;
    let active = false;
    optEv.forEach((c) => {
      const t = i - c.si;
      const sinceEnd = c.openEnd ? -1 : i - c.ei;
      if (t >= 0 && (c.openEnd || i <= c.ei)) active = true;
      uplift += upliftAt(t, sinceEnd, c.plan === '放宽售后' ? 0.1 : 0.14);
    });
    uplift = Math.min(uplift, 0.35);
    const vol = base * season * noise * (1 - dip) * (1 + uplift);
    orderW.push(vol);
    optFlags.push(active);
    /* 问题量：随销量体量波动＋违规后脉冲＋优化期压降（各源滞后不同） */
    let spA = 0; let spR = 0; let spB = 0; let spC = 0;
    let rdA = 0; let rdR = 0; let rdB = 0; let rdC = 0;
    vioEv.forEach((e) => {
      const t = i - idxOf(e.date);
      spA += spikeAt(t, 2, e.w * 1.1, 8);
      spR += spikeAt(t, 1, e.w * 1.4, 7);
      spB += spikeAt(t, 4, e.w * 1.2, 9);
      spC += spikeAt(t, 1, e.w * 0.9, 6);
    });
    optEv.forEach((c) => {
      const t = i - c.si;
      const sinceEnd = c.openEnd ? -1 : i - c.ei;
      rdA += reduceAt(t, sinceEnd, 0.22, 1);
      rdR += reduceAt(t, sinceEnd, 0.28, 0);
      rdB += reduceAt(t, sinceEnd, 0.3, 2);
      rdC += reduceAt(t, sinceEnd, 0.2, 1);
    });
    const volume = vol / Math.max(base, 1);
    afterW.push(Math.max(vol * (afterSales / Math.max(orders, 1)) * (1 + Math.min(spA, 1.5)) * (1 - Math.min(rdA, 0.5)), 0.01));
    riskW.push(Math.max((riskSessions / IMPACT_N) * volume * (1 + Math.min(spR, 1.5)) * (1 - Math.min(rdR, 0.5)), 0.01));
    badW.push(Math.max((badReviews / IMPACT_N) * volume * (1 + Math.min(spB, 1.5)) * (1 - Math.min(rdB, 0.5)), 0.01));
    csW.push(Math.max((csTags / IMPACT_N) * volume * (1 + Math.min(spC, 1.5)) * (1 - Math.min(rdC, 0.5)), 0.01));
  }
  const oArr = apportion(orderW, orders);
  const aArr = apportion(afterW, afterSales);
  const rArr = apportion(riskW, riskSessions);
  const bArr = apportion(badW, badReviews);
  const cArr = apportion(csW, csTags);
  const days: ImpactDay[] = dates.map((date, i) => ({ date, orders: oArr[i], afterSales: aArr[i], riskSessions: rArr[i], badReviews: bArr[i], csTags: cArr[i], opt: optFlags[i] }));

  /* 五源「集中发生」事件：识别高值日并入事件列（不参与销量生成，仅作为观察节点） */
  const srcTotal: Record<string, number> = { afterSales, riskSessions, badReviews, csTags };
  SPIKE_SRC.forEach((f) => {
    const mean = srcTotal[f.key] / IMPACT_N;
    const thr = Math.max(3, mean * 2.2);
    const cand = days.map((d, i) => ({ i, v: d[f.key] })).filter((x) => x.v >= thr).sort((a, b) => b.v - a.v);
    const picked: number[] = [];
    for (const c of cand) {
      if (picked.every((p) => Math.abs(p - c.i) >= 4)) { picked.push(c.i); if (picked.length >= 2) break; }
    }
    picked.sort((a, b) => a - b).forEach((i) => {
      const v = days[i][f.key];
      evRaw.push({ id: `SP-${f.kind}-${i}`, date: dates[i], kind: f.kind, title: `${f.label} · ${v}${f.unit}`, sub: `当日为日常均值 ${(v / Math.max(mean, 0.01)).toFixed(1)} 倍`, color: f.color, w: 0 });
    });
  });
  evRaw.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));

  /* 事件影响Δ：后 7 日均值 vs 前 7 日均值（两侧各需 ≥3 天，否则观察中） */
  const mean = (arr: number[]) => (arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : 0);
  const events: ImpactEvent[] = evRaw.map((e) => {
    const idx = idxOf(e.date);
    const before = oArr.slice(Math.max(0, idx - 7), idx);
    const after = oArr.slice(idx + 1, Math.min(IMPACT_N, idx + 8));
    let deltaPct: number | null = null;
    if (before.length >= 3 && after.length >= 3) {
      const b = mean(before);
      if (b > 0) deltaPct = Math.round(((mean(after) - b) / b) * 1000) / 10;
    }
    return { id: e.id, date: e.date, kind: e.kind, title: e.title, sub: e.sub, color: e.color, idx, deltaPct, beforeAvg: Math.round(mean(before)), afterAvg: Math.round(mean(after)) };
  });

  /* 优化色带：裁剪到窗口（进行中/达标结束型末端＝今天） */
  const bands: ImpactOptBand[] = [];
  cycles.forEach((c) => {
    const bandEnd = c.openEnd || c.end > todayIso ? todayIso : c.end;
    if (bandEnd < startIso || c.start > todayIso) return;
    const s = c.start < startIso ? startIso : c.start;
    if (s > bandEnd) return;
    bands.push({ start: s, end: bandEnd, title: c.title, ongoing: c.openEnd || c.end > todayIso });
  });

  return {
    shop, days, events, bands, violations, csTypes, hitTypes, goods,
    totals: {
      orders, afterSales, afterRate: orders ? afterSales / orders : 0,
      sessions, riskSessions, riskRate: sessions ? riskSessions / sessions : 0,
      reviews, badReviews, badRate: reviews ? badReviews / reviews : 0,
      csTags, vioCount: violations.length, deductPts, fineAmt,
    },
  };
};