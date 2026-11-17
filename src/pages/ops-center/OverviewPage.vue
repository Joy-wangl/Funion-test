<script setup lang="ts">
/* =========================================================
   概览页（运营驾驶舱之上）：页首全局查询条件条（时间窗口 + 平台口径，单一来源）驱动下方全部模块数值联动 /
   商品概览（右列挂店铺预警）／任务概览（左指标两排 + 右发布与下架双趋势）两张卡 / 趋势与榜单 / 店铺发布概览＋个人贡献同排双列白卡大模块（预警仅展示，类目受限行可查看明细弹窗；概览行进度条按成功/失败/执行中/队列中四态堆叠着色，悬浮气泡列出各态件数与占比）
   任务四态计数与任务中心子任务实时同源聚合；受限店铺与发布任务店铺池同源
   ========================================================= */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { OV_LIMIT_META, ovLimits, ovShops, parentTasks, OV_TODAY, OV_GOODS, OV_TREND, OV_TREND_BY_PLAT, OV_OFFSHELF, OV_OFFSHELF_BY_PLAT, OV_MEMBER_RANK, type OvLimitKind, type OvLimitRow, type OvLimitCat, type OvMemberRow } from './data';
import BubbleSelect from '../../components/BubbleSelect.vue';
import SortTh from '../../components/SortTh.vue';
import Modal from '../../components/Modal.vue';
import { useAnchorPop } from '../../hooks/useAnchorPop';
import { pushToast } from '../../components/toast';

/** 全局查询条件（页首筛选条，单一来源）：时间窗口 + 平台口径；页内所有模块（商品/任务/趋势/概览/贡献预警）数值一律随之联动 */
const OV_PLATS = ['全部', '视频号', '淘宝'] as const;
type OvPlat = (typeof OV_PLATS)[number];
const plat = ref<OvPlat>('全部');
const OV_PLAT_OPTS: string[] = [...OV_PLATS];
const setPlat = (v: string) => { plat.value = v as OvPlat; };

/* 全局时间查询：今日/昨日/近3天/近7天/近30天/自定义 */
type OvRangeKey = '0' | '1' | '3' | '7' | '30' | 'custom';
const OV_RANGES: { key: OvRangeKey; label: string }[] = [
  { key: '0', label: '今日' },
  { key: '1', label: '昨日' },
  { key: '3', label: '近3天' },
  { key: '7', label: '近7天' },
  { key: '30', label: '近30天' },
  { key: 'custom', label: '自定义时间' },
];
const ovRange = ref<OvRangeKey>('7');
const customOpen = ref(false);
const customDraft = ref({ s: '', e: '' });
const customRange = ref<{ s: string; e: string } | null>(null);
/** n 天前日期串（YYYY-MM-DD）：时间窗口边界与任务批次日期同源比较 */
const ymd = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** 时间窗口起止：今日/昨日为单日，近 N 天含今日回溯，自定义取选定区间 */
const winBounds = computed<{ s: string; e: string }>(() => {
  if (ovRange.value === 'custom') return customRange.value ?? { s: '', e: '' };
  if (ovRange.value === '0') return { s: ymd(0), e: ymd(0) };
  if (ovRange.value === '1') return { s: ymd(1), e: ymd(1) };
  return { s: ymd(Number(ovRange.value) - 1), e: ymd(0) };
});

/** 发布任务四态计数：聚合任务中心子任务（与任务列表口径一致）并按时间窗口切片；单任务不跨平台，平台口径归 shops[0]；风控态（待确认）不计入四态 */
const taskCounts = computed(() => {
  const c = { success: 0, failed: 0, running: 0, queued: 0 };
  const { s: from, e: to } = winBounds.value;
  for (const p of parentTasks) for (const s of p.subs) {
    if (s.status === 'confirm') continue;
    if (plat.value !== '全部' && s.shops[0]?.platform !== plat.value) continue;
    const day = (s.startTime || p.createTime).slice(0, 10);
    if (day < from || day > to) continue;
    c[s.status] += 1;
  }
  return c;
});
const taskTotal = computed(() => taskCounts.value.success + taskCounts.value.failed + taskCounts.value.running + taskCounts.value.queued);
const TASK_CARDS = computed(() => [
  { key: 'success', label: '成功', cls: 'ok', n: taskCounts.value.success },
  { key: 'failed', label: '失败', cls: 'bad', n: taskCounts.value.failed },
  { key: 'running', label: '执行中', cls: 'run', n: taskCounts.value.running },
  { key: 'queued', label: '队列中', cls: 'wait', n: taskCounts.value.queued },
]);
const pctOf = (n: number) => (taskTotal.value ? `${Math.round((n / taskTotal.value) * 100)}%` : '0%');

