<script setup lang="ts">
/* ---------- 计算说明（指标配置页内二级态）：以「当前平台已保存的指标配置」为口径实时演算——
   雷达图 + 示例商品逐指标计算过程（含顶部稽查总分汇总行）。行源＝配置行（权重/满分线/零分线），
   总分维度权重取该平台已保存的总分权重（funion:auditWeights:<plat>，缺省回退预设）。 ---------- */
import { computed, ref, watch } from 'vue';
import Modal from '../../components/Modal.vue';
import {
  PLATFORM_PRESETS, auditWeightsKeyOf, scoreOf, gradeOf,
  AUDIT_PLATS, loadSeriesPlatWeights, aggregateSeriesScore,
  type AuditDim, type AuditPlat, type AuditScope,
} from './qcAuditData';
import {
  CFG_DIMS, CFG_DIM_CN, CFG_DIM_COLOR, CFG_DTYPE_META,
  loadCfgMetrics, metricNameOf, hitSelLabel,
  type CfgDim, type CfgMetric,
} from './qcMetricCfgData';
import { SHOP_LOGO } from './qcOnlineData';

const props = withDefaults(defineProps<{ plat: AuditPlat; scope?: AuditScope }>(), { scope: 'product' });

/* 计算方式说明：弹窗承载（原页顶三行说明文案收进弹窗） */
const helpOpen = ref(false);

/* 总分维度权重：取该平台×维度已保存值，缺省回退预设（与权重配置页同源） */
const loadDims = (p: AuditPlat): Record<AuditDim, number> => {
  const preset = PLATFORM_PRESETS[p].dims;
  try {
    const raw = localStorage.getItem(auditWeightsKeyOf(p, props.scope));
    if (raw) {
      const d = (JSON.parse(raw) as { dims?: Partial<Record<AuditDim, number>> }).dims;
      if (d) return { ...preset, ...d } as Record<AuditDim, number>;
    }
  } catch { /* 回退预设 */ }
  return { ...preset };
};

const rows = ref<CfgMetric[]>([]);
const dims = ref<Record<AuditDim, number>>(loadDims(props.plat));
/* 实际值可手动输入：得分/维度分/总分/雷达即时重算（初值取配置行示例值 demo） */
const metrics = ref<Record<string, number>>({});
const reload = (p: AuditPlat) => {
  rows.value = loadCfgMetrics(p, props.scope);
  dims.value = loadDims(p);
  metrics.value = Object.fromEntries(rows.value.map((m) => [m.id, m.demo ?? m.fullLine]));
};
reload(props.plat);
watch(() => props.plat, reload);
const setMetric = (id: string, raw: number, dtype: CfgMetric['dtype']) => {
  const n = Number(raw);
  /* 命中问题实际值为次数（整数），真实数据为百分比（一位小数） */
  metrics.value[id] = Number.isFinite(n) ? (dtype === '命中问题' ? Math.max(0, Math.round(n)) : Math.max(0, Math.round(n * 10) / 10)) : 0;
};

/* 仅取有指标的维度参与演算 */
const DIMS = computed(() => CFG_DIMS.filter((d) => rows.value.some((m) => m.dim === d)));
const rowsOf = (d: CfgDim) => rows.value.filter((m) => m.dim === d);
const scoreOfRow = (m: CfgMetric) => scoreOf(metrics.value[m.id] ?? m.demo, m.fullLine, m.zeroLine);
const dimScoreOf = (d: CfgDim): number => {
  const rs = rowsOf(d);
  const tw = rs.reduce((a, m) => a + (m.weight || 0), 0);
  if (!tw) return 0;
  const acc = rs.reduce((a, m) => a + scoreOfRow(m) * (m.weight || 0), 0);
  return Math.round((acc / tw) * 10) / 10;
};
const dimCalc = computed(() => DIMS.value.map((d) => {
  const score = dimScoreOf(d);
  const w = dims.value[d as AuditDim] ?? 0;
  return { d, score, w, weighted: Math.round(score * w) / 10 };
}));
const total = computed(() => {
  const tw = dimCalc.value.reduce((a, x) => a + x.w, 0);
  if (!tw) return 0;
  const acc = dimCalc.value.reduce((a, x) => a + x.score * x.w, 0);
  return Math.round((acc / tw) * 10) / 10;
});
const totalRounded = computed(() => Math.round(total.value));
const grade = computed(() => gradeOf(totalRounded.value));

