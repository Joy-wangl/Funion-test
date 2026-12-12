<script setup lang="ts">
/* ---------- 数据同步监控：同步概览 / 同步任务 / 失败明细 三二级路由 ---------- */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { pushToast } from '../../components/toast';
import BubbleSelect from '../../components/BubbleSelect.vue';
import Modal from '../../components/Modal.vue';
import QcRangeToggle from './QcRangeToggle.vue';
import MetricTrendChart, { type MetricSeriesDef } from './MetricTrendChart.vue';
import {
  SYNC_AXIS, SYNC_BASE_DATE, SYNC_DAY_TOTALS, SYNC_FAIL_SHOPS, SYNC_FAILS, SYNC_MATRIX, SYNC_PLATS, SYNC_SCENARIOS,
  SYNC_SCENES, SYNC_SHOPS, SYNC_SOURCES, SYNC_TYPES,
  fmtNum, fmtWan, sourceStatus, syncPlatOf, syncSceneOf,
  type SyncPlatKey, type SyncScenario, type SyncSource, type SyncTypeKey,
} from './qcSyncData';
import type { DateRange, RangeKey } from './qcCenterData';
import '../knowledge/Knowledge.css';

export type SyncView = 'overview' | 'tasks' | 'fail';
const props = defineProps<{ sub: SyncView; onNav: (s: SyncView) => void }>();

const SUB_TITLES: Record<SyncView, string> = { overview: '同步概览', tasks: '同步任务', fail: '失败明细' };

/* ---------- 页头共用查询：时间档（日历区间）＋刷新＋自动刷新 ---------- */
const RANGE_OPTS: { key: RangeKey; label: string }[] = [
  { key: '7d', label: '近7天' },
  { key: '14d', label: '近14天' },
  { key: '30d', label: '近30天' },
  { key: 'custom', label: '自定义' },
];
const range = ref<RangeKey>('7d');
const custom = ref<DateRange>({ start: SYNC_AXIS[23], end: SYNC_AXIS[29] });
const win = computed<[number, number]>(() => {
  if (range.value === '7d') return [23, 29];
  if (range.value === '14d') return [16, 29];
  if (range.value === '30d') return [0, 29];
  let a = SYNC_AXIS.indexOf(custom.value.start);
  let b = SYNC_AXIS.indexOf(custom.value.end);
  if (a < 0) a = 23;
  if (b < 0) b = 29;
  if (a > b) [a, b] = [b, a];
  return [a, b];
});
const pad2 = (n: number) => String(n).padStart(2, '0');
const stamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};
const updatedAt = ref('2026-11-27 14:34:10');
const auto = ref(false);
let timer: ReturnType<typeof setInterval> | null = null;
const refresh = () => { updatedAt.value = stamp(); pushToast('同步监控数据已刷新', 'success'); };
watch(auto, (on) => {
  if (timer) { clearInterval(timer); timer = null; }
  if (on) timer = setInterval(() => { updatedAt.value = stamp(); }, 30000);
});
onBeforeUnmount(() => { if (timer) clearInterval(timer); });

/* ---------- 概览：KPI 五卡 ---------- */
const abnormal = computed(() => SYNC_SOURCES.filter((s) => s.lag >= 2).length);
const warning = computed(() => SYNC_SOURCES.filter((s) => s.lag === 1 && s.channel !== '内部预聚合').length);