/** 个人贡献榜：成功率为成功 ID / 发布 ID */
const memberRate = (m: { ok: number; ids: number }) => ((m.ok / m.ids) * 100).toFixed(1);
/** 发布任务表排序：列头点击切换字段（再点同列换向），默认发布总数降序；成功率按 ok/ids 数值比较 */
type TaskSortKey = 'ids' | 'ok' | 'bad' | 'rate';
const taskSort = ref<{ key: TaskSortKey; dir: 'desc' | 'asc' }>({ key: 'ids', dir: 'desc' });
const taskSortVal = (m: { ids: number; ok: number; bad: number }) => (taskSort.value.key === 'rate' ? m.ok / m.ids : m[taskSort.value.key]);
const toggleTaskSort = (k: TaskSortKey) => {
  taskSort.value = taskSort.value.key === k
    ? { key: k, dir: taskSort.value.dir === 'desc' ? 'asc' : 'desc' }
    : { key: k, dir: 'desc' };
};
/** 个人贡献榜行：随全局平台口径取 split 拆分（零件成员隐藏），按当前排序字段与方向重排 */
const memberRows = computed(() => OV_MEMBER_RANK.map((m) => {
  if (plat.value === '全部') return m;
  const s = m.split[plat.value as '视频号' | '淘宝'];
  return { ...m, ids: s.ids, ok: s.ok, bad: s.bad };
}).filter((m) => m.ids > 0).sort((a, b) => (taskSort.value.dir === 'desc' ? taskSortVal(b) - taskSortVal(a) : taskSortVal(a) - taskSortVal(b))));
/** 个人贡献榜双 tab：发布任务（默认）/ 母链接维护数；两表均随全局平台口径联动 */
const memberTab = ref<'task' | 'master'>('task');
/** 母链接维护行：随全局平台口径取 mPlat 来源平台子集（零维护成员隐藏），按维护数与排序方向重排 */
const masterSort = ref<'desc' | 'asc'>('desc');
const masterRows = computed(() => OV_MEMBER_RANK.map((m) => ({
  name: m.name, group: m.group, n: plat.value === '全部' ? m.master : m.mPlat[plat.value as '视频号' | '淘宝'], src: m,
})).filter((m) => m.n > 0).sort((a, b) => (masterSort.value === 'desc' ? b.n - a.n : a.n - b.n)));
const masterTotal = computed(() => masterRows.value.reduce((s, m) => s + m.n, 0));
const masterPct = (n: number) => (masterTotal.value ? Math.round((n / masterTotal.value) * 100) : 0);
/* 母链接维护明细弹窗：按数据来源拆分（渠道三档 + 平台名三档，合计等于维护总数） */
const MASTER_SRCS: ('竞品导入' | '上品推荐' | '市场商机')[] = ['竞品导入', '上品推荐', '市场商机'];
const MASTER_PLATS: ('淘宝' | '视频号' | '京麦')[] = ['淘宝', '视频号', '京麦'];
const masterDetail = ref<OvMemberRow | null>(null);
const masterPartPct = (m: OvMemberRow, n: number) => (m.master ? Math.round((n / m.master) * 100) : 0);
/* 个人贡献榜导出：按当前 tab 的表与排序导出 CSV（带 BOM，Excel 直接打开中文不乱码） */
const exportMemberCsv = () => {
  const rows = memberTab.value === 'task'
    ? [['成员', '组别', '发布总数', '成功', '失败', '成功率(%)'], ...memberRows.value.map((m) => [m.name, m.group, String(m.ids), String(m.ok), String(m.bad), memberRate(m)])]
    : [['成员', '组别', '母链接维护数', '占比(%)'], ...masterRows.value.map((m) => [m.name, m.group, String(m.n), String(masterPct(m.n))])];
  if (rows.length < 2) { pushToast('暂无数据可导出', 'error'); return; }
  const blob = new Blob([`\ufeff${rows.map((r) => r.join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `个人贡献榜-${memberTab.value === 'task' ? '发布任务' : '母链接维护数'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  pushToast(`已导出 ${rows.length - 1} 条数据`, 'success');
};
/* 类目受限明细弹窗：仅类目受限行提供查看入口，展示检测时间 + 逐类目原因 */
const catDetail = ref<OvLimitRow | null>(null);
/** 预警行行2：类目受限展示“N 个类目受限”（多类目明细见查看弹窗），其它类型展示场景描述 */
const limitNote = (r: { kind: OvLimitKind; cats?: OvLimitCat[]; note: string }) => (r.kind === 'category' ? `${r.cats?.length ?? 0} 个类目受限` : r.note);
/** 覆盖平台数（店铺池去重）；店铺数 tile 随全局平台口径过滤 */
const platformCount = computed(() => new Set(ovShops.map((s) => s.platform)).size);
const kpiShops = computed(() => (plat.value === '全部' ? ovShops : ovShops.filter((s) => s.platform === plat.value)));
const kpiShopSub = computed(() => (plat.value === '全部' ? `覆盖 ${platformCount.value} 个平台` : `占全部店铺 ${ovShops.length ? Math.round((kpiShops.value.length / ovShops.length) * 100) : 0}%`));

/** 商品维度口径：库存与动销快照随全局平台下拉切换（存量口径，不随时间窗口变化） */
const goodsKpi = computed(() => (plat.value === '全部' ? OV_GOODS : { ...OV_GOODS.split[plat.value as '视频号' | '淘宝'] }));
/** 商品总数 = 出售中 + 下架（动销为出售中子集，不计入分母） */
const goodsTotal = computed(() => goodsKpi.value.onSale + goodsKpi.value.offShelf);
const goodsPct = (n: number) => (goodsTotal.value ? `${Math.round((n / goodsTotal.value) * 100)}%` : '0%');
/** 动销率 = 动销商品数 / 出售中商品数 */
const activeRate = computed(() => (goodsKpi.value.onSale ? Math.round((goodsKpi.value.active / goodsKpi.value.onSale) * 100) : 0));

const LIMIT_ORDER: OvLimitKind[] = ['quota', 'category', 'deposit', 'abnormal'];
/* 解除预警：二次确认后移除该行（演示态仅本地记录，不回写种子） */
const limitKey = (k: OvLimitKind, r: OvLimitRow) => `${k}|${r.platform}|${r.shop}`;
const removedLimits = ref<string[]>([]);
const releaseTarget = ref<{ kind: OvLimitKind; row: OvLimitRow } | null>(null);
const confirmRelease = () => {
  if (releaseTarget.value) removedLimits.value.push(limitKey(releaseTarget.value.kind, releaseTarget.value.row));
  releaseTarget.value = null;
};
/** 全局平台口径下的四类受限行（已解除的行不再展示） */
const limitsByKind = computed(() => {
  const out = {} as Record<OvLimitKind, OvLimitRow[]>;
  for (const k of LIMIT_ORDER) {
    const base = plat.value === '全部' ? ovLimits[k] : ovLimits[k].filter((r) => r.platform === plat.value);
    out[k] = base.filter((r) => !removedLimits.value.includes(limitKey(k, r)));
  }
  return out;
});
const limitedTotal = computed(() => LIMIT_ORDER.reduce((n, k) => n + limitsByKind.value[k].length, 0));
/** 店铺发布情况：全部 + 四类受限单模块内 tab 切换（带计数，同任务中心 tab 语言） */
type OvLimitTab = 'all' | OvLimitKind;
const limitTab = ref<OvLimitTab>('all');
const LIMIT_TABS = computed<{ key: OvLimitTab; label: string; n: number }[]>(() => [
  { key: 'all', label: '全部', n: limitedTotal.value },
  ...LIMIT_ORDER.map((k) => ({ key: k as OvLimitTab, label: OV_LIMIT_META[k].label, n: limitsByKind.value[k].length })),
]);
/** 当前 tab 行：全部=四类按严重度拍平并带分类标签；分类 tab=该类行 */
const limitRows = computed(() => {
  if (limitTab.value !== 'all') return limitsByKind.value[limitTab.value].map((r) => ({ ...r, kind: limitTab.value as OvLimitKind }));
  return LIMIT_ORDER.flatMap((k) => limitsByKind.value[k].map((r) => ({ ...r, kind: k })));
});
/* 预警类型 tab 单行收纳：超出容器宽时行尾露展开入口，点开以下拉面板列出被裁掉的类型（不换行） */
const limitTabsRef = ref<HTMLElement | null>(null);
const limitTabsOpen = ref(false);
const limitTabsOverflow = ref(false);
const hiddenLimitKeys = ref<OvLimitTab[]>([]);
const hiddenLimitTabs = computed(() => LIMIT_TABS.value.filter((t) => hiddenLimitKeys.value.includes(t.key)));
let limitTabsRo: ResizeObserver | null = null;
const syncLimitTabsOverflow = () => {
  const el = limitTabsRef.value;
  if (!el) return;
  limitTabsOverflow.value = el.scrollWidth > el.clientWidth + 1;
  const cr = el.getBoundingClientRect();
  const keys: OvLimitTab[] = [];
  Array.from(el.children).forEach((c, i) => {
    const k = LIMIT_TABS.value[i]?.key;
    const r = (c as HTMLElement).getBoundingClientRect();
    if (k && (r.right > cr.right + 1 || r.left < cr.left - 1)) keys.push(k);
  });
  hiddenLimitKeys.value = keys;
};
/* 下拉选中被收纳类型：关面板并把行滚到该 tab 可见（避开右缘渐隐带） */
const pickLimitTab = (k: OvLimitTab) => {
  limitTab.value = k;
  limitTabsOpen.value = false;
  nextTick(() => {
    const el = limitTabsRef.value;
    const btn = el?.children[LIMIT_TABS.value.findIndex((t) => t.key === k)] as HTMLElement | undefined;
    if (!el || !btn) return;
    const cr = el.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    if (br.right > cr.right - 24) el.scrollLeft += br.right - cr.right + 28;
    else if (br.left < cr.left) el.scrollLeft -= cr.left - br.left + 4;
    syncLimitTabsOverflow();
  });
};
/* 面板外点击关闭下拉 */
const limitMoreWrapRef = ref<HTMLElement | null>(null);
const onDocLimitDown = (e: MouseEvent) => {
  if (limitTabsOpen.value && limitMoreWrapRef.value && !limitMoreWrapRef.value.contains(e.target as Node)) limitTabsOpen.value = false;
};
onMounted(() => {
  syncLimitTabsOverflow();
  if (limitTabsRef.value && typeof ResizeObserver !== 'undefined') {
    limitTabsRo = new ResizeObserver(syncLimitTabsOverflow);
    limitTabsRo.observe(limitTabsRef.value);
  }
  document.addEventListener('mousedown', onDocLimitDown);
});
onBeforeUnmount(() => {
  limitTabsRo?.disconnect();
  document.removeEventListener('mousedown', onDocLimitDown);
});
watch(LIMIT_TABS, () => nextTick(syncLimitTabsOverflow));

/** 店铺级发布明细：按店铺聚合任务中心店铺结果集（成功/失败/执行中/队列中），随全局时间窗口与平台口径切片，并挂受限分类标签（类目受限带具体类目） */
interface OvShopWarn { kind: OvLimitKind; cats?: OvLimitCat[] }
interface OvShopRow { platform: string; shop: string; total: number; success: number; failed: number; running: number; queued: number; limits: OvShopWarn[] }
const shopRows = computed<OvShopRow[]>(() => {
  const map = new Map<string, OvShopRow>();
  const { s: from, e: to } = winBounds.value;
  for (const s of ovShops) {
    if (plat.value !== '全部' && s.platform !== plat.value) continue;
    map.set(`${s.platform}::${s.shop}`, { platform: s.platform, shop: s.shop, total: 0, success: 0, failed: 0, running: 0, queued: 0, limits: [] });
  }
  for (const p of parentTasks) {
    for (const sub of p.subs) {
      const day = (sub.startTime || p.createTime).slice(0, 10);
      if (day < from || day > to) continue;
      for (const sh of sub.shops) {
        const row = map.get(`${sh.platform}::${sh.shop}`);
        if (!row) continue;
        /* 风控态店铺行不会出现（未派发），防御性跳过保四态口径 */
        if (sh.status === 'confirm') continue;
        row.total += 1;
        row[sh.status] += 1;
      }
    }
  }
  for (const r of map.values()) {
    r.limits = LIMIT_ORDER
      .filter((k) => ovLimits[k].some((x) => x.platform === r.platform && x.shop === r.shop))
      .map((k) => ({ kind: k, cats: ovLimits[k].find((x) => x.platform === r.platform && x.shop === r.shop)?.cats }));
  }
  /* 受限/异常店置顶（按分类严重度），其次失败数降序、任务量降序 */
  const sev = (r: OvShopRow) => (r.limits.length ? LIMIT_ORDER.indexOf(r.limits[0].kind) + 1 : 99);
  return [...map.values()].sort((a, b) => sev(a) - sev(b) || b.failed - a.failed || b.total - a.total);
});
/* 全局时间查询交互：chips 点选 + 自定义日期区间浮层 */
const timeWrapRef = ref<HTMLElement | null>(null);
const pickRange = (k: OvRangeKey) => {
  if (k === 'custom') {
    customOpen.value = !customOpen.value;
    if (customOpen.value && customRange.value) customDraft.value = { ...customRange.value };
    return;
  }
  ovRange.value = k;
  customOpen.value = false;
};
const applyCustom = () => {
  let { s, e } = customDraft.value;
  if (!s || !e) { pushToast('请先选择开始与结束日期', 'warning'); return; }
  if (s > e) [s, e] = [e, s];
  customRange.value = { s, e };
  ovRange.value = 'custom';
  customOpen.value = false;
  pushToast(`已应用自定义时间 ${s.slice(5)} ~ ${e.slice(5)}`);
};
/* 清除：清空草稿；已有生效区间时一并解除回落到近 7 天，保证每次点击都有可见结果 */
const clearCustom = () => {
  customDraft.value = { s: '', e: '' };
  if (customRange.value) {
    customRange.value = null;
    ovRange.value = '7';
    pushToast('已清除自定义时间');
  }
};
/* 无草稿且无生效区间时清除置灰，避免「点了没反应」 */
const clearDisabled = computed(() => !customDraft.value.s && !customDraft.value.e && !customRange.value);
/* 点击日期框任意位置即拉起原生日期选择器（不限日历小图标） */
const openPicker = (e: Event) => {
  const el = e.target as HTMLInputElement;
  try { el.showPicker?.(); } catch { /* 无用户手势等场景降级为手动输入 */ }
};
const onTimeDocDown = (e: MouseEvent) => {
  const t = e.target as Node;
  if (timeWrapRef.value && !timeWrapRef.value.contains(t)) customOpen.value = false;
};
const onTimeKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { customOpen.value = false; } };
onMounted(() => {
  document.addEventListener('click', onTimeDocDown);
  window.addEventListener('keydown', onTimeKey);
});
onBeforeUnmount(() => {
  document.removeEventListener('click', onTimeDocDown);
  window.removeEventListener('keydown', onTimeKey);
});
/* 趋势图窗口：随全局时间 chips 切换；种子日期固定（末日=OV_TODAY），预设窗口按种子末日倒切，自定义按月日比较；平台口径随全局下拉切换 */
const trendSeries = computed(() => {
  const mapped = OV_TREND.map((t, i) => (plat.value === '全部' ? t : { d: t.d, ...OV_TREND_BY_PLAT[plat.value as '视频号' | '淘宝'][i] }));
  if (ovRange.value === 'custom') {
    const { s, e } = customRange.value ?? { s: '', e: '' };
    if (!s || !e) return [] as typeof mapped;
    return mapped.filter((t) => t.d >= s.slice(5) && t.d <= e.slice(5));
  }
  if (ovRange.value === '0') return mapped.slice(-1);
  if (ovRange.value === '1') return mapped.slice(-2, -1);
  return mapped.slice(-Number(ovRange.value));
});
/* 店铺发布概览：shopRows 已随全局口径切片，按发布任务数降序（条宽按 TOP1 归一，成功率=成功/任务） */
const shopDist = computed(() => [...shopRows.value].sort((a, b) => b.total - a.total));
const distMax = computed(() => Math.max(...shopDist.value.map((s) => s.total), 1));
const distPct = (n: number) => `${Math.round((n / distMax.value) * 100)}%`;
const distRate = (r: { total: number; success: number }) => (r.total ? Math.round((r.success / r.total) * 100) : 0);
/* 概览行内堆叠条四态分段（成功/失败/执行中/队列中，分色）＋悬浮气泡看逐态件数与占比（明细表下线后数据并入此处） */
const RANK_SEGS: { key: 'success' | 'failed' | 'running' | 'queued'; label: string }[] = [
  { key: 'success', label: '成功' },
  { key: 'failed', label: '失败' },
  { key: 'running', label: '执行中' },
  { key: 'queued', label: '队列中' },
];
const segPct = (s: OvShopRow, n: number) => (s.total ? ((n / s.total) * 100).toFixed(1) : '0.0');
const rankPopRow = ref<OvShopRow | null>(null);
const { pos: rankPopPos, open: openRankPopAt, close: closeRankPop } = useAnchorPop();
const openRankPop = (e: MouseEvent, s: OvShopRow) => {
  if (!s.total) return;
  rankPopRow.value = s;
  openRankPopAt(e.currentTarget as HTMLElement, 176);
};
const leaveRankPop = () => {
  rankPopRow.value = null;
  closeRankPop();
};

/* ===== 任务概览右列合并趋势：发品总数 / 实际成功数 / 下架商品数 共用一套坐标轴 =====
   像素级 SVG（宽高按实测容器绘制），避免 viewBox 拉伸导致坐标文字变形 */
const ttChartRef = ref<HTMLElement | null>(null);
const ttW = ref(560);
const ttH = ref(150);
const TT_PAD = { l: 26, r: 26, t: 10, b: 18 };
const ttBaseY = computed(() => ttH.value - TT_PAD.b);
let ttRo: ResizeObserver | null = null;
const syncTtSize = () => {
  const r = ttChartRef.value?.getBoundingClientRect();
  if (r?.width) ttW.value = Math.max(240, Math.round(r.width));
  if (r?.height) ttH.value = Math.max(80, Math.round(r.height));
};
onMounted(() => {
  syncTtSize();
  if (ttChartRef.value && typeof ResizeObserver !== 'undefined') {
    ttRo = new ResizeObserver(syncTtSize);
    ttRo.observe(ttChartRef.value);
  }
});
onBeforeUnmount(() => { ttRo?.disconnect(); });
/** 下架趋势序列：与发布趋势共用时间窗口切片与平台口径，按日期对齐 */
const offSeries = computed(() => {
  const src = plat.value === '全部' ? OV_OFFSHELF : OV_OFFSHELF_BY_PLAT[plat.value as '视频号' | '淘宝'];
  const days = new Set(trendSeries.value.map((t) => t.d));
  return src.filter((x) => days.has(x.d));
});
/* 单日窗口（今日/昨日/自定义同一天）按小时粒度拆分：固定权重曲线摊到 24 小时，累计取整收尾闭合，各小时相加=当日值 */
const HOUR_W = [1, 1, 1, 1, 1, 2, 3, 5, 7, 9, 10, 10, 9, 8, 8, 9, 10, 9, 7, 5, 4, 3, 2, 1];
const splitHourly = (total: number) => {
  const sum = HOUR_W.reduce((a, b) => a + b, 0);
  let cum = 0;
  let prev = 0;
  return HOUR_W.map((w) => {
    cum += w;
    const cur = Math.round((total * cum) / sum);
    const v = cur - prev;
    prev = cur;
    return v;
  });
};
/** 趋势统一序列：多天窗口按日、单日窗口按小时（24 点，标签 HH:00） */
const ttPoints = computed<{ label: string; pub: number; ok: number; off: number }[]>(() => {
  const day = trendSeries.value.length === 1 ? trendSeries.value[0] : null;
  if (!day) return trendSeries.value.map((t, i) => ({ label: t.d, pub: t.pub, ok: t.success, off: offSeries.value[i]?.n ?? 0 }));
  const pubH = splitHourly(day.pub);
  const okH = splitHourly(day.success);
  const offH = splitHourly(offSeries.value[0]?.n ?? 0);
  return pubH.map((v, h) => ({ label: `${String(h).padStart(2, '0')}:00`, pub: v, ok: okH[h], off: offH[h] }));
});
const ttLen = computed(() => Math.max(1, ttPoints.value.length));
const ttPlotW = computed(() => Math.max(1, ttW.value - TT_PAD.l - TT_PAD.r));
const ttX = (i: number) => TT_PAD.l + (ttLen.value <= 1 ? ttPlotW.value / 2 : (ttPlotW.value * i) / (ttLen.value - 1));
/* 图例点击隐藏/显示对应折线：隐藏序列不参与绘图与峰值 */
type TtKey = 'pub' | 'ok' | 'off';
const ttHidden = ref<Record<TtKey, boolean>>({ pub: false, ok: false, off: false });
const TT_LINES: { key: TtKey; label: string; pick: (p: { pub: number; ok: number; off: number }) => number }[] = [
  { key: 'pub', label: '发品总数', pick: (p) => p.pub },
  { key: 'ok', label: '实际成功数', pick: (p) => p.ok },
  { key: 'off', label: '下架商品数', pick: (p) => p.off },
];
/** 共用峰值只统计当前显示序列，隐藏后坐标轴口径跟随图例 */
const ttMax = computed(() => {
  const vals = [1];
  for (const s of TT_LINES) if (!ttHidden.value[s.key]) vals.push(...ttPoints.value.map(s.pick));
  return Math.max(...vals);
});
/** 折线：按共用峰值归一到绘图区高；圆润曲线用 Catmull-Rom 转三次贝塞尔（控制点纵向夹在绘图区内防过冲） */
const ttLine = (vals: number[]) => {
  if (!vals.length) return null;
  const plotH = ttBaseY.value - TT_PAD.t;
  const dots = vals.map((v, i) => ({ x: ttX(i), y: TT_PAD.t + plotH - (plotH * v) / ttMax.value, v }));
  const cy = (y: number) => Math.max(TT_PAD.t, Math.min(ttBaseY.value, y));
  let d = dots.length ? `M${dots[0].x.toFixed(1)},${dots[0].y.toFixed(1)}` : '';
  for (let i = 0; i < dots.length - 1; i++) {
    const p0 = dots[i - 1] ?? dots[i];
    const p1 = dots[i];
    const p2 = dots[i + 1];
    const p3 = dots[i + 2] ?? p2;
    d += `C${(p1.x + (p2.x - p0.x) / 6).toFixed(1)},${cy(p1.y + (p2.y - p0.y) / 6).toFixed(1)} ${(p2.x - (p3.x - p1.x) / 6).toFixed(1)},${cy(p2.y - (p3.y - p1.y) / 6).toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return { dots, path: d };
};
const ttLines = computed(() => TT_LINES.map((s) => ({ ...s, line: ttLine(ttPoints.value.map(s.pick)) })));
/** 纵轴刻度：峰值按 1、2/3、1/3、0 四档取整去重，配淡虚线网格 */
const ttYTicks = computed(() => {
  const m = ttMax.value;
  const plotH = ttBaseY.value - TT_PAD.t;
  const seen = new Set<number>();
  const out: { v: number; y: number }[] = [];
  for (const f of [1, 2 / 3, 1 / 3, 0]) {
    const v = Math.round(m * f);
    if (seen.has(v)) continue;
    seen.add(v);
    out.push({ v, y: TT_PAD.t + plotH - (plotH * v) / m });
  }
  return out;
});
/** 日期/小时刻度：抽稀保最多 14 个，末点恒显示 */
const trendLabelStep = computed(() => Math.max(1, Math.ceil(ttPoints.value.length / 14)));
const ttAxLabels = computed(() => ttPoints.value
  .map((t, i) => ({ d: t.label, x: ttX(i), show: i % trendLabelStep.value === 0 || i === ttPoints.value.length - 1 }))
  .filter((a) => a.show));
/** 点数少时打点，点数多时只留折线，避免拥挤 */
const ttDots = computed(() => ttPoints.value.length <= 14);
/* 悬浮：按横坐标就近取点，竖向导引线 + 指标气泡（仅列当前显示序列） */
const ttHover = ref<number | null>(null);
const onTtMove = (e: MouseEvent) => {
  const r = ttChartRef.value?.getBoundingClientRect();
  if (!r || !ttPoints.value.length) return;
  const step = ttLen.value <= 1 ? ttPlotW.value : ttPlotW.value / (ttLen.value - 1);
  ttHover.value = Math.max(0, Math.min(ttPoints.value.length - 1, Math.round((e.clientX - r.left - TT_PAD.l) / step)));
};
</script>

<template>
  <div class="ov-page">
    <!-- 全局查询条件条：时间窗口 + 平台口径单一来源，独立薄卡右置；变更驱动下方全部模块数值联动 -->
    <section class="ov-card ov-global-bar">
      <span ref="timeWrapRef" class="ov-time-wrap">
        <button
          v-for="r in OV_RANGES"
          :key="r.key"
          type="button"
          class="ov-plat-chip"
          :class="ovRange === r.key ? 'active' : ''"
          @click="pickRange(r.key)"
        >{{ r.label }}</button>
        <div v-if="customOpen" class="ov-time-pop" @click.stop>
          <input v-model="customDraft.s" type="date" class="ov-date-input" @click="openPicker" />
          <span class="ov-date-sep">至</span>
          <input v-model="customDraft.e" type="date" class="ov-date-input" @click="openPicker" />
          <button class="sg-btn" :disabled="clearDisabled" @click="clearCustom">
            清除
          </button>
          <button class="sg-btn primary" @click="applyCustom">
            确定
          </button>
        </div>
      </span>
      <BubbleSelect :options="OV_PLAT_OPTS" :value="plat" class="ov-plat-select" @change="setPlat" />
    </section>

    <!-- 顶部左右两模块：左列＝商品概览＋任务概览堆叠，右列＝店铺预警独立模块（存量快照口径，随全局平台联动） -->
    <div class="ov-top-split">
      <div class="ov-top-left">
        <!-- 商品概览：预警独立成右模块后，4 指标单行平铺 -->
        <section class="ov-card ov-hero ov-goods-card">
          <div class="ov-sec-head">
            <b>商品概览</b>
          </div>
          <div class="ov-tiles ov-tiles-goods">
            <div class="ov-tile">
              <span class="ov-klabel">店铺数</span>
              <b class="ov-kval">{{ kpiShops.length }}</b>
              <span class="ov-ksub">{{ kpiShopSub }}</span>
            </div>
            <div class="ov-tile">
              <span class="ov-klabel">出售中商品数</span>
              <b class="ov-kval">{{ goodsKpi.onSale.toLocaleString() }}</b>
              <span class="ov-ksub">占比 {{ goodsPct(goodsKpi.onSale) }}</span>
            </div>
            <div class="ov-tile">
              <span class="ov-klabel">下架商品数</span>
              <b class="ov-kval">{{ goodsKpi.offShelf.toLocaleString() }}</b>
              <span class="ov-ksub">占比 {{ goodsPct(goodsKpi.offShelf) }}</span>
            </div>
            <div class="ov-tile">
              <span class="ov-klabel">动销商品数</span>
              <b class="ov-kval">{{ goodsKpi.active.toLocaleString() }}</b>
              <span class="ov-ksub">动销率 {{ activeRate }}%</span>
            </div>
          </div>
        </section>

    <!-- 任务概览（参考图二）：左列指标两排、右列发布趋势(发品总数/实际成功数)与商品下架趋势折线，随全局时间窗口与平台口径联动 -->
    <section class="ov-card ov-hero ov-task-trend">
      <div class="ov-sec-head">
        <b>任务概览</b>
      </div>
      <div class="ov-tt">
        <div class="ov-tiles ov-tiles-task">
          <div class="ov-tile">
            <span class="ov-klabel">发布商品总数</span>
            <b class="ov-kval">{{ taskTotal }}</b>
            <span class="ov-ksub">成功率 {{ pctOf(taskCounts.success) }}</span>
          </div>
          <div v-for="t in TASK_CARDS" :key="t.key" class="ov-tile">
            <span class="ov-klabel">发布商品 · {{ t.label }}</span>
            <b class="ov-kval" :class="t.cls">{{ t.n }}</b>
            <span class="ov-ksub">占比 {{ pctOf(t.n) }}</span>
          </div>
          <div class="ov-tile">
            <span class="ov-klabel">今日成功率</span>
            <b class="ov-kval ok">{{ OV_TODAY.rate }}<i class="ov-kunit">%</i></b>
            <span class="ov-ksub"><em class="up">+{{ OV_TODAY.rateDelta }}pp</em> 较昨日</span>
          </div>
          <div class="ov-tile">
            <span class="ov-klabel">受限店铺</span>
            <b class="ov-kval bad">{{ OV_TODAY.limitShops }}<i class="ov-kunit">个</i></b>
            <span class="ov-ksub">明细见店铺预警</span>
          </div>
        </div>
        <div class="ov-tt-charts">
          <div class="ov-tt-panel">
            <div class="ov-sec-head">
              <b>发布与下架趋势</b>
              <!-- 图例可点：隐藏/显示对应折线，隐藏态色块置灰整体淡化 -->
              <span class="ov-legend">
                <button
                  v-for="s in TT_LINES"
                  :key="s.key"
                  type="button"
                  class="lg-item"
                  :class="{ off: ttHidden[s.key] }"
                  @click="ttHidden[s.key] = !ttHidden[s.key]"
                ><i :class="`lg-${s.key}`" />{{ s.label }}</button>
              </span>
            </div>
            <div ref="ttChartRef" class="ov-tt-canvas" @mousemove="onTtMove" @mouseleave="ttHover = null">
              <svg v-if="ttPoints.length" class="ov-tt-svg" :width="ttW" :height="ttH" :viewBox="`0 0 ${ttW} ${ttH}`">
                <line :x1="TT_PAD.l" :y1="ttBaseY" :x2="ttW - TT_PAD.r" :y2="ttBaseY" class="ax-line" />
                <template v-for="t in ttYTicks" :key="t.v">
                  <line v-if="t.v !== 0" :x1="TT_PAD.l" :y1="t.y" :x2="ttW - TT_PAD.r" :y2="t.y" class="tt-grid" />
                  <text :x="2" :y="t.y + 4" class="ax-max">{{ t.v }}</text>
                </template>
                <line v-if="ttHover !== null" :x1="ttX(ttHover)" :y1="TT_PAD.t" :x2="ttX(ttHover)" :y2="ttBaseY" class="tt-guide" />
                <template v-for="s in ttLines" :key="s.key">
                  <path v-if="!ttHidden[s.key] && s.line" :d="s.line.path" :class="`ln-${s.key}`" />
                </template>
                <g v-if="ttDots">
                  <template v-for="s in ttLines" :key="`d${s.key}`">
                    <circle
                      v-for="(p, i) in (!ttHidden[s.key] && s.line ? s.line.dots : [])"
                      :key="i"
                      :cx="p.x"
                      :cy="p.y"
                      r="2.4"
                      :class="`dt-${s.key}`"
                    />
                  </template>
                </g>
                <text v-for="a in ttAxLabels" :key="a.d" :x="a.x" :y="ttH - 5" class="ax">{{ a.d }}</text>
              </svg>
              <div v-else class="ov-empty ov-tt-empty">该时间段无发布数据</div>
              <!-- 悬浮气泡：日/小时刻度 + 各显示序列具体数值 -->
              <div
                v-if="ttHover !== null && ttPoints[ttHover]"
                class="ov-tt-tip"
                :style="{ left: `clamp(70px, ${ttX(ttHover)}px, calc(100% - 70px))` }"
              >
                <div class="tp-date">{{ ttPoints[ttHover].label }}</div>
                <template v-for="s in TT_LINES" :key="s.key">
                  <div v-if="!ttHidden[s.key]" class="tp-row"><i :class="`tp-${s.key}`" />{{ s.label }} <b>{{ s.pick(ttPoints[ttHover]) }}</b></div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
      </div>

      <!-- 店铺预警：独立右模块（暖橙渐变卡面），列表撑满等高并内滚隐藏滚动条 -->
      <section class="ov-card ov-limit-card">
        <div class="ov-sec-head">
          <b>店铺预警</b>
        </div>
        <div class="ov-limit-tabs-row">
          <div ref="limitTabsRef" class="ov-limit-tabs" :class="{ clip: limitTabsOverflow }">
            <button
              v-for="t in LIMIT_TABS"
              :key="t.key"
              type="button"
              class="ov-limit-tab"
              :class="limitTab === t.key ? 'active' : ''"
              @click="limitTab = t.key"
            >{{ t.label }}({{ t.n }})</button>
          </div>
          <div v-if="limitTabsOverflow || limitTabsOpen" ref="limitMoreWrapRef" class="ov-limit-more-wrap">
            <button
              type="button"
              class="ov-limit-more"
              :class="limitTabsOpen ? 'open' : ''"
              @click="limitTabsOpen = !limitTabsOpen"
            >
              {{ limitTabsOpen ? '收起' : '展开' }}
              <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <!-- 收纳类型下拉：列出被裁掉的 tab，点选即切换并把行滚到可见 -->
            <div v-if="limitTabsOpen" class="ov-limit-drop">
              <button
                v-for="t in hiddenLimitTabs"
                :key="t.key"
                type="button"
                class="ov-limit-drop-item"
                :class="limitTab === t.key ? 'active' : ''"
                @click="pickLimitTab(t.key)"
              >{{ t.label }}({{ t.n }})</button>
            </div>
          </div>
        </div>
        <div v-if="limitRows.length" class="ov-limit-list">
          <!-- 仅展示双行：行1 店铺名左对齐、检测时间右置；行2 类型徽标置于店铺名下方左对齐、原因右置；类目受限行提供查看弹窗（时间/类目/原因） -->
          <div v-for="r in limitRows" :key="r.kind + r.platform + r.shop" class="ov-limit-row">
            <span class="ov-limit-line1">
              <span class="ov-limit-shop" :title="r.shop">{{ r.shop }}</span>
              <span class="ov-limit-time">{{ r.time }}</span>
            </span>
            <span class="ov-limit-line2">
              <i class="ov-limit-kind" :class="OV_LIMIT_META[r.kind].cls">{{ OV_LIMIT_META[r.kind].label }}</i>
              <span class="ov-limit-note" :title="limitNote(r)">{{ limitNote(r) }}</span>
              <a v-if="r.kind === 'category'" class="ov-limit-op" href="javascript:void(0)" @click.prevent="catDetail = r">查看</a>
              <a class="ov-limit-op" href="javascript:void(0)" @click.prevent="releaseTarget = { kind: r.kind, row: r }">解除预警</a>
            </span>
          </div>
        </div>
        <div v-else class="ov-empty">暂无受限店铺</div>
      </section>
    </div>

    <!-- 店铺发布概览＋个人贡献：同排双列白卡大模块（随全局时间窗口与平台口径联动）；左=全店发布任务降序青面板、右=个人贡献榜紫面板，两列等高、列表各自内滚 -->
    <section class="ov-card">
      <div class="ov-duo">
        <div class="ov-rank-col">
          <div class="ov-sec-head"><b>店铺发布概览</b></div>
          <div class="ov-rank-list">
            <div v-for="(s, i) in shopDist" :key="s.platform + s.shop" class="ov-rank-row" @mouseenter="openRankPop($event, s)" @mouseleave="leaveRankPop">
              <i class="ov-rank-no" :class="i < 3 ? `top${i + 1}` : ''">{{ i + 1 }}</i>
              <span class="ov-rank-name" :title="s.shop">{{ s.shop }}</span>
              <i class="ov-tag ov-rank-plat">{{ s.platform }}</i>
              <span class="ov-bar ov-bar-stack">
                <i v-for="seg in RANK_SEGS" :key="seg.key" :class="`seg-${seg.key}`" :style="{ width: distPct(s[seg.key]) }" />
              </span>
              <b class="ov-dist-n">{{ s.total }}</b>
              <span class="ov-rank-rate" :class="distRate(s) >= 90 ? 'ok' : 'warn'">{{ distRate(s) }}%</span>
            </div>
          </div>
        </div>
        <div class="ov-member-col">
          <div class="ov-sec-head">
            <b>个人贡献榜</b>
            <div class="ov-sec-right ov-head-acts">
              <button class="ov-export-btn" @click="exportMemberCsv">导出</button>
              <div class="ov-member-seg">
                <button :class="{ active: memberTab === 'task' }" @click="memberTab = 'task'">发布任务</button>
                <button :class="{ active: memberTab === 'master' }" @click="memberTab = 'master'">母链接维护数</button>
              </div>
            </div>
          </div>
          <!-- 紧凑单行表格式：成员 | 发布总数 | 成功 | 失败 | 成功率，成员/发品数多时限高自滚不撑破排版 -->
          <template v-if="memberTab === 'task'">
            <div class="ov-member-head">
              <span>成员</span>
              <SortTh as="span" label="发布总数" align="right" :state="taskSort.key === 'ids' ? taskSort.dir : 'none'" @sort="toggleTaskSort('ids')" />
              <SortTh as="span" label="成功" align="right" :state="taskSort.key === 'ok' ? taskSort.dir : 'none'" @sort="toggleTaskSort('ok')" />
              <SortTh as="span" label="失败" align="right" :state="taskSort.key === 'bad' ? taskSort.dir : 'none'" @sort="toggleTaskSort('bad')" />
              <SortTh as="span" label="成功率" align="right" :state="taskSort.key === 'rate' ? taskSort.dir : 'none'" @sort="toggleTaskSort('rate')" />
            </div>
            <div class="ov-member-list">
              <div v-for="(m, i) in memberRows" :key="m.name" class="ov-member-row">
                <span class="ov-member-who">
                  <i class="ov-rank-no" :class="i < 3 ? `top${i + 1}` : ''">{{ i + 1 }}</i>
                  <span class="ov-member-avatar">{{ m.name[0] }}</span>
                  <span class="ov-member-name">{{ m.name }}</span>
                  <i class="ov-tag">{{ m.group }}</i>
                </span>
                <b class="ov-member-n">{{ m.ids }}</b>
                <span class="ov-member-n ok">{{ m.ok }}</span>
                <span class="ov-member-n bad">{{ m.bad }}</span>
                <span class="ov-rank-rate" :class="m.ok / m.ids >= 0.9 ? 'ok' : 'warn'">{{ memberRate(m) }}%</span>
              </div>
            </div>
          </template>
          <!-- 母链接维护数：成员 | 母链接维护数 | 占比（占全员维护合计），行结构同发布任务表 -->
          <template v-else>
            <div class="ov-member-head master">
              <span>成员</span>
              <SortTh as="span" label="母链接维护数" align="right" :state="masterSort" @sort="masterSort = masterSort === 'desc' ? 'asc' : 'desc'" />
              <span>占比</span>
              <span>操作</span>
            </div>
            <div class="ov-member-list">
              <div v-for="(m, i) in masterRows" :key="m.name" class="ov-member-row master">
                <span class="ov-member-who">
                  <i class="ov-rank-no" :class="i < 3 ? `top${i + 1}` : ''">{{ i + 1 }}</i>
                  <span class="ov-member-avatar">{{ m.name[0] }}</span>
                  <span class="ov-member-name">{{ m.name }}</span>
                  <i class="ov-tag">{{ m.group }}</i>
                </span>
                <b class="ov-member-n">{{ m.n }}</b>
                <span class="ov-rank-rate">{{ masterPct(m.n) }}%</span>
                <a class="ov-member-op" href="javascript:void(0)" @click.prevent="masterDetail = m.src">明细</a>
              </div>
            </div>
          </template>
        </div>
      </div>
    </section>

    <!-- 类目受限明细：检测时间 + 逐类目原因（每个类目原因可能不一致，点击预警行“查看”打开）；pm-host 宿主层复用 .pm-page 弹窗基础样式 -->
    <div class="pm-page pm-host">
      <Modal v-if="catDetail" :title="`${catDetail.shop} · 类目受限`" sub="受限时间与逐类目原因明细" @close="catDetail = null">
        <div class="bp-rows">
          <div class="bp-row"><span class="bp-label">检测时间</span><b>{{ catDetail.time }}</b></div>
          <div v-for="c in catDetail.cats ?? []" :key="c.name" class="bp-row">
            <span class="bp-label"><i class="ov-tag warn">{{ c.name }}</i></span>
            <b>{{ c.note }}</b>
          </div>
        </div>
        <template #foot>
          <button class="sg-btn primary" @click="catDetail = null">知道了</button>
        </template>
      </Modal>
      <!-- 母链接维护明细：维护总数 + 数据来源拆分行（竞品导入/上品推荐/市场商机 三渠道 + 淘宝/视频号/京麦 平台名，合计闭合）；个人贡献榜母链接维护数 tab 行内“明细”打开 -->
      <Modal v-if="masterDetail" :title="`${masterDetail.name} · 母链接维护明细`" sub="维护母链接按数据来源拆分（渠道 + 平台名）" @close="masterDetail = null">
        <div class="bp-rows">
          <div class="bp-row"><span class="bp-label">维护总数</span><b>{{ masterDetail.master }} 条</b></div>
          <div v-for="s in MASTER_SRCS" :key="s" class="bp-row">
            <span class="bp-label"><i class="ov-tag">{{ s }}</i></span>
            <b>{{ masterDetail.mSrc[s] }} 条 · {{ masterPartPct(masterDetail, masterDetail.mSrc[s]) }}%</b>
          </div>
          <div v-for="p in MASTER_PLATS" :key="p" class="bp-row">
            <span class="bp-label"><i class="ov-tag">{{ p }}</i></span>
            <b>{{ masterDetail.mPlat[p] }} 条 · {{ masterPartPct(masterDetail, masterDetail.mPlat[p]) }}%</b>
          </div>
        </div>
        <template #foot>
          <button class="sg-btn primary" @click="masterDetail = null">知道了</button>
        </template>
      </Modal>
      <!-- 解除预警：不可逆操作二次确认，确认后该行从预警列表与 tab 计数中移除 -->
      <Modal
        v-if="releaseTarget"
        title="解除预警"
        :sub="`解除后该店铺的${OV_LIMIT_META[releaseTarget.kind].label}预警将不再展示`"
        @close="releaseTarget = null"
      >
        <div class="bp-rows">
          <div class="bp-row"><span class="bp-label">店铺</span><b>{{ releaseTarget.row.shop }}</b></div>
          <div class="bp-row"><span class="bp-label">预警类型</span><b>{{ OV_LIMIT_META[releaseTarget.kind].label }}</b></div>
          <div class="bp-row"><span class="bp-label">预警内容</span><b>{{ limitNote({ ...releaseTarget.row, kind: releaseTarget.kind }) }}</b></div>
        </div>
        <template #foot>
          <button class="sg-btn" @click="releaseTarget = null">取消</button>
          <button class="sg-btn primary" @click="confirmRelease">确认解除</button>
        </template>
      </Modal>
    </div>

    <!-- 店铺发布概览行悬浮气泡：逐态件数与占比（.add-pop 全局规范，fixed 锚定跟随滚动） -->
    <Teleport to="body">
      <div v-if="rankPopPos && rankPopRow" class="add-pop ov-rank-pop" :style="{ left: `${rankPopPos.x}px`, top: `${rankPopPos.y}px` }">
        <div v-for="seg in RANK_SEGS" :key="seg.key" class="ov-rank-poprow">
          <i :class="`dot-${seg.key}`" />
          <span class="lb">{{ seg.label }}</span>
          <b>{{ rankPopRow[seg.key] }} 件</b>
          <span class="pct">{{ segPct(rankPopRow, rankPopRow[seg.key]) }}%</span>
        </div>
      </div>
    </Teleport>
  </div>
</template>