/* ---------- 系列编码分·平台权重层汇总：平台分 → 有效权重（不出分平均分配）→ 系列总分 ---------- */
const platWeights = ref<Record<AuditPlat, number>>(loadSeriesPlatWeights());
const issuing = ref<Record<AuditPlat, boolean>>(Object.fromEntries(AUDIT_PLATS.map((p) => [p, true])) as Record<AuditPlat, boolean>);
const fmt1 = (n: number) => Math.round(n * 10) / 10;
/* 非当前平台：该平台已保存配置×示例值演算；当前平台随手动实际值（total）即时联动 */
const demoPlatScore = (p: AuditPlat): number => {
  const rs = loadCfgMetrics(p, props.scope);
  const ds = loadDims(p);
  let acc = 0;
  let tw = 0;
  for (const d of CFG_DIMS.filter((x) => rs.some((m) => m.dim === x))) {
    const dr = rs.filter((m) => m.dim === d);
    const iw = dr.reduce((a, m) => a + (m.weight || 0), 0);
    if (!iw) continue;
    const sc = dr.reduce((a, m) => a + scoreOf(m.demo ?? m.fullLine, m.fullLine, m.zeroLine) * (m.weight || 0), 0) / iw;
    const w = ds[d as AuditDim] ?? 0;
    acc += sc * w;
    tw += w;
  }
  return tw ? fmt1(acc / tw) : 0;
};
const platEntries = computed(() => AUDIT_PLATS.map((p) => ({
  plat: p,
  score: issuing.value[p] ? (p === props.plat ? total.value : demoPlatScore(p)) : null,
})));
const agg = computed(() => aggregateSeriesScore(platWeights.value, platEntries.value));
const aggGrade = computed(() => gradeOf(Math.round(agg.value.total ?? 0)));

interface IndRow { id: string; name: string; sub: string; dtype: CfgMetric['dtype']; v: number; full: number; zero: number; s: number; w: number; weighted: number }
/* 实际值/满分线/零分线单位随数据类型：命中问题＝次，真实数据＝% */
const unitOf = (r: IndRow) => (r.dtype === '命中问题' ? '次' : '%');
const rowsByDim = computed(() => {
  const m: Record<string, IndRow[]> = {};
  for (const r of rows.value) {
    const v = metrics.value[r.id] ?? r.demo;
    const s = scoreOf(v, r.fullLine, r.zeroLine);
    const jl = r.dtype === '命中问题' ? r.hits.map(hitSelLabel).join('、') : '';
    (m[r.dim] ??= []).push({
      id: r.id, name: metricNameOf(r), sub: jl.length > 16 ? `${jl.slice(0, 16)}…` : jl,
      dtype: r.dtype, v, full: r.fullLine, zero: r.zeroLine, s, w: r.weight, weighted: Math.round(s * r.weight) / 10,
    });
  }
  return m;
});

