<script setup lang="ts">
/* ---------- 问题趋势：多系列平滑面积图 + 订单量对照曲线（右轴） + 可选柱状序列（右%轴） + 底部图例 ---------- */
import { computed, ref } from 'vue';

const props = defineProps<{
  labels: string[];
  series: { type: string; color: string; points: number[]; dash?: boolean }[];
  /** 订单量对照序列（与 labels 对齐，右轴刻度） */
  orders?: number[];
  /** 柱状序列（与 labels 对齐，右侧固定 0-100% 轴；如打标率），垫在折线下 */
  bars?: { name: string; color: string; points: number[] };
  /** 绘图区高度（viewBox 高，宽度占满时按比例缩放），默认 300 */
  height?: number;
  /** 无面积填充的纯折线（多序列叠放时半透明填充会叠成灰泥），默认带填充 */
  area?: boolean;
  /** Y 轴细刻度（1/1.2/1.5/2/2.5/3/4/5/6/8/10 档），避免 530→1000 这类粗取整使画布上半幅留空，默认粗档 */
  fine?: boolean;
}>();

const hidden = ref<Set<string>>(new Set());
const hideOrders = ref(false);
const hideBars = ref(false);
/* 悬浮取值：竖线 + 取值点 + 多行气泡（与趋势图弹层 MetricTrendChart 同交互） */
const hover = ref<{ i: number; px: number; py: number } | null>(null);
const wrapRef = ref<HTMLDivElement | null>(null);
const toggle = (type: string) => {
  const next = new Set(hidden.value);
  if (next.has(type)) next.delete(type);
  else next.add(type);
  hidden.value = next;
};
const W = 960;
const H = computed(() => props.height ?? 300);
const L = 48;
const R = 48;
const T = 14;
const B = 34;
const n = computed(() => props.labels.length);
const visible = computed(() => props.series.filter((s) => !hidden.value.has(s.type)));
const showOrders = computed(() => !!props.orders && !hideOrders.value);
const showBars = computed(() => !!props.bars && !hideBars.value);
const yMax = computed(() => niceMax(Math.max(...visible.value.flatMap((s) => s.points), 1) * 1.05, props.fine));
const oMax = computed(() => (showOrders.value && props.orders ? niceMax(Math.max(...props.orders, 1) * 1.05) : 0));
const x = (i: number) => L + (i * (W - L - R)) / Math.max(n.value - 1, 1);
const y = (v: number) => T + (1 - v / yMax.value) * (H.value - T - B);
const yO = (v: number) => T + (1 - v / oMax.value) * (H.value - T - B);
/* 柱状右轴固定 0-100%（打标率量纲），柱宽随日密度自适应 */
const yB = (v: number) => T + (1 - Math.max(0, Math.min(100, v)) / 100) * (H.value - T - B);
const barTicks = [0, 25, 50, 75, 100];
const bw = computed(() => Math.max(3, ((W - L - R) / Math.max(n.value, 1)) * 0.46));
const ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * yMax.value)));
const oTicks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * oMax.value)));
const step = computed(() => Math.max(1, Math.ceil(n.value / 7)));
const ordersPath = computed(() => (props.orders ? smoothPath(props.orders.map((v, i) => ({ x: x(i), y: yO(v) }))) : ''));
const onMove = (e: MouseEvent) => {
  const wrap = wrapRef.value;
  const rect = wrap?.querySelector('svg')?.getBoundingClientRect();
  if (!wrap || !rect || n.value < 1) return;
  const fx = ((e.clientX - rect.left) / rect.width) * W;
  const i = Math.max(0, Math.min(n.value - 1, Math.round(((fx - L) / (W - L - R)) * (n.value - 1))));
  const wr = wrap.getBoundingClientRect();
  hover.value = { i, px: (x(i) / W) * rect.width, py: Math.max(8, Math.min(e.clientY - wr.top, wr.height - 8)) };
};
const wrapW = () => wrapRef.value?.clientWidth ?? 800;
/* 气泡行：订单量（右轴）在前，问题类型按图例序，打标率（右%轴）在后 */
const tipRows = computed(() => {
  if (hover.value == null) return [];
  const i = hover.value.i;
  const rows: { color: string; name: string; value: number; suffix?: string }[] = visible.value.map((s) => ({ color: s.color, name: s.type, value: s.points[i] }));
  if (showOrders.value && props.orders) rows.unshift({ color: '#232b3a', name: '订单量', value: props.orders[i] });
  if (showBars.value && props.bars) rows.push({ color: props.bars.color, name: props.bars.name, value: props.bars.points[i], suffix: '%' });
  return rows;
});

/* ---------- 平滑路径（Catmull-Rom → 贝塞尔） ---------- */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (!pts.length) return '';
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

function niceMax(v: number, fine?: boolean): number {
  const p = 10 ** Math.floor(Math.log10(v));
  const u = v / p;
  const steps = fine ? [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] : [1, 2, 5, 10];
  const m = steps.find((s) => u <= s) ?? 10;
  return m * p;
}
</script>

