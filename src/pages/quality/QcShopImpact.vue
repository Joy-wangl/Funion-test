<script setup lang="ts">
/* ---------- 店铺分监控·影响分析（独立入口：店铺列表操作列「影响分析」，不挂侧栏 tab） ----------
   叙事主线＝「什么时候发生了什么事 → 对应的销量趋势」：
   上＝数据概览（售后/聊天/客服标签/评价/违规 总量＋Top＋跳转既有品控列表）；
   左＝销量线条趋势（事件标记落在线上的大事纪节点，不悬顶）；右＝事件节点·大事纪纵向时间轴。 ---------- */
import { computed, ref, watch } from 'vue';
import { SHOP_LOGO, afterJumpSeed, qcShops, reviewJumpSeed, shopGoodsJumpSeed, shopImpactJumpSeed, type OnlineShop, type ShopGood } from './qcOnlineData';
import { vioJumpSeed } from './qcViolationData';
import { IMPACT_KIND_LABEL, buildShopImpact, type ImpactEvent, type ImpactEventKind, type ShopImpact } from './qcShopImpact';
import { qcGet } from './qcApi';

const props = defineProps<{
  onBack?: () => void;
  onJumpAfter?: () => void;
  onJumpReview?: () => void;
  onJumpVio?: (shopName: string) => void;
  onJumpGoods?: (shopId: string) => void;
  onJumpCs?: () => void;
}>();

/* ---------- 店铺选择：跳转种子消费后清空 ---------- */
const shopId = ref(qcShops.value[0]?.id ?? '');
watch(shopImpactJumpSeed, (s) => {
  if (s?.shopId) shopId.value = s.shopId;
  shopImpactJumpSeed.value = null;
}, { immediate: true });
const shop = computed<OnlineShop>(() => qcShops.value.find((s) => s.id === shopId.value) ?? qcShops.value[0]);

const data = ref<ShopImpact | null>(null);
const loading = ref(false);
watch(() => shop.value.id, async (id) => {
  loading.value = true;
  const res = await qcGet('/qc/shop/impact', { shopId: id }, () => buildShopImpact(id));
  data.value = res.data;
  loading.value = false;
}, { immediate: true });

/* 查看详情：复用既有品控列表页并代入本店条件（五源闭环） */
const jumpAfter = () => { afterJumpSeed.value = {}; props.onJumpAfter?.(); };
const jumpReview = () => { reviewJumpSeed.value = true; props.onJumpReview?.(); };
const jumpVio = () => { vioJumpSeed.value = { shopName: shop.value.name }; props.onJumpVio?.(shop.value.name); };
const jumpGoods = () => { shopGoodsJumpSeed.value = { shopId: shop.value.id }; props.onJumpGoods?.(shop.value.id); };
const jumpCs = () => { props.onJumpCs?.(); };

/* ---------- 整体趋势：窗口＝近 7/30/90 天；销量线条左轴；四源折线右轴（默认收起，图例点选展开） ---------- */
const RANGES = [7, 30, 90];
const range = ref(90);
type FactorKey = 'orders' | 'afterSales' | 'riskSessions' | 'badReviews' | 'csTags';
const SERIES: { key: FactorKey; label: string; color: string; axis: 'L' | 'R' }[] = [
  { key: 'orders', label: '销量', color: '#4f7cff', axis: 'L' },
  { key: 'afterSales', label: '售后订单', color: '#ff7d00', axis: 'R' },
  { key: 'riskSessions', label: '风险会话', color: '#f53f3f', axis: 'R' },
  { key: 'badReviews', label: '差评', color: '#e93d82', axis: 'R' },
  { key: 'csTags', label: '客服标签', color: '#7c3aed', axis: 'R' },
];
const hidden = ref<string[]>(['afterSales', 'riskSessions', 'badReviews', 'csTags']);
const toggleSeries = (k: string) => {
  const i = hidden.value.indexOf(k);
  if (i >= 0) hidden.value.splice(i, 1);
  else hidden.value.push(k);
  hover.value = null;
};
const visible = computed(() => SERIES.filter((m) => !hidden.value.includes(m.key)));
const visibleLines = computed(() => visible.value.filter((m) => m.axis === 'R'));