/* 雷达图：每维取前两个指标（最多六轴）；本商品 vs 行业基准 */
const RADAR_BASE = [60, 65, 62, 70, 68, 70];
const radarRows = computed(() => {
  const out: CfgMetric[] = [];
  for (const d of DIMS.value) out.push(...rowsOf(d).slice(0, 2));
  return out.slice(0, 6);
});
const axisCount = computed(() => Math.max(3, radarRows.value.length));
const CX = 150;
const CY = 132;
const R = 92;
const ang = (i: number) => ((-90 + i * (360 / axisCount.value)) * Math.PI) / 180;
const pt = (i: number, v: number) => {
  const rr = (R * v) / 100;
  return `${(CX + rr * Math.cos(ang(i))).toFixed(1)},${(CY + rr * Math.sin(ang(i))).toFixed(1)}`;
};
const axisEnd = (i: number) => pt(i, 100).split(',').map(Number);
const gridPts = (lvl: number) => radarRows.value.map((_, i) => pt(i, lvl)).join(' ');
const labelPos = (i: number) => {
  const lr = R + 24;
  return { x: (CX + lr * Math.cos(ang(i))).toFixed(1), y: (CY + lr * Math.sin(ang(i))).toFixed(1) };
};
const radarLabel = (m: CfgMetric) => {
  const n = metricNameOf(m);
  return n.length > 6 ? `${n.slice(0, 6)}…` : n;
};
const sampleVals = computed(() => radarRows.value.map((m) => scoreOfRow(m)));
const samplePts = computed(() => sampleVals.value.map((v, i) => pt(i, v)).join(' '));
const basePts = computed(() => radarRows.value.map((_, i) => pt(i, RADAR_BASE[i % RADAR_BASE.length])).join(' '));

const dimColor = (d: CfgDim) => CFG_DIM_COLOR[d];
</script>