<template>
  <div ref="wrapRef" style="position: relative">
    <svg :viewBox="`0 0 ${W} ${H}`" class="trend-svg" @mousemove="onMove" @mouseleave="hover = null">
      <g v-for="t in ticks" :key="t">
        <line :x1="L" :x2="W - R" :y1="y(t)" :y2="y(t)" stroke="#edf0f5" stroke-dasharray="3 4" />
        <text :x="L - 8" :y="y(t) + 3" text-anchor="end" class="ax">{{ t }}</text>
      </g>
      <!-- 打标率柱状：右侧固定 0-100% 轴，垫在折线下，悬浮列高亮 -->
      <g v-if="showBars && bars">
        <rect
          v-for="(v, i) in bars.points"
          :key="`bar-${i}`"
          :x="x(i) - bw / 2"
          :y="yB(v)"
          :width="bw"
          :height="Math.max(0, H - B - yB(v))"
          rx="2"
          :fill="bars.color"
          :opacity="hover && hover.i === i ? 0.9 : 0.5"
        />
      </g>
      <template v-if="showBars">
        <text v-for="t in barTicks" :key="`b-${t}`" :x="W - R + 8" :y="yB(t) + 3" text-anchor="start" class="ax ax-right">{{ t }}%</text>
      </template>
      <template v-if="showOrders">
        <text v-for="t in oTicks" :key="`o-${t}`" :x="W - R + 8" :y="yO(t) + 3" text-anchor="start" class="ax ax-right">{{ t }}</text>
        <path
          v-if="orders"
          :d="ordersPath"
          fill="none"
          stroke="#232b3a"
          stroke-width="1.6"
          stroke-dasharray="5 4"
          opacity="0.75"
        />
      </template>
      <g v-for="s in visible" :key="s.type">
        <path
          v-if="!s.dash && props.area !== false"
          :d="`${smoothPath(s.points.map((v, i) => ({ x: x(i), y: y(v) })))} L${x(n - 1).toFixed(1)},${(H - B).toFixed(1)} L${x(0).toFixed(1)},${(H - B).toFixed(1)} Z`"
          :fill="s.color"
          opacity="0.12"
        />
        <path
          :d="smoothPath(s.points.map((v, i) => ({ x: x(i), y: y(v) })))"
          fill="none"
          :stroke="s.color"
          :stroke-width="s.dash ? 1.8 : 2"
          :stroke-dasharray="s.dash ? '6 4' : undefined"
        />
      </g>
      <line
        v-if="hover"
        :x1="x(hover.i)"
        :x2="x(hover.i)"
        :y1="T"
        :y2="H - B"
        stroke="#8a94a6"
        stroke-dasharray="4 4"
        opacity="0.5"
      />
      <g v-if="hover">
        <circle v-if="showOrders && orders" :cx="x(hover.i)" :cy="yO(orders[hover.i])" r="3.5" fill="#232b3a" stroke="#fff" stroke-width="1.5" />
        <circle v-for="s in visible" :key="`h-${s.type}`" :cx="x(hover.i)" :cy="y(s.points[hover.i])" r="3.5" :fill="s.color" stroke="#fff" stroke-width="1.5" />
      </g>
      <template v-for="(lb, i) in labels" :key="`${lb}-${i}`">
        <text v-if="i % step === 0 || i === n - 1" :x="x(i)" :y="H - 10" text-anchor="middle" class="ax">{{ lb }}</text>
      </template>
    </svg>
    <div
      v-if="hover && tipRows.length"
      class="mt-tip"
      :style="{
        left: hover.px + 'px',
        top: hover.py + 'px',
        transform: hover.px > wrapW() - 190 ? 'translate(calc(-100% - 12px), -50%)' : 'translate(12px, -50%)',
      }"
    >
      <div class="mt-tip-date">{{ labels[hover.i] }}</div>
      <div v-for="r in tipRows" :key="r.name" class="mt-tip-line">
        <i :style="{ background: r.color }" />
        {{ r.name }}
        <b>{{ r.value.toLocaleString() }}{{ r.suffix || '' }}</b>
      </div>
    </div>
    <div class="trend-legend-bottom">
      <span
        v-if="orders"
        class="tl-item"
        :class="{ off: hideOrders }"
        :title="hideOrders ? '显示「订单量」' : '隐藏「订单量」'"
        @click="hideOrders = !hideOrders"
      >
        <i class="dash" :style="{ background: hideOrders ? '#d5d9e0' : '#232b3a' }" />
        订单量（右轴）
      </span>
      <span
        v-for="s in series"
        :key="s.type"
        class="tl-item"
        :class="{ off: hidden.has(s.type) }"
        :title="hidden.has(s.type) ? `显示「${s.type}」` : `隐藏「${s.type}」`"
        @click="toggle(s.type)"
      >
        <i :class="s.dash ? 'dash' : ''" :style="{ background: hidden.has(s.type) ? '#d5d9e0' : s.color }" />
        {{ s.type }}
      </span>
      <span
        v-if="bars"
        class="tl-item"
        :class="{ off: hideBars }"
        :title="hideBars ? `显示「${bars.name}」` : `隐藏「${bars.name}」`"
        @click="hideBars = !hideBars"
      >
        <i :style="{ background: hideBars ? '#d5d9e0' : bars.color }" />
        {{ bars.name }}（右轴）
      </span>
    </div>
  </div>
</template>