/* ---------- 概览：今日数据总览（平台×数据类型矩阵派生，数字与失败明细/店铺明细精确闭环） ---------- */
const typeOf = (k: SyncTypeKey) => SYNC_TYPES.find((t) => t.key === k)!;
const matOk = computed(() => SYNC_MATRIX.reduce((s, r) => s + SYNC_TYPES.reduce((a, t) => a + r.cells[t.key].ok, 0), 0));
const matFail = computed(() => SYNC_MATRIX.reduce((s, r) => s + SYNC_TYPES.reduce((a, t) => a + r.cells[t.key].fail, 0), 0));
const failShopCount = computed(() => new Set(SYNC_FAIL_SHOPS.map((s) => s.name)).size);
const kpiReview = computed(() => {
  const byPlat = SYNC_MATRIX.map((r) => ({ plat: r.plat, v: r.cells.review.ok })).sort((a, b) => b.v - a.v);
  return {
    ok: byPlat.reduce((s, x) => s + x.v, 0),
    top: byPlat.slice(0, 2).map((x) => `${syncPlatOf(x.plat).name} ${fmtWan(x.v)}`).join(' · '),
  };
});
const kpiAfter = computed(() => {
  const byPlat = SYNC_MATRIX.map((r) => ({ plat: r.plat, v: r.cells.after.ok })).sort((a, b) => b.v - a.v);
  const fail = SYNC_MATRIX.reduce((s, r) => s + r.cells.after.fail, 0);
  return {
    ok: byPlat.reduce((s, x) => s + x.v, 0),
    fail,
    shops: SYNC_MATRIX.reduce((s, r) => s + r.cells.after.shops, 0),
    top: byPlat.slice(0, 2).map((x) => `${syncPlatOf(x.plat).name} ${fmtWan(x.v)}`).join(' · '),
  };
});
const typeTotal = (t: SyncTypeKey) => SYNC_MATRIX.reduce((s, r) => s + r.cells[t].ok + r.cells[t].fail, 0);
const drillPlatFail = (p?: SyncPlatKey) => {
  failPlat.value = p ? syncPlatOf(p).name : '全部';
  failScene.value = '全部';
  failQ.value = '';
  range.value = 'custom';
  custom.value = { start: SYNC_BASE_DATE, end: SYNC_BASE_DATE };
  page.value = 1;
  props.onNav('fail');
};
/* 失败店铺：矩阵失败格店铺聚合（店铺×数据类型一行） */
const failShops = computed(() => SYNC_FAIL_SHOPS
  .map((s) => ({ ...s, typeName: SYNC_TYPES.find((t) => t.key === s.type)!.name }))
  .sort((a, b) => b.fail - a.fail));
const failShopModal = ref<{ platName: string; typeName: string; rows: typeof failShops.value } | null>(null);
const openFailShops = (plat?: SyncPlatKey, type?: SyncTypeKey) => {
  let rows = failShops.value;
  let platName = '全部平台';
  let typeName = '全部数据类型';
  if (plat) { rows = rows.filter((r) => r.plat === plat); platName = syncPlatOf(plat).name; }
  if (type) { rows = rows.filter((r) => r.type === type); typeName = typeOf(type).name; }
  failShopModal.value = { platName, typeName, rows };
};
const shopFailStatus = (today: number) => (today === 0 ? '离线' : '部分失败');

/* ---------- 概览：窗口同步趋势（双轴：成功量/失败量，图例 chips 显隐） ---------- */
const hiddenSeries = ref<Set<string>>(new Set());
const toggleSeries = (key: string) => {
  const next = new Set(hiddenSeries.value);
  if (next.has(key)) next.delete(key); else next.add(key);
  hiddenSeries.value = next;
};
const trendLabels = computed(() => SYNC_AXIS.slice(win.value[0], win.value[1] + 1).map((d) => d.slice(5)));
const trendSeries = computed<MetricSeriesDef[]>(() => {
  const [s, e] = win.value;
  const pts = SYNC_DAY_TOTALS.slice(s, e + 1);
  return [
    { key: 'ok', name: '同步成功量', color: '#4f7cff', points: pts.map((p) => p.ok), format: fmtWan, axis: 'left' },
    { key: 'fail', name: '同步失败量', color: '#f56c6c', points: pts.map((p) => p.fail), format: fmtWan, axis: 'right' },
  ];
});
const seriesWindowSum = (key: string) => trendSeries.value.find((s) => s.key === key)!.points.reduce((a, b) => a + b, 0);

/* ---------- 概览：数据源到达明细（默认收起） ---------- */
const arriveOpen = ref(false);