const win = computed(() => {
  const d = data.value;
  if (!d) return null;
  const n = range.value;
  const full = d.days;
  const off = full.length - n;
  const days = full.slice(off);
  const idxOf = (iso: string) => {
    const i = full.findIndex((x) => x.date === iso);
    return i >= 0 ? i : iso < full[0].date ? -1 : full.length;
  };
  const events = d.events.map((ev) => ({ ev, idx: idxOf(ev.date) - off })).filter((x) => x.idx >= 0 && x.idx < n);
  const bands = d.bands.flatMap((b) => {
    const s = idxOf(b.start);
    const e = idxOf(b.end);
    if (e < off || s >= off + n) return [];
    return [{ title: b.title, ongoing: b.ongoing, si: Math.max(0, s - off), ei: Math.min(n - 1, e - off) }];
  });
  return { days, events, bands, n };
});
const setRange = (r: number) => {
  range.value = r;
  hover.value = null;
  if (pinned.value && !win.value?.events.some((x) => x.ev.id === pinned.value)) pinned.value = null;
};
const sumOf = (k: FactorKey) => win.value?.days.reduce((a, d) => a + d[k], 0) ?? 0;
const dayVal = (k: FactorKey, i: number) => win.value?.days[i]?.[k] ?? 0;

/* 图区几何：左轴自适应区间（趋势线不挤顶、不留大片空白）；右轴计数从0 */
const TW = 1000; const TH = 320; const TL = 48; const TR = 48; const TT = 34; const TB = 34;
const niceHi = (max: number) => Math.max(Math.ceil(max / 4) * 4, 4);
const niceStep = (span: number) => {
  const raw = Math.max(span / 4, 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 4, 5, 10]) if (raw <= m * pow) return m * pow;
  return 10 * pow;
};
const leftAxis = computed(() => {
  const vals = win.value?.days.map((d) => d.orders) ?? [1];
  const mn = Math.min(...vals); const mx = Math.max(...vals);
  const pad = Math.max((mx - mn) * 0.3, 2);
  const step = niceStep(mx - mn + pad * 2);
  const lo = Math.max(0, Math.floor((mn - pad) / step) * step);
  const hi = Math.max(Math.ceil((mx + pad) / step) * step, lo + step);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  return { lo, hi, ticks };
});
const rightHi = computed(() => {
  const keys = visibleLines.value.map((m) => m.key);
  const vals = keys.flatMap((k) => win.value?.days.map((d) => d[k]) ?? []);
  return niceHi(Math.max(...(vals.length ? vals : [1]), 1));
});
const leftTicks = computed(() => leftAxis.value.ticks);
const rightTicks = computed(() => [0, 1, 2, 3, 4].map((k) => (rightHi.value * k) / 4));
const tx = (i: number) => TL + (i * (TW - TL - TR)) / Math.max((win.value?.n ?? 1) - 1, 1);
const barW = computed(() => ((TW - TL - TR) / (win.value?.n ?? 1)) * 0.62);
const ly = (v: number) => TT + (1 - (v - leftAxis.value.lo) / (leftAxis.value.hi - leftAxis.value.lo)) * (TH - TT - TB);
const ry = (v: number) => TT + (1 - v / rightHi.value) * (TH - TT - TB);
const pctX = (x: number) => `${(x / TW) * 100}%`;
const pctY = (y: number) => `${(y / TH) * 100}%`;
const smoothPath = (p: [number, number][]) => {
  if (p.length < 2) return '';
  let path = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i]; const p1 = p[i]; const p2 = p[i + 1]; const p3 = p[i + 2] ?? p2;
    path += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return path;
};
const smoothOf = (k: FactorKey) => {
  const w = win.value;
  if (!w) return '';
  return smoothPath(w.days.map((d, i) => [tx(i), ry(d[k])] as [number, number]));
};
/* 销量线条＋面积（主视觉）；事件标记落在线上节点 */
const ordersPts = computed<[number, number][]>(() => (win.value ? win.value.days.map((d, i) => [tx(i), ly(d.orders)] as [number, number]) : []));
const ordersLine = computed(() => smoothPath(ordersPts.value));
const ordersArea = computed(() => {
  const p = ordersPts.value;
  if (p.length < 2) return '';
  return `${ordersLine.value}L${p[p.length - 1][0].toFixed(1)},${TH - TB}L${p[0][0].toFixed(1)},${TH - TB}Z`;
});
const orderY = (i: number) => ly(dayVal('orders', i));
const xIdx = computed(() => {
  const n = win.value?.n ?? 1;
  const k = Math.min(n, 7);
  return Array.from({ length: k }, (_, j) => Math.round((j * (n - 1)) / Math.max(k - 1, 1)));
});
const xLabel = (i: number) => win.value?.days[i]?.date.slice(5).replace('-', '/') ?? '';
const fullDate = (i: number) => win.value?.days[i]?.date.replace(/-/g, '/') ?? '';