<template>
  <div class="qc-au-wrap">
    <div class="qc-calc-helpbar">
      <button type="button" class="sg-btn sm" @click="helpOpen = true">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6.2" /><path d="M6.4 6.1a1.7 1.7 0 1 1 2.4 1.6c-.5.2-.8.6-.8 1.1v.3" /><path d="M8 11.1v.1" /></svg>
        计算方式说明
      </button>
    </div>
    <!-- 系列编码分：平台权重层汇总（平台分→有效权重→系列总分）；出分开关演算不出分权重平均分配 -->
    <div v-if="scope === 'series'" class="qc-au-card">
      <div class="qc-au-card-hd">
        <span class="qc-au-card-t">系列总分汇总 · 平台权重层</span>
        <span class="qc-au-tip">平台分取各平台已保存配置演算；切换「出分」可演算不出分平台的权重平均分配</span>
      </div>
      <table class="qc-au-tbl">
        <thead>
          <tr>
            <th>平台</th>
            <th style="width: 90px">平台分</th>
            <th style="width: 90px">出分状态</th>
            <th style="width: 100px">平台权重</th>
            <th style="width: 150px">有效权重</th>
            <th style="width: 100px">加权分</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in platEntries" :key="e.plat" :class="{ off: e.score == null }">
            <td><span class="qc-au-platchip"><img class="plat-logo" :src="SHOP_LOGO[e.plat]" :alt="e.plat">{{ e.plat }}</span></td>
            <td class="qc-au-mono"><b v-if="e.score != null">{{ e.score }}</b><span v-else>—</span></td>
            <td>
              <button type="button" class="qc-au-switch" :class="{ on: issuing[e.plat] }" :title="issuing[e.plat] ? '点击设为不出分' : '点击设为出分'" @click="issuing[e.plat] = !issuing[e.plat]"><i /></button>
            </td>
            <td class="qc-au-mono">{{ platWeights[e.plat] }}%</td>
            <td class="qc-au-mono">{{ fmt1(agg.effective[e.plat]) }}%<span v-if="e.score != null && agg.share > 0" class="qc-au-dimrow-sub">含分摊 +{{ fmt1(agg.share) }}</span></td>
            <td class="qc-au-mono">{{ e.score != null ? fmt1((e.score * agg.effective[e.plat]) / 100) : '—' }}</td>
          </tr>
          <tr class="qc-au-totalrow">
            <td colspan="4">系列总分 = Σ 平台分 × 有效权重 ÷ 100<span v-if="agg.share > 0" class="qc-au-dimrow-sub">不出分平台权重已平均分配</span></td>
            <td colspan="2" class="qc-au-mono">
              <template v-if="agg.total != null">
                <b :style="{ color: aggGrade.color }">{{ agg.total }}</b>
                <span class="qc-au-tag" :style="{ background: `${aggGrade.color}1a`, color: aggGrade.color }">{{ aggGrade.name }}</span>
              </template>
              <span v-else>全平台不出分，系列不出分</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="qc-au-grid">
      <!-- 雷达图 -->
      <div class="qc-au-card qc-au-radar-card">
        <div class="qc-au-card-hd">
          <span class="qc-au-card-t">评分雷达</span>
          <span class="qc-au-tip">每维取前两个指标（0-100 得分）</span>
        </div>
        <svg viewBox="0 0 300 284" class="qc-au-radar">
          <polygon v-for="lvl in [25, 50, 75, 100]" :key="lvl" :points="gridPts(lvl)" class="ring" />
          <line v-for="(a, i) in radarRows" :key="a.id" :x1="CX" :y1="CY" :x2="axisEnd(i)[0]" :y2="axisEnd(i)[1]" class="axis" />
          <text v-for="(a, i) in radarRows" :key="`t${a.id}`" :x="labelPos(i).x" :y="labelPos(i).y" class="lbl" text-anchor="middle">{{ radarLabel(a) }}</text>
          <polygon :points="basePts" class="base" />
          <polygon :points="samplePts" class="sample" />
          <circle v-for="(v, i) in sampleVals" :key="`c${i}`" :cx="pt(i, v).split(',')[0]" :cy="pt(i, v).split(',')[1]" r="3.2" class="dot" />
        </svg>
        <div class="qc-au-legend">
          <span class="qc-au-legend-i"><i class="me" />{{ scope === 'series' ? '本系列' : '本商品' }}</span>
          <span class="qc-au-legend-i"><i class="base" />行业基准</span>
        </div>
      </div>

      <!-- 计算过程 -->
      <div class="qc-au-card">
        <div class="qc-au-card-hd">
          <span class="qc-au-card-t">示例计算过程 · 「{{ plat }}」已保存配置</span>
          <span class="qc-au-tip">实际值可手动改写，得分/维度分/总分即时重算</span>
        </div>
        <table class="qc-au-tbl">
          <thead>
            <tr>
              <th style="width: 88px">维度</th>
              <th style="width: 92px">数据类型</th>
              <th>指标</th>
              <th style="width: 100px">实际值</th>
              <th style="width: 68px">满分线</th>
              <th style="width: 68px">零分线</th>
              <th style="width: 60px">得分</th>
              <th style="width: 60px">权重</th>
              <th style="width: 70px">加权分</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="dc in dimCalc" :key="dc.d">
              <tr class="qc-au-dimrow">
                <td :rowspan="(rowsByDim[dc.d]?.length ?? 0) + 1" class="qc-au-dimcell">
                  <span class="qc-au-dimchip"><i :style="{ background: dimColor(dc.d) }"></i>{{ CFG_DIM_CN[dc.d] }}</span>
                </td>
                <td colspan="8">
                  <b>维度分 {{ dc.score }}</b>
                  <span class="qc-au-dimrow-sub">总分权重 {{ dc.w }}% · 加权 {{ dc.weighted }}</span>
                </td>
              </tr>
              <tr v-for="r in rowsByDim[dc.d]" :key="r.id">
                <td><span class="qc-calc-dtype" :style="{ background: CFG_DTYPE_META[r.dtype].bg, color: CFG_DTYPE_META[r.dtype].color }">{{ r.dtype }}</span></td>
                <td>{{ r.name }}<span v-if="r.sub" class="qc-au-ind-cal">{{ r.sub }}</span></td>
                <td class="qc-au-mono">
                  <div class="qc-au-vcell">
                    <input class="qc-au-num sm" type="number" min="0" :step="r.dtype === '命中问题' ? 1 : 0.1" :value="r.v" @input="setMetric(r.id, Number(($event.target as HTMLInputElement).value), r.dtype)">
                    <span class="qc-au-unit">{{ unitOf(r) }}</span>
                  </div>
                </td>
                <td class="qc-au-mono">≤{{ r.full }}{{ unitOf(r) }}</td>
                <td class="qc-au-mono">≥{{ r.zero }}{{ unitOf(r) }}</td>
                <td class="qc-au-mono"><b :style="{ color: r.s >= 85 ? '#1f9d55' : r.s >= 60 ? '#202532' : '#e5484d' }">{{ r.s }}</b></td>
                <td class="qc-au-mono">{{ r.w }}%</td>
                <td class="qc-au-mono">{{ r.weighted }}</td>
              </tr>
            </template>
            <tr class="qc-au-totalrow">
              <td colspan="7">{{ scope === 'series' ? '平台分' : '稽查总分' }} = {{ dimCalc.map((d) => `${d.score}×${d.w}%`).join(' + ') }}</td>
              <td colspan="2" class="qc-au-mono">
                <b :style="{ color: grade.color }">{{ total }} ≈ {{ totalRounded }}</b>
                <span class="qc-au-tag" :style="{ background: `${grade.color}1a`, color: grade.color }">{{ grade.name }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 计算方式说明弹窗：单指标得分/加权分/维度分/维度加权分/稽查总分 五条口径 -->
    <Modal v-if="helpOpen" title="计算方式说明" :sub="`口径取「${plat}」当前已保存配置`" @close="helpOpen = false">
      <div class="qc-calc-flist">
        <div class="qc-calc-frow">
          <b>单指标得分</b>
          <span>（零分线 − 实际值）÷（零分线 − 满分线）× 100；实际值 ≤ 满分线按 100 分、≥ 零分线按 0 分</span>
        </div>
        <div class="qc-calc-frow">
          <b>指标加权分</b>
          <span>指标得分 × 维度内权重 ÷ 10（例：70 分 × 35 ÷ 10 = 245，即表中「加权分」列）</span>
        </div>
        <div class="qc-calc-frow">
          <b>维度分</b>
          <span>（指标得分1 × 维度内权重1 + 指标得分2 × 维度内权重2 + …）÷ 维度内权重合计</span>
        </div>
        <div class="qc-calc-frow">
          <b>维度加权分</b>
          <span>维度分 × 总分权重 ÷ 10（例：80.7 × 50 ÷ 10 = 403.5，即维度行「加权」）</span>
        </div>
        <div class="qc-calc-frow">
          <b>{{ scope === 'series' ? '平台分' : '稽查总分' }}</b>
          <span>（维度分1 × 总分权重1 + 维度分2 × 总分权重2 + …）÷ 维度权重合计</span>
        </div>
        <div v-if="scope === 'series'" class="qc-calc-frow">
          <b>系列总分</b>
          <span>（平台分1 × 有效权重1 + 平台分2 × 有效权重2 + …）÷ 100；平台分即该平台按上述口径算得的总分</span>
        </div>
        <div v-if="scope === 'series'" class="qc-calc-frow">
          <b>不出分分配</b>
          <span>不出分平台（无数据/未过出分门槛）的权重平均分配给其他出分平台，有效权重 = 平台权重 + 分摊份额；全平台不出分则系列不出分</span>
        </div>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.qc-calc-dtype { display: inline-block; font-size: 12px; border-radius: 6px; padding: 2px 8px; white-space: nowrap; }
/* 说明入口行：右端轻量按钮，取代原页顶三行说明横幅 */
.qc-calc-helpbar { display: flex; justify-content: flex-end; margin-bottom: 12px; }
.qc-calc-helpbar .sg-btn svg { margin-right: 4px; vertical-align: -2px; }
/* 弹窗公式清单：标签定宽贴最长标签，公式换行对齐 */
.qc-calc-flist { display: flex; flex-direction: column; gap: 14px; }
.qc-calc-frow { display: flex; gap: 12px; }
.qc-calc-frow b { flex: none; width: 76px; font-size: var(--fs-base); font-weight: var(--fw-medium); color: var(--color-text-1); }
.qc-calc-frow span { font-size: var(--fs-base); color: var(--color-text-2); line-height: 1.7; }
</style>