/* ---------- 概览：告警（断流/失败率高/今日未执行，随基准日联动） ---------- */
const pct = (r: number) => `${Math.round(r * 10) / 10}%`;
const dayRate = (ok: number | null, fail: number | null): number => {
  if (ok === null || fail === null || ok + fail <= 0) return 0;
  return (fail / (ok + fail)) * 100;
};
const windowRate = (sc: SyncScenario): number | null => {
  if (sc.noOk) return null;
  let ok = 0; let fail = 0;
  for (let i = win.value[0]; i <= win.value[1]; i++) {
    const d = sc.days[i];
    if (d && d.ok !== null && d.fail !== null) { ok += d.ok; fail += d.fail; }
  }
  return ok + fail > 0 ? (fail / (ok + fail)) * 100 : null;
};
interface SyncAlert { tone: 'error' | 'warning'; tp: string; title: string; ds: string; sg: string }
const alerts = computed<SyncAlert[]>(() => {
  const out: SyncAlert[] = [];
  const [, e] = win.value;
  for (const s of SYNC_SOURCES) {
    if (s.lag >= 2) {
      out.push({
        tone: 'error', tp: '预聚合滞后', title: `${s.name}：断流 ${s.lag} 天`,
        ds: `最新数据日 ${s.latest}（滞后 ${s.lag} 天），昨日 0 条，近 7 日均 ${s.avg7.toLocaleString()} 条。`,
        sg: '建议：检查本服务预聚合任务是否执行（日志关键字 QcShopGoodsPrecompute / QcWideDeepRefresh），或上游采集是否断流。',
      });
    }
  }
  for (const sc of SYNC_SCENARIOS) {
    const d = sc.days[e];
    if (d && d.ok !== null && d.fail !== null && dayRate(d.ok, d.fail) >= 5) {
      out.push({
        tone: 'warning', tp: '任务失败', title: `${sc.name} 基准日失败率 ${pct(dayRate(d.ok, d.fail))}`,
        ds: `执行 ${d.rounds} 轮，成功 ${d.ok} 条，失败 ${d.fail} 条，最后执行 ${d.last}。`,
        sg: '建议：在失败明细中按平台/错误码定位：授权过期、风控限流或接口变更；必要时暂停任务后重试。',
      });
    }
    if (!d && sc.days[e - 1]) {
      out.push({
        tone: 'warning', tp: '任务未执行', title: `${sc.name} 今日未执行`,
        ds: `最近执行日 ${sc.days[e - 1]!.last.slice(0, 10)}，近 1 天有执行记录。`,
        sg: '建议：检查采集调度是否停用或尚未到执行时点；若为计划内停用请忽略。',
      });
    }
  }
  return out;
});

/* ---------- 概览：数据到达 ---------- */
const ARRIVE_CRITERIA = '判定口径：' + SYNC_SOURCES.map((s) => `${s.name} 按 ${s.timeField}`).join('；');
const dodOf = (s: SyncSource): number | null => (s.yesterday > 0 ? ((s.today - s.yesterday) / s.yesterday) * 100 : null);
const sparkPoints = (vals: number[]): string => {
  const max = Math.max(...vals, 1);
  return vals.map((v, i) => `${(i * (88 / 6)).toFixed(1)},${(19 - (v / max) * 16).toFixed(1)}`).join(' ');
};
const shopSrc = ref<SyncSource | null>(null);
const shopRows = computed(() => {
  if (!shopSrc.value) return [];
  return [...(SYNC_SHOPS[shopSrc.value.key] ?? [])].sort((a, b) => (a.status === '正常' ? 1 : 0) - (b.status === '正常' ? 1 : 0));
});

/* ---------- 同步任务：矩阵 ---------- */
const matrixDays = computed(() => SYNC_AXIS.slice(win.value[0], win.value[1] + 1));
const cellTone = (sc: SyncScenario, i: number): string => {
  const d = sc.days[win.value[0] + i];
  if (!d) return 'none';
  if (sc.noOk) return 'nook';
  const r = dayRate(d.ok, d.fail);
  if (r === 0) return 'ok';
  return r < 5 ? 'part' : 'high';
};
const cellTitle = (sc: SyncScenario, i: number): string => {
  const date = matrixDays.value[i];
  const d = sc.days[win.value[0] + i];
  if (!d) return `${date} · 未执行`;
  if (sc.noOk) return `${date} · 执行 ${d.rounds} 轮 · 上游未报成功数 · 最后执行 ${d.last}`;
  return `${date} · 执行 ${d.rounds} 轮 · 成功 ${d.ok} · 失败 ${d.fail} · 最后执行 ${d.last}`;
};
const rateTone = (r: number | null): string => {
  if (r === null) return 'none';
  if (r === 0) return 'ok';
  return r < 5 ? 'part' : 'high';
};
const LEGEND = [
  { tone: 'ok', label: '成功' },
  { tone: 'part', label: '部分失败' },
  { tone: 'high', label: '失败率高' },
  { tone: 'none', label: '未执行' },
  { tone: 'off', label: '已停用' },
  { tone: 'nook', label: '上游未报成功数' },
];