/* 悬浮取值卡 */
const hover = ref<{ i: number; w: number } | null>(null);
const onMove = (e: MouseEvent) => {
  const w = win.value;
  if (!w) return;
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const xv = ((e.clientX - r.left) / Math.max(r.width, 1)) * TW;
  hover.value = { i: Math.max(0, Math.min(w.n - 1, Math.round(((xv - TL) / (TW - TL - TR)) * (w.n - 1)))), w: r.width };
};
const TTIP_W = 230;
const tipStyle = () => {
  const h = hover.value;
  if (!h) return {};
  const px = (tx(h.i) / TW) * h.w;
  if (px + 14 + TTIP_W <= h.w) return { left: px + 14 + 'px' };
  return { left: px - 14 + 'px', transform: 'translateX(-100%)' };
};
const evAt = (i: number) => win.value?.events.filter((x) => x.idx === i) ?? [];

/* 事件定位：点大事纪节点/线上标记固定高亮（再点取消） */
const pinned = ref<string | null>(null);
const pinnedEv = computed(() => win.value?.events.find((x) => x.ev.id === pinned.value) ?? null);
const chartEl = ref<HTMLElement | null>(null);
const togglePin = (ev: ImpactEvent) => {
  pinned.value = pinned.value === ev.id ? null : ev.id;
  if (pinned.value) chartEl.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

/* ---------- 事件节点·大事纪（右栏）：来源筛选 chip 兼五源总量＋每事件 ±14 天销量迷你趋势 ---------- */
const filter = ref<string>('all');
const KIND_OF_FILTER: Record<string, ImpactEventKind[] | null> = {
  all: null,
  violation: ['violation'],
  after: ['afterSpike'],
  chat: ['riskSpike'],
  cs: ['csSpike'],
  review: ['badSpike'],
  opt: ['optStart', 'optEnd'],
};
const FILTERS = computed(() => {
  const evs = win.value?.events ?? [];
  const t = data.value?.totals;
  const optCnt = evs.filter((x) => x.ev.kind === 'optStart' || x.ev.kind === 'optEnd').length;
  return [
    { key: 'all', label: '全部', count: evs.length },
    { key: 'violation', label: '违规', count: t?.vioCount ?? 0 },
    { key: 'after', label: '售后', count: t?.afterSales ?? 0 },
    { key: 'chat', label: '聊天', count: t?.riskSessions ?? 0 },
    { key: 'cs', label: '客服标签', count: t?.csTags ?? 0 },
    { key: 'review', label: '评价', count: t?.badReviews ?? 0 },
    { key: 'opt', label: '优化', count: optCnt },
  ];
});
const filteredEvents = computed(() => {
  const evs = win.value?.events ?? [];
  const kinds = KIND_OF_FILTER[filter.value];
  return kinds ? evs.filter((x) => kinds.includes(x.ev.kind)) : evs;
});
const detailLink = computed(() => {
  switch (filter.value) {
    case 'after': return { label: '售后明细', fn: jumpAfter };
    case 'review': return { label: '评价明细', fn: jumpReview };
    case 'violation': return { label: '违规记录', fn: jumpVio };
    case 'chat': case 'cs': return { label: '商品明细', fn: jumpGoods };
    default: return null;
  }
});

/* 迷你趋势：事件 ±14 天销量（全窗口切片，不受范围切换影响），事件日竖线＋圆点 */
const SP_W = 240; const SP_H = 48; const SP_PAD = 5;
const sparks = computed(() => {
  const m = new Map<string, { line: string; area: string; evX: number; evY: number }>();
  const days = data.value?.days ?? [];
  for (const x of filteredEvents.value) {
    const ev = x.ev;
    const a = Math.max(0, ev.idx - 14);
    const b = Math.min(days.length - 1, ev.idx + 14);
    const seg = days.slice(a, b + 1);
    if (!seg.length) continue;
    const max = Math.max(...seg.map((d) => d.orders), 1);
    const n = seg.length;
    const X = (i: number) => SP_PAD + (i * (SP_W - 2 * SP_PAD)) / Math.max(n - 1, 1);
    const Y = (v: number) => SP_PAD + (1 - v / max) * (SP_H - 2 * SP_PAD);
    const pts = seg.map((d, i) => [X(i), Y(d.orders)] as [number, number]);
    const line = smoothPath(pts);
    const area = `${line}L${X(n - 1).toFixed(1)},${SP_H - SP_PAD}L${X(0).toFixed(1)},${SP_H - SP_PAD}Z`;
    const ei = ev.idx - a;
    m.set(ev.id, { line, area, evX: X(ei), evY: Y(seg[ei]?.orders ?? 0) });
  }
  return m;
});

const kindLabel = (k: ImpactEventKind) => IMPACT_KIND_LABEL[k];
const deltaTxt = (d: number | null) => (d === null ? '观察中' : `${d > 0 ? '▲' : d < 0 ? '▼' : ''}${d > 0 ? '+' : ''}${d.toFixed(1)}%`);
const deltaCls = (d: number | null) => (d === null || d === 0 ? 'flat' : d > 0 ? 'up' : 'down');

/* ---------- 数据概览（上栏）：五源总量＋关键率＋Top2＋跳转既有品控列表 ---------- */
const pct = (r: number) => `${(r * 100).toFixed(1)}%`;
const topBy = (f: (g: ShopGood) => number) => [...(data.value?.goods ?? [])].sort((a, b) => f(b) - f(a)).slice(0, 2);
const SRC_CARDS = computed(() => {
  const t = data.value?.totals;
  if (!t) return [];
  const csTop = (data.value?.csTypes ?? []).slice(0, 2);
  const vioRecent = [...(data.value?.violations ?? [])].filter((v) => v.time !== '--').sort((a, b) => (a.time < b.time ? 1 : -1)).slice(0, 2);
  return [
    { key: 'after', label: '售后', color: '#ff7d00', total: t.afterSales, unit: '单', sub: `售后率 ${pct(t.afterRate)}`, rows: topBy((g) => g.afterSales).map((g) => ({ nm: g.name, val: `${g.afterSales}单` })), link: '售后明细', fn: jumpAfter },
    { key: 'chat', label: '聊天', color: '#f53f3f', total: t.riskSessions, unit: '条', sub: `风险率 ${pct(t.riskRate)}`, rows: topBy((g) => g.riskSessions).map((g) => ({ nm: g.name, val: `${g.riskSessions}条` })), link: '商品明细', fn: jumpGoods },
    { key: 'cs', label: '客服标签', color: '#7c3aed', total: t.csTags, unit: '次', sub: `命中 ${(data.value?.csTypes ?? []).length} 类`, rows: csTop.map((c) => ({ nm: c.type, val: `${c.count}次` })), link: '客服明细', fn: jumpCs },
    { key: 'review', label: '评价', color: '#e93d82', total: t.badReviews, unit: '条', sub: `差评率 ${pct(t.badRate)}`, rows: topBy((g) => g.badReviews).map((g) => ({ nm: g.name, val: `${g.badReviews}条` })), link: '评价明细', fn: jumpReview },
    { key: 'vio', label: '违规', color: '#f5222d', total: t.vioCount, unit: '次', sub: `扣${t.deductPts}分 · 罚¥${t.fineAmt.toLocaleString()}`, rows: vioRecent.map((v) => ({ nm: `${v.time.slice(5).replace('-', '/')} ${v.type}`, val: `${v.deductPts}分` })), link: '违规记录', fn: jumpVio },
  ];
});
</script>

<template>
  <div class="qc-imp-page">
    <!-- 页头：返回钮＋时间范围（右上） -->
    <div class="qc-head qc-as-head qc-imp-head">
      <button type="button" class="qc-as-back" @click="onBack?.()">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        返回店铺列表
      </button>
      <div class="qc-sl-trange">
        <button v-for="r in RANGES" :key="r" type="button" :class="{ on: range === r }" @click="setRange(r)">近 {{ r }} 天</button>
      </div>
    </div>

    <!-- 店铺信息条：平台／店铺名／店铺ID＋右置店铺商品入口 -->
    <div class="qc-imp-shopbar">
      <img class="sb-logo" :src="SHOP_LOGO[shop.platform]" :alt="shop.platform">
      <span class="sb-plat">{{ shop.platform }}</span>
      <b class="sb-name">{{ shop.name }}</b>
      <span class="sb-id">{{ shop.id }}</span>
      <button type="button" class="sb-goods" @click="jumpGoods">
        店铺商品
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </button>
    </div>

    <template v-if="data">
      <!-- 上栏：数据概览（五源总量＋关键率＋Top2＋跳转既有品控列表） -->
      <div class="qc-ov-panel qc-imp-srcpanel">
        <div class="qc-sec-head"><div class="qc-sec-title">数据概览</div></div>
        <div class="qc-imp-srcgrid">
          <div v-for="c in SRC_CARDS" :key="c.key" class="qc-imp-srccard">
            <div class="src-head">
              <i :style="{ background: c.color }"></i>
              <span class="src-lb">{{ c.label }}</span>
              <a class="src-link" @click="c.fn">{{ c.link }}</a>
            </div>
            <div class="src-total"><b>{{ c.total.toLocaleString() }}</b><span>{{ c.unit }}</span></div>
            <div class="src-sub">{{ c.sub }}</div>
            <div class="src-rows">
              <div v-for="(r, ri) in c.rows" :key="ri" class="src-row"><span class="nm" :title="r.nm">{{ r.nm }}</span><span class="val">{{ r.val }}</span></div>
              <div v-if="!c.rows.length" class="src-row none">暂无集中记录</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 主区：左销量线条趋势（不铺满）＋右事件节点·大事纪 -->
      <div class="qc-imp-main">
        <div id="imp-trend" class="qc-ov-panel qc-imp-trendpanel">
          <div class="qc-sec-head">
            <div class="qc-sec-title">销量整体趋势</div>
          </div>
          <div class="qc-sl-tlegend">
            <span v-for="m in SERIES" :key="m.key" class="tl-pill" :class="{ off: hidden.includes(m.key) }" :title="`近 ${range} 天${m.label}合计；点选隐藏/显示`" @click="toggleSeries(m.key)">
              <i :style="{ background: m.color }" />{{ m.label }}<b>{{ sumOf(m.key).toLocaleString() }}</b>
            </span>
          </div>
          <div ref="chartEl" class="qc-sl-tpanel" @mousemove="onMove" @mouseleave="hover = null">
            <svg v-if="win" :viewBox="`0 0 ${TW} ${TH}`" preserveAspectRatio="none">
              <defs>
                <linearGradient id="impAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#4f7cff" stop-opacity="0.18" />
                  <stop offset="1" stop-color="#4f7cff" stop-opacity="0.02" />
                </linearGradient>
              </defs>
              <g v-for="(b, bi) in win.bands" :key="'b' + bi">
                <rect :x="tx(b.si) - barW / 2" :y="TT" :width="tx(b.ei) - tx(b.si) + barW" :height="TH - TT - TB" fill="#00b42a" opacity="0.05" />
                <line :x1="tx(b.si) - barW / 2" :x2="tx(b.si) - barW / 2" :y1="TT" :y2="TH - TB" stroke="#00b42a" stroke-opacity="0.3" stroke-width="1" stroke-dasharray="3 4" vector-effect="non-scaling-stroke" />
                <line :x1="tx(b.ei) + barW / 2" :x2="tx(b.ei) + barW / 2" :y1="TT" :y2="TH - TB" stroke="#00b42a" stroke-opacity="0.3" stroke-width="1" stroke-dasharray="3 4" vector-effect="non-scaling-stroke" />
              </g>
              <line v-for="t in leftTicks" :key="'g' + t" :x1="TL" :x2="TW - TR" :y1="ly(t)" :y2="ly(t)" stroke="#e9ecf2" stroke-width="1" stroke-dasharray="3 4" vector-effect="non-scaling-stroke" />
              <g v-if="!hidden.includes('orders')">
                <path :d="ordersArea" fill="url(#impAreaGrad)" />
                <path :d="ordersLine" fill="none" stroke="#4f7cff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
              </g>
              <path v-for="m in visibleLines" :key="m.key" :d="smoothOf(m.key)" fill="none" :stroke="m.color" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
              <line v-if="pinnedEv" :x1="tx(pinnedEv.idx)" :x2="tx(pinnedEv.idx)" :y1="TT" :y2="TH - TB" :stroke="pinnedEv.ev.color" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="3 4" vector-effect="non-scaling-stroke" />
              <line v-if="hover" :x1="tx(hover.i)" :x2="tx(hover.i)" :y1="TT" :y2="TH - TB" stroke="#c9cdd4" stroke-width="1" stroke-dasharray="4 4" vector-effect="non-scaling-stroke" />
            </svg>
            <!-- 文字/圆点走 HTML 覆盖层：SVG 拉伸不变形字形与正圆 -->
            <div v-if="win" class="qc-imp-overlay">
              <span v-for="(b, bi) in win.bands" :key="'bl' + bi">
                <span v-if="tx(b.ei) - tx(b.si) > 56" class="ax band" :style="{ left: pctX(tx(b.si) + 6), top: pctY(TT + 12) }">优化期{{ b.ongoing ? '·进行中' : '' }}</span>
              </span>
              <span v-for="t in leftTicks" :key="'ly' + t" class="ax y" :style="{ left: pctX(TL - 10), top: pctY(ly(t)) }">{{ t }}</span>
              <span class="ax unit" :style="{ left: pctX(TL - 10), top: pctY(TT - 14) }">单</span>
              <template v-if="visibleLines.length">
                <span v-for="t in rightTicks" :key="'ry' + t" class="ax r" :style="{ left: pctX(TW - TR + 10), top: pctY(ry(t)) }">{{ t }}</span>
                <span class="ax unit r" :style="{ left: pctX(TW - TR + 10), top: pctY(TT - 14) }">次</span>
              </template>
              <span v-for="i in xIdx" :key="'x' + i" class="ax x" :style="{ left: pctX(tx(i)), top: pctY(TH - 12) }">{{ xLabel(i) }}</span>
              <template v-for="x in win.events" :key="x.ev.id">
                <span v-if="pinned === x.ev.id" class="imp-ring" :style="{ left: pctX(tx(x.idx)), top: pctY(orderY(x.idx)), borderColor: x.ev.color }"></span>
                <button
                  type="button" class="imp-dot" :class="{ on: pinned === x.ev.id }"
                  :style="{ left: pctX(tx(x.idx)), top: pctY(orderY(x.idx)), background: x.ev.color }"
                  :title="`${x.ev.date} ${kindLabel(x.ev.kind)} · ${x.ev.title}`"
                  @click="togglePin(x.ev)"
                ></button>
              </template>
              <template v-if="hover">
                <span v-if="!hidden.includes('orders')" class="imp-hdot" :style="{ left: pctX(tx(hover.i)), top: pctY(orderY(hover.i)), background: '#4f7cff' }"></span>
                <span v-for="m in visibleLines" :key="'h' + m.key" class="imp-hdot" :style="{ left: pctX(tx(hover.i)), top: pctY(ry(dayVal(m.key, hover.i))), background: m.color }"></span>
              </template>
            </div>
            <div v-if="hover && win" class="qc-sl-ttip" :style="tipStyle()">
              <div class="tt-date">{{ fullDate(hover.i) }}</div>
              <div v-for="m in visible" :key="m.key" class="tt-row"><i :style="{ background: m.color }" />{{ m.label }}<b>{{ dayVal(m.key, hover.i).toLocaleString() }}{{ m.key === 'orders' ? ' 单' : '' }}</b></div>
              <template v-if="evAt(hover.i).length">
                <div class="tt-evsep" />
                <div v-for="x in evAt(hover.i)" :key="'e' + x.ev.id" class="tt-ev"><i :style="{ background: x.ev.color }" />{{ kindLabel(x.ev.kind) }} · {{ x.ev.title }}</div>
              </template>
            </div>
          </div>
          <div class="qc-imp-evlegend">
            <span><i style="background: #f5222d" />违规</span>
            <span><i style="background: #ff7d00" />售后</span>
            <span><i style="background: #f53f3f" />聊天</span>
            <span><i style="background: #e93d82" />评价</span>
            <span><i style="background: #7c3aed" />客服标签</span>
            <span><i style="background: #00b42a" />优化启动</span>
            <span><i style="background: #12a594" />优化结束</span>
            <span><i style="background: #86909c" />结束监控</span>
            <span class="band"><i />优化周期</span>
          </div>
        </div>

        <!-- 右栏：事件节点·大事纪（纵向脊柱＋节点） -->
        <div class="qc-ov-panel qc-imp-clpanel">
          <div class="qc-sec-head">
            <div class="qc-sec-title">事件节点 · 大事纪</div>
            <a v-if="detailLink" class="qc-imp-more" @click="detailLink.fn">{{ detailLink.label }}</a>
          </div>
          <div class="qc-imp-filters">
            <button
              v-for="f in FILTERS" :key="f.key" type="button"
              class="qc-imp-fchip" :class="{ on: filter === f.key }"
              @click="filter = f.key"
            >{{ f.label }}<b>{{ f.count.toLocaleString() }}</b></button>
          </div>
          <div v-if="filteredEvents.length" class="qc-imp-cl">
            <div
              v-for="x in filteredEvents" :key="x.ev.id"
              class="qc-imp-clentry" :class="{ on: pinned === x.ev.id }"
              :title="`${x.ev.date} · ${x.ev.sub}；点选在销量趋势定位该节点`"
              @click="togglePin(x.ev)"
            >
              <i class="cl-node" :style="{ background: x.ev.color }"></i>
              <div class="cl-body">
                <div class="cl-head">
                  <span class="cl-date">{{ x.ev.date.slice(5).replace('-', '/') }}</span>
                  <span class="cl-kind" :style="{ color: x.ev.color, background: x.ev.color + '1a' }">{{ kindLabel(x.ev.kind) }}</span>
                  <b class="cl-delta" :class="deltaCls(x.ev.deltaPct)">{{ deltaTxt(x.ev.deltaPct) }}</b>
                </div>
                <div class="cl-title">{{ x.ev.title }}</div>
                <div class="cl-spark">
                  <svg v-if="sparks.get(x.ev.id)" :viewBox="`0 0 ${SP_W} ${SP_H}`" preserveAspectRatio="none">
                    <path :d="sparks.get(x.ev.id)!.area" fill="#4f7cff" opacity="0.10" />
                    <path :d="sparks.get(x.ev.id)!.line" fill="none" stroke="#4f7cff" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" />
                    <line :x1="sparks.get(x.ev.id)!.evX" :x2="sparks.get(x.ev.id)!.evX" :y1="3" :y2="SP_H - 3" :stroke="x.ev.color" stroke-dasharray="3 3" opacity="0.7" />
                    <circle :cx="sparks.get(x.ev.id)!.evX" :cy="sparks.get(x.ev.id)!.evY" r="3" :fill="x.ev.color" stroke="#fff" stroke-width="1.2" />
                  </svg>
                </div>
                <div class="cl-avg">前7日均 {{ x.ev.beforeAvg }} → 后7日均 {{ x.ev.afterAvg }}</div>
              </div>
            </div>
          </div>
          <div v-else class="qc-imp-empty">近 {{ range }} 天该来源暂无事件节点</div>
        </div>
      </div>

    </template>
    <div v-else class="qc-imp-empty qc-imp-loading">{{ loading ? '加载中…' : '暂无店铺数据' }}</div>
  </div>
</template>