/* ---------- 失败明细：筛选＋分页；矩阵格点钻取预筛 ---------- */
const failPlat = ref('全部');
const failScene = ref('全部');
const failQ = ref('');
const platOptions = ['全部', ...SYNC_PLATS.map((p) => p.name)];
const sceneOptions = ['全部', ...SYNC_SCENES.map((s) => s.label)];
const drillFail = (sc: SyncScenario, i: number) => {
  const date = matrixDays.value[i];
  failPlat.value = syncPlatOf(sc.plat).name;
  failScene.value = syncSceneOf(sc.sceneKey)?.label ?? '全部';
  failQ.value = '';
  range.value = 'custom';
  custom.value = { start: date, end: date };
  page.value = 1;
  props.onNav('fail');
};
const failRows = computed(() => {
  const [s, e] = win.value;
  const lo = SYNC_AXIS[s]; const hi = SYNC_AXIS[e];
  const q = failQ.value.trim().toLowerCase();
  return SYNC_FAILS.filter((r) => {
    if (r.date < lo || r.date > hi) return false;
    if (failPlat.value !== '全部' && syncPlatOf(r.plat).name !== failPlat.value) return false;
    if (failScene.value !== '全部' && syncSceneOf(r.scene)?.label !== failScene.value) return false;
    if (q && !`${r.code} ${r.reason} ${r.sub} ${syncSceneOf(r.scene)?.label ?? ''}`.toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => (a.date === b.date ? b.count - a.count : a.date < b.date ? 1 : -1));
});
const pageSize = ref(20);
const page = ref(1);
const pageCount = computed(() => Math.max(1, Math.ceil(failRows.value.length / pageSize.value)));
const pageRows = computed(() => failRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed<(number | 'gap')[]>(() => {
  const n = pageCount.value; const p = page.value;
  if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1);
  const set = [...new Set([1, n, p - 1, p, p + 1].filter((x) => x >= 1 && x <= n))].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  set.forEach((x, i) => { if (i > 0 && x - set[i - 1] > 1) out.push('gap'); out.push(x); });
  return out;
});
const jumpVal = ref('');
const onJump = () => {
  const n = Number(jumpVal.value);
  if (n >= 1 && n <= pageCount.value) page.value = n;
  jumpVal.value = '';
};
const onPageSize = (v: string) => { pageSize.value = Number(v.replace('条/页', '')); page.value = 1; };
watch([failPlat, failScene, failQ, range, custom], () => { page.value = 1; });
</script>

<template>
  <div class="qc-sync-page">
    <!-- 页头：左标题＋右共用查询（时间档日历区间/刷新/自动刷新/更新于） -->
    <div class="qc-sync-topbar">
      <div class="qc-sync-title">{{ SUB_TITLES[props.sub] }}</div>
      <div class="qc-sync-tools">
        <QcRangeToggle :value="range" :custom="custom" :labels="RANGE_OPTS" :on-change="(r: RangeKey) => (range = r)" :on-custom="(d: DateRange) => (custom = d)" />
        <button type="button" class="qc-sync-refresh" @click="refresh">刷新</button>
        <button type="button" class="qc-sync-switch" :class="{ on: auto }" role="switch" :aria-checked="auto" @click="auto = !auto"><i /></button>
        <span class="qc-sync-auto-lb">自动刷新</span>
        <span class="qc-sync-updated">更新于 {{ updatedAt }}</span>
      </div>
    </div>

    <!-- 二级①：同步概览 -->
    <template v-if="props.sub === 'overview'">
      <!-- 今日数据总览：五卡与下方平台矩阵/失败店铺/失败明细同源闭环 -->
      <div class="qc-ov-panel">
        <div class="qc-sec-head"><div class="qc-sec-title">今日数据总览</div></div>
        <div class="qc-flat-grid cols-5">
          <div class="flat-card">
            <div class="k">今日同步成功</div>
            <div class="v">{{ fmtWan(matOk) }}</div>
            <div class="sub">{{ SYNC_BASE_DATE }} · 全平台全数据类型</div>
          </div>
          <div class="flat-card clickable" title="点击查看基准日失败明细" @click="drillPlatFail()">
            <div class="k">今日同步失败</div>
            <div class="v bad">{{ fmtWan(matFail) }}</div>
            <div class="sub">
              <a class="kb-link" @click.prevent="drillPlatFail()">失败明细</a>
              <a class="kb-link" @click.prevent="openFailShops()">失败店铺 {{ failShopCount }}</a>
            </div>
          </div>
          <div class="flat-card clickable" title="点击查看失败店铺" @click="openFailShops()">
            <div class="k">失败店铺</div>
            <div class="v" :class="{ bad: failShopCount > 0 }">{{ failShopCount }}</div>
            <div class="sub">今日有同步失败的店铺</div>
          </div>
          <div class="flat-card">
            <div class="k">评价同步量</div>
            <div class="v">{{ fmtWan(kpiReview.ok) }}</div>
            <div class="sub">{{ kpiReview.top }}</div>
          </div>
          <div class="flat-card">
            <div class="k">售后订单同步量</div>
            <div class="v">{{ fmtWan(kpiAfter.ok) }}</div>
            <div class="sub">
              <span>失败 <b class="txt-bad">{{ fmtWan(kpiAfter.fail) }}</b> · 失败店铺 {{ kpiAfter.shops }}</span>
              <span>{{ kpiAfter.top }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 平台 × 数据类型：今日同步分布；失败格红色可点钻失败明细，店铺数可点看失败店铺 -->
      <div class="qc-ov-panel">
        <div class="qc-sec-head">
          <div class="qc-sec-title" :title="`成功/失败为 ${SYNC_BASE_DATE} 当日同步条数，与失败明细、失败店铺同源；点击红色失败数钻取该平台失败明细`">平台 × 数据类型 · 今日同步分布</div>
        </div>
        <div class="qc-sync-mwrap">
          <table class="qc-sync-matrix plat">
            <thead>
              <tr>
                <th class="c-sc">平台</th>
                <th v-for="t in SYNC_TYPES" :key="t.key">{{ t.name }}</th>
                <th class="c-rate">今日合计</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in SYNC_MATRIX" :key="r.plat">
                <td class="c-sc">
                  <span class="qc-sync-plat"><img :src="syncPlatOf(r.plat).logo" alt="">{{ syncPlatOf(r.plat).name }}</span>
                </td>
                <td v-for="t in SYNC_TYPES" :key="t.key">
                  <div class="qc-mx-cell">
                    <span v-if="!r.cells[t.key].ok && !r.cells[t.key].fail" class="qc-mx-none">—</span>
                    <template v-else>
                      <b>{{ fmtWan(r.cells[t.key].ok) }}</b>
                      <span
                        v-if="r.cells[t.key].fail"
                        class="qc-mx-fail"
                        :title="`失败 ${r.cells[t.key].fail.toLocaleString()} 条 · 点击查看该平台失败明细`"
                        @click="drillPlatFail(r.plat)"
                      >失败 {{ fmtWan(r.cells[t.key].fail) }}</span>
                      <a
                        v-if="r.cells[t.key].shops"
                        class="kb-link qc-mx-shops"
                        @click.prevent="openFailShops(r.plat, t.key)"
                      >{{ r.cells[t.key].shops }} 店</a>
                    </template>
                  </div>
                </td>
                <td class="c-rate"><b class="qc-mx-total">{{ fmtWan(r.total) }}</b></td>
              </tr>
              <tr class="qc-mx-sumrow">
                <td class="c-sc"><b>合计</b></td>
                <td v-for="t in SYNC_TYPES" :key="t.key"><b>{{ fmtWan(typeTotal(t.key)) }}</b></td>
                <td class="c-rate"><b>{{ fmtWan(matOk + matFail) }}</b></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 窗口同步趋势：双轴曲线置灰底卡，图例 chips 显隐 -->
      <div class="qc-ov-panel">
        <div class="qc-sec-head"><div class="qc-sec-title">同步趋势</div></div>
        <div class="mt-chart-card">
          <div class="mt-legend qc-sync-legrow">
            <button
              v-for="s in trendSeries"
              :key="s.key"
              type="button"
              class="mt-chip"
              :class="hiddenSeries.has(s.key) ? 'off' : ''"
              :title="hiddenSeries.has(s.key) ? `显示「${s.name}」` : `隐藏「${s.name}」`"
              @click="toggleSeries(s.key)"
            >
              <i :style="{ background: hiddenSeries.has(s.key) ? '#d5d9e0' : s.color }" />
              <span class="mt-chip-name">{{ s.name }}</span>
              <b>{{ fmtWan(seriesWindowSum(s.key)) }}</b>
            </button>
          </div>
          <MetricTrendChart :labels="trendLabels" :series="trendSeries" :hidden="hiddenSeries" />
        </div>
      </div>

      <!-- 失败店铺一览：今日有同步失败的店铺（店铺×数据类型），点击店铺看该平台该类型全部失败店铺 -->
      <div class="qc-ov-panel">
        <div class="qc-sec-head">
          <div class="qc-sec-title">失败店铺一览</div>
          <a class="kb-link" @click.prevent="openFailShops()">查看全部 {{ failShops.length }} 条</a>
        </div>
        <table class="qc-sync-table failshops">
          <thead>
            <tr>
              <th>店铺</th>
              <th>平台</th>
              <th>数据类型</th>
              <th>今日失败</th>
              <th>最后同步</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in failShops.slice(0, 8)" :key="i">
              <td><b class="qc-sync-shopname">{{ r.name }}</b></td>
              <td><span class="qc-sync-plat"><img :src="syncPlatOf(r.plat).logo" alt="">{{ syncPlatOf(r.plat).name }}</span></td>
              <td>{{ r.typeName }}</td>
              <td class="num down">{{ fmtNum(r.fail) }}</td>
              <td class="num">{{ r.lastSync }}</td>
              <td><span class="qc-sync-st" :class="r.today === 0 ? 'bad' : 'warn'">{{ shopFailStatus(r.today) }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="qc-ov-panel">
        <div class="qc-sec-head">
          <div class="qc-sec-title">告警</div>
        </div>
        <div class="qc-sync-alerts">
          <div v-for="(a, i) in alerts" :key="i" class="qc-sync-alert" :class="a.tone">
            <span class="ic" />
            <div class="bd">
              <div class="hd"><span class="tp">{{ a.tp }}</span><b>{{ a.title }}</b></div>
              <div class="ds">{{ a.ds }}</div>
              <div class="sg">{{ a.sg }}</div>
            </div>
          </div>
          <div v-if="!alerts.length" class="qc-sync-empty">当前基准日无待处理告警</div>
        </div>
      </div>

      <!-- 数据源到达明细：默认收起，展开为原 16 列到达表（含同步店铺下钻） -->
      <div class="qc-ov-panel">
        <button type="button" class="qc-sync-fold" @click="arriveOpen = !arriveOpen">
          <svg class="arw" :class="{ open: arriveOpen }" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 6 6 6-6 6" /></svg>
          <span class="qc-sec-title" :title="ARRIVE_CRITERIA">数据源到达明细</span>
          <span class="cnt">{{ SYNC_SOURCES.length }} 个数据源 · 异常 {{ abnormal }} · 预警 {{ warning }}</span>
        </button>
        <div v-if="arriveOpen" class="qc-sync-twrap qc-sync-foldbd">
          <table class="qc-sync-table arrival">
            <thead>
              <tr>
                <th class="c-src">数据源</th>
                <th>通道</th>
                <th>今日</th>
                <th>昨日</th>
                <th>7 日均</th>
                <th>昨日环比</th>
                <th>最新数据日</th>
                <th>滞后</th>
                <th>近 7 天</th>
                <th>店铺数</th>
                <th>子账号</th>
                <th>开启同步</th>
                <th>同步店铺</th>
                <th>成功</th>
                <th>失败</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in SYNC_SOURCES" :key="s.key">
                <td class="c-src">
                  <div class="qc-sync-src">
                    <b>{{ s.name }}</b>
                    <span class="t">{{ s.table }}</span>
                    <span v-if="s.sub" class="t">{{ s.sub }}</span>
                  </div>
                </td>
                <td><span class="qc-sync-ch">{{ s.channel }}</span></td>
                <td class="num">{{ fmtNum(s.today) }}</td>
                <td class="num">{{ fmtNum(s.yesterday) }}</td>
                <td class="num">{{ fmtNum(s.avg7) }}</td>
                <td class="num" :class="{ down: (dodOf(s) ?? 0) < 0 }">{{ dodOf(s) === null ? '—' : `${dodOf(s)! > 0 ? '+' : ''}${Math.round(dodOf(s)! * 10) / 10}%` }}</td>
                <td class="num" :title="`按 ${s.timeField} 判定`">{{ s.latest }}</td>
                <td class="num" :class="{ down: s.lag >= 1 }">{{ s.lag }} 天</td>
                <td>
                  <svg width="88" height="22" viewBox="0 0 88 22" aria-hidden="true">
                    <polyline :points="sparkPoints(s.spark)" fill="none" stroke="#7ea6f8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </td>
                <td class="num">{{ s.shops === null ? '—' : fmtNum(s.shops) }}</td>
                <td class="num">{{ s.subs === null ? '—' : fmtNum(s.subs) }}</td>
                <td class="num">{{ s.onSync === null ? '—' : fmtNum(s.onSync) }}</td>
                <td class="num">
                  <a v-if="s.syncShops !== null" class="kb-link" @click.prevent="shopSrc = s">{{ fmtNum(s.syncShops) }}</a>
                  <template v-else>—</template>
                </td>
                <td class="num">{{ s.ok === null ? '—' : fmtNum(s.ok) }}</td>
                <td class="num" :class="{ down: (s.fail ?? 0) > 0 }">{{ s.fail === null ? '—' : fmtNum(s.fail) }}</td>
                <td><span class="qc-sync-st" :class="sourceStatus(s).tone">{{ sourceStatus(s).label }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- 二级②：同步任务（按日期） -->
    <div v-else-if="props.sub === 'tasks'" class="qc-ov-panel">
      <div class="qc-sec-head">
        <div class="qc-sec-title" title="单元格为该场景当日执行轮次；颜色按失败率判定，悬浮查看成功/失败与最后执行时间；点击单元格钻取失败明细">同步任务（按日期）</div>
        <div class="qc-sync-leg">
          <span v-for="l in LEGEND" :key="l.tone" class="qc-sync-cell" :class="l.tone">{{ l.label }}</span>
        </div>
      </div>
      <div class="qc-sync-mwrap">
        <table class="qc-sync-matrix">
          <thead>
            <tr>
              <th class="c-sc">任务场景</th>
              <th v-for="d in matrixDays" :key="d">{{ d.slice(5) }}</th>
              <th class="c-rate">窗口失败率</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sc in SYNC_SCENARIOS" :key="sc.key">
              <td class="c-sc">
                <div class="qc-sync-sc">
                  <b>{{ sc.name }}</b>
                  <span class="t">{{ sc.recent === '7d' ? '近 7 天有执行' : '近 1 天有执行' }}</span>
                </div>
              </td>
              <td v-for="(d, i) in matrixDays" :key="d">
                <button
                  type="button"
                  class="qc-sync-cell"
                  :class="cellTone(sc, i)"
                  :title="cellTitle(sc, i)"
                  @click="drillFail(sc, i)"
                >{{ sc.days[win[0] + i] ? sc.days[win[0] + i]!.rounds : '—' }}</button>
              </td>
              <td class="c-rate">
                <span v-if="sc.noOk" class="qc-sync-cell nook">无成功数</span>
                <span v-else class="qc-sync-cell" :class="rateTone(windowRate(sc))">{{ windowRate(sc) === null ? '—' : pct(windowRate(sc)!) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 二级③：失败明细 -->
    <div v-else class="qc-ov-panel">
      <div class="qc-sec-head">
        <div class="qc-sec-title" title="采集失败按平台/场景/子类型/错误码聚合，窗口内按失败条数降序">失败明细</div>
      </div>
      <div class="qc-sync-filters">
        <BubbleSelect class-name="sg-select" :value="failPlat" :options="platOptions" @change="(v: string) => (failPlat = v)" />
        <BubbleSelect class-name="sg-select qc-sync-scene-sel" :value="failScene" :options="sceneOptions" @change="(v: string) => (failScene = v)" />
        <span class="kb-kwwrap qc-sync-search">
          <input v-model="failQ" class="kb-input" placeholder="搜索错误码 / 原因 / 子类型">
          <button v-if="failQ" type="button" class="kb-clear" title="清除" @click="failQ = ''">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <table class="qc-sync-table fail">
        <thead>
          <tr>
            <th class="c-date">日期</th>
            <th class="c-plat">平台</th>
            <th class="c-scene">场景</th>
            <th class="c-sub">子类型</th>
            <th class="c-code">错误码</th>
            <th class="c-count">失败条数</th>
            <th>原因样例</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in pageRows" :key="i">
            <td class="num">{{ r.date }}</td>
            <td>
              <span class="qc-sync-plat"><img :src="syncPlatOf(r.plat).logo" alt="">{{ syncPlatOf(r.plat).name }}</span>
            </td>
            <td>{{ syncSceneOf(r.scene)?.label ?? r.scene }}</td>
            <td>{{ r.sub || '—' }}</td>
            <td>{{ r.code || '—' }}</td>
            <td class="num">{{ fmtNum(r.count) }}</td>
            <td><span class="qc-sync-reason" :title="r.reason">{{ r.reason }}</span></td>
          </tr>
          <tr v-if="!pageRows.length">
            <td colspan="7" class="qc-sync-empty">无匹配失败记录</td>
          </tr>
        </tbody>
      </table>
      <div v-if="pageCount > 1" class="ib-pagination">
        <div class="ib-pageinfo">共 {{ failRows.length }} 条</div>
        <BubbleSelect class-name="ib-page-size" :value="`${pageSize}条/页`" :options="['20条/页', '50条/页', '100条/页']" @change="onPageSize" />
        <div class="ib-pages">
          <button class="ib-pagebtn nav" :disabled="page <= 1" @click="page--">‹</button>
          <template v-for="(p, i) in pageList" :key="i">
            <span v-if="p === 'gap'" class="ib-pagedots">…</span>
            <button v-else class="ib-pagebtn" :class="p === page ? 'active' : ''" @click="page = p">{{ p }}</button>
          </template>
          <button class="ib-pagebtn nav" :disabled="page >= pageCount" @click="page++">›</button>
        </div>
        <div class="ib-jump">
          <span>前往</span>
          <input v-model="jumpVal" class="ib-jump-input" @keyup.enter="onJump">
          <span>页</span>
        </div>
      </div>
    </div>

    <!-- 店铺同步明细：到达表「同步店铺」下钻 -->
    <Modal
      v-if="shopSrc"
      :title="`${shopSrc.name} · 同步店铺明细`"
      :sub="`共 ${fmtNum(shopSrc.syncShops ?? 0)} 店 · 抽样 ${shopRows.length} 店（异常优先）`"
      size="xl"
      @close="shopSrc = null"
    >
      <table class="qc-sync-table shops">
        <thead>
          <tr>
            <th>店铺</th>
            <th>平台</th>
            <th>开启同步</th>
            <th>今日入库</th>
            <th>今日失败</th>
            <th>最后同步</th>
            <th>状态</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in shopRows" :key="i">
            <td><b class="qc-sync-shopname">{{ r.name }}</b></td>
            <td><span class="qc-sync-plat"><img :src="syncPlatOf(r.plat).logo" alt="">{{ syncPlatOf(r.plat).name }}</span></td>
            <td>{{ r.on ? '是' : '否' }}</td>
            <td class="num">{{ fmtNum(r.ok) }}</td>
            <td class="num" :class="{ down: r.fail > 0 }">{{ fmtNum(r.fail) }}</td>
            <td class="num">{{ r.last }}</td>
            <td><span class="qc-sync-st" :class="r.status === '正常' ? 'ok' : r.status === '离线' ? 'bad' : 'off'">{{ r.status }}</span></td>
          </tr>
        </tbody>
      </table>
      <template #foot>
        <button class="btn" @click="shopSrc = null">关闭</button>
      </template>
    </Modal>

    <!-- 失败店铺：矩阵失败格/KPI 卡下钻，店铺×数据类型一行 -->
    <Modal
      v-if="failShopModal"
      :title="`失败店铺 · ${failShopModal.platName} · ${failShopModal.typeName}`"
      :sub="`${SYNC_BASE_DATE} · 共 ${failShopModal.rows.length} 条`"
      size="lg"
      @close="failShopModal = null"
    >
      <table class="qc-sync-table shops">
        <thead>
          <tr>
            <th>店铺</th>
            <th>平台</th>
            <th>数据类型</th>
            <th>今日同步</th>
            <th>今日失败</th>
            <th>最后同步</th>
            <th>状态</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in failShopModal.rows" :key="i">
            <td><b class="qc-sync-shopname">{{ r.name }}</b></td>
            <td><span class="qc-sync-plat"><img :src="syncPlatOf(r.plat).logo" alt="">{{ syncPlatOf(r.plat).name }}</span></td>
            <td>{{ r.typeName }}</td>
            <td class="num">{{ fmtNum(r.today) }}</td>
            <td class="num down">{{ fmtNum(r.fail) }}</td>
            <td class="num">{{ r.lastSync }}</td>
            <td><span class="qc-sync-st" :class="r.today === 0 ? 'bad' : 'warn'">{{ shopFailStatus(r.today) }}</span></td>
          </tr>
          <tr v-if="!failShopModal.rows.length">
            <td colspan="7" class="qc-sync-empty">该范围内无失败店铺</td>
          </tr>
        </tbody>
      </table>
      <template #foot>
        <button class="btn" @click="failShopModal = null">关闭</button>
      </template>
    </Modal>
  </div>
</template>