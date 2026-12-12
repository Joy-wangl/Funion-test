<script setup lang="ts">
/* 投放数据主页：基于蜜蜂智投·商品卡投放数据（图二）扩展毛利口径——
   毛利率可编辑 → 毛利额/盈亏/双ROI 实时重算 → 智能建议（止损/观察/继续）→ 停投/恢复闭环。
   交互规范对齐品控-线上：BubbleSelect 白底气泡下拉 + QcRangeToggle 快捷时间档 + ib-pagination 分页 + 竖排操作链接。
   字段口径对齐微信营销开放接口：cost / order_amount / refund_amount / daily_budget / bid_amount / optimization_goal。 */
import { computed, onMounted, reactive, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import QcRangeToggle from '../quality/QcRangeToggle.vue';
import type { DateRange, RangeKey } from '../quality/qcCenterData';
import { pushToast } from '../../components/toast';
import {
  beeState, judge, planById, setMargin, setBid, setPriv, stopPlan, resumePlan, relaunchPlan, addPlan, refreshPlans,
  grossOf, pnlOf, roiDealOf, roiGrossOf, breakevenOf, stopLineOf, keepLineOf, activeTopicOf,
  settledOf, convCostOf, grossPerOrderOf, cpcOf, ctrOf, budgetPctOf, bidUnitOf, rangeWindowOf,
  hasPrivOf, privOrdersOf, privGrossOf, roiLtvOf, pnlLtvOf,
  fmtMoney, fmtRoi, fmtPct, fmtIdle, STORES, TARGETS, CONV_LINKS, TODAY, MIN_DATE, B2_RANGE_LABELS,
  createPreset, materialPreset,
  type BeePlan, type ConvLink,
} from './beeV2Data';

const emit = defineEmits<{ (e: 'goto', key: 'data' | 'strategy' | 'hot' | 'material' | 'pick'): void }>();

/* ---------- 筛选（草稿/应用分离：查询生效，KPI/表格/分页同口径） ---------- */
interface Filters { q: string; status: string; target: string; store: string; goods: string; advice: string; rangeKey: RangeKey; custom: DateRange }
const emptyFilters = (): Filters => ({
  q: '', status: '全部状态', target: '全部目标', store: '全部店铺', goods: '全部商品', advice: '全部建议',
  rangeKey: '7d', custom: { start: '2026-11-18', end: TODAY },
});
const draft = reactive(emptyFilters());
const applied = ref(emptyFilters());
const page = ref(1);
const pageSize = ref(20);

const STATUS_OPTS = ['全部状态', '投放中', '已暂停', '已结束'];
const ADVICE_OPTS = ['全部建议', '建议止损', '观察', '继续投放', '已停投', '已结束'];
const targetOpts = ['全部目标', ...TARGETS];
const storeOpts = ['全部店铺', ...STORES];
const goodsOpts = computed(() => ['全部商品', ...new Set(beeState.plans.map((p) => p.goodsName))]);
const applyQuery = () => { applied.value = { ...draft, custom: { ...draft.custom } }; page.value = 1; };
const resetQuery = () => { Object.assign(draft, emptyFilters()); applyQuery(); };

const advOf = (p: BeePlan) => judge(p, beeState.strategy, beeState.topics);
const hotOf = (p: BeePlan) => (p.status === '投放中' ? activeTopicOf(p, beeState.topics, beeState.strategy) : undefined);

const filtered = computed(() => beeState.plans.filter((p) => {
  const f = applied.value;
  if (f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    if (![p.id, p.name, p.goodsName, p.goodsId].some((s) => s.toLowerCase().includes(q))) return false;
  }
  if (f.status !== '全部状态' && p.status !== f.status) return false;
  if (f.target !== '全部目标' && p.target !== f.target) return false;
  if (f.store !== '全部店铺' && p.store !== f.store) return false;
  if (f.goods !== '全部商品' && p.goodsName !== f.goods) return false;
  if (f.advice !== '全部建议' && advOf(p).label !== f.advice) return false;
  const w = rangeWindowOf(f.rangeKey, f.custom);
  if (p.dataDate < w.start || p.dataDate > w.end) return false;
  return true;
}));

/* ---------- 分页（品控 ib-pagination 同构：页码 + 每页条数气泡 + 前往） ---------- */
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)));
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed((): (number | 'gap')[] => {
  const total = pageCount.value;
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const cur = page.value;
  if (cur <= 6) return [1, 2, 3, 4, 5, 6, 'gap', total];
  if (cur >= total - 5) return [1, 'gap', total - 5, total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'gap', cur - 1, cur, cur + 1, 'gap', total];
});
const jumpVal = ref('1');
const onPageSize = (v: string) => { pageSize.value = parseInt(v, 10) || 20; page.value = 1; };
const onJump = () => {
  const n = parseInt(jumpVal.value, 10);
  if (!Number.isNaN(n)) page.value = Math.min(Math.max(1, n), pageCount.value);
  jumpVal.value = String(page.value);
};
watch(page, (v) => { jumpVal.value = String(v); });
watch([filtered, pageSize], () => { if (page.value > pageCount.value) page.value = pageCount.value; });

/* ---------- KPI（随筛选口径联动；毛利/盈亏按结算口径） ---------- */
const kpi = computed(() => {
  const rows = filtered.value;
  const spend = rows.reduce((s, p) => s + p.spend, 0);
  const gmv = rows.reduce((s, p) => s + p.gmv, 0);
  const refund = rows.reduce((s, p) => s + p.refund, 0);
  const gross = rows.reduce((s, p) => s + grossOf(p), 0);
  const pnl = gross - spend;
  return {
    spend, gmv, refund, gross, pnl,
    roiDeal: spend > 0 ? gmv / spend : 0,
    roiGross: spend > 0 ? gross / spend : 0,
    breakeven: gross > 0 ? gmv / gross : 0,
    stopN: rows.filter((p) => advOf(p).kind === 'stop').length,
  };
});

const globalStopPlans = computed(() => beeState.plans.filter((p) => advOf(p).kind === 'stop'));
const autoBanner = computed(() => beeState.strategy.autoStop && globalStopPlans.value.length > 0);

/* ---------- 行视觉 ---------- */
const statusClass = (p: BeePlan) => (p.status === '投放中' ? 'st-run' : p.status === '已暂停' ? 'st-pause' : 'st-end');
const roiClass = (p: BeePlan) => {
  const roi = roiGrossOf(p);
  if (roi < stopLineOf(p, beeState.strategy)) return 'roi-bad';
  if (roi < keepLineOf(p, beeState.strategy)) return 'roi-mid';
  return 'roi-good';
};

/* ---------- 详情抽屉 ---------- */
const drawerId = ref<string | null>(null);
const drawerPlan = computed(() => (drawerId.value ? planById(drawerId.value) : undefined));
const gauge = computed(() => {
  const p = drawerPlan.value;
  if (!p) return null;
  const s = beeState.strategy;
  const stop = stopLineOf(p, s);
  const keep = keepLineOf(p, s);
  const roi = roiGrossOf(p);
  const max = Math.max(stop, keep, roi, breakevenOf(p)) * 1.15 || 1;
  const pct = (v: number) => Math.min(100, (v / max) * 100);
  return { stopPct: pct(stop), keepPct: pct(keep), roiPct: pct(roi), stop, keep, roi, max };
});
const budgetInfo = computed(() => {
  const p = drawerPlan.value;
  if (!p) return null;
  const pct = Math.min(100, budgetPctOf(p) * 100);
  return { pct, hit: p.spend >= p.budget, near: p.spend < p.budget && pct >= 90 };
});
/* 微信营销开放接口字段映射（抽屉内展示取数来源） */
const API_MAP: [string, string][] = [
  ['消耗金额', 'cost'],
  ['成交金额', 'order_amount'],
  ['退款金额', 'refund_amount'],
  ['日预算', 'daily_budget'],
  ['出价', 'bid_amount'],
  ['优化目标', 'optimization_goal'],
];

/* ---------- 毛利率编辑（保存前实时预览重算结果） ---------- */
const marginFor = ref<BeePlan | null>(null);
const marginInput = ref(60);
const openMargin = (p: BeePlan) => { marginFor.value = p; marginInput.value = Math.round(p.margin * 1000) / 10; };
const marginPreview = computed(() => {
  const p = marginFor.value;
  if (!p) return null;
  const m = Math.min(99.9, Math.max(0.1, marginInput.value || 0)) / 100;
  const t = { ...p, margin: m };
  return { gross: grossOf(t), pnl: pnlOf(t), roiG: roiGrossOf(t), be: breakevenOf(t), adv: judge(t, beeState.strategy, beeState.topics) };
});
const saveMargin = () => {
  const p = marginFor.value;
  if (!p) return;
  if (!(marginInput.value > 0 && marginInput.value < 100)) return pushToast('毛利率需在 0–100% 之间', 'error');
  setMargin(p.id, Math.round(marginInput.value * 10) / 1000);
  pushToast(`「${p.goodsName}」毛利率已更新，盈亏与智能建议已重算`);
  marginFor.value = null;
};

/* ---------- 出价编辑（迭代动作·调出价：历史消耗不变，只影响后续竞价起量） ---------- */
const bidFor = ref<BeePlan | null>(null);
const bidInput = ref(1.2);
const openBid = (p: BeePlan) => { bidFor.value = p; bidInput.value = p.bid; };
const saveBid = () => {
  const p = bidFor.value;
  if (!p) return;
  if (!(bidInput.value > 0)) return pushToast('出价需大于 0', 'error');
  setBid(p.id, Math.round(bidInput.value * 10) / 10);
  pushToast(`「${p.goodsName}」出价已更新为 ${fmtMoney(bidInput.value)}${bidUnitOf(p.target)}，后续起量按新出价竞价`);
  bidFor.value = null;
};

/* ---------- 私域参数编辑（两层算账：沉淀率 × 单客复购毛利） ---------- */
const privFor = ref<BeePlan | null>(null);
const privRateInput = ref(30);
const privLtvInput = ref(60);
const openPriv = (p: BeePlan) => { privFor.value = p; privRateInput.value = Math.round(p.privRate * 1000) / 10; privLtvInput.value = p.ltvGross; };
const privPreview = computed(() => {
  const p = privFor.value;
  if (!p) return null;
  const t = { ...p, convLink: '企微私域' as ConvLink, privRate: Math.min(100, Math.max(0, privRateInput.value || 0)) / 100, ltvGross: Math.max(0, privLtvInput.value || 0) };
  return { privGross: privGrossOf(t), roiLtv: roiLtvOf(t), pnlLtv: pnlLtvOf(t) };
});
const savePriv = () => {
  const p = privFor.value;
  if (!p) return;
  if (!(privRateInput.value >= 0 && privRateInput.value <= 100)) return pushToast('私域沉淀率需在 0–100% 之间', 'error');
  if (!(privLtvInput.value >= 0)) return pushToast('单客复购毛利不能为负', 'error');
  setPriv(p.id, Math.round(privRateInput.value * 10) / 1000, Math.round(privLtvInput.value * 10) / 10);
  pushToast(`「${p.goodsName}」私域参数已更新，私域LTV ROI 已重算`);
  privFor.value = null;
};

/* ---------- 迭代动作（分析框架·复盘迭代支：换素材/扩人群/调出价/换品） ---------- */
const gotoMaterial = (p: BeePlan) => { materialPreset.value = p.goodsName; drawerId.value = null; emit('goto', 'material'); };
const gotoPick = () => { drawerId.value = null; emit('goto', 'pick'); };

/* ---------- 停投 / 恢复 / 复投 ---------- */
const stopFor = ref<BeePlan | null>(null);
const openStop = (p: BeePlan) => { stopFor.value = p; };
const confirmStop = () => {
  const p = stopFor.value;
  if (!p) return;
  stopPlan(p.id, '手动停投');
  pushToast(`已停投「${p.name}」，消耗冻结，可随时恢复`);
  stopFor.value = null;
};
const doResume = (p: BeePlan) => { resumePlan(p.id); pushToast(`「${p.name}」已恢复投放，重新参与智能判定`); };
const doRelaunch = (p: BeePlan) => { relaunchPlan(p.id); pushToast(`「${p.name}」已复投，历史数据保留`); };

const batchOpen = ref(false);
const confirmBatch = () => {
  const list = [...globalStopPlans.value];
  list.forEach((p) => stopPlan(p.id, '智能止损'));
  pushToast(`已智能停投 ${list.length} 个计划`);
  batchOpen.value = false;
};

/* ---------- 创建计划 ---------- */
const createOpen = ref(false);
const createForm = reactive({ goodsName: '', store: STORES[0], target: TARGETS[0], budget: 300, marginPct: 60, accType: '视频号', bid: 1.2, category: '', pkgName: '不归属计划包', convLink: '小店商详' as ConvLink, privRate: 30, ltvGross: 60 });
const pkgOpts = computed(() => ['不归属计划包', ...beeState.packages.map((p) => p.name)]);
const openCreate = () => { Object.assign(createForm, { goodsName: '', store: STORES[0], target: TARGETS[0], budget: 300, marginPct: 60, accType: '视频号', bid: 1.2, category: '', pkgName: '不归属计划包', convLink: '小店商详', privRate: 30, ltvGross: 60 }); createOpen.value = true; };
/* 投流推荐「一键创建」：消费跨页预设，预填创建弹窗 */
onMounted(() => {
  const pre = createPreset.value;
  if (!pre) return;
  createPreset.value = null;
  Object.assign(createForm, { goodsName: pre.goodsName, store: pre.store, target: pre.target, budget: pre.budget, marginPct: pre.marginPct, accType: pre.accType, bid: pre.bid, category: pre.category ?? '', convLink: pre.convLink ?? '小店商详', privRate: pre.privRate ?? 30, ltvGross: pre.ltvGross ?? 60 });
  createOpen.value = true;
});
const saveCreate = () => {
  if (!createForm.goodsName.trim()) return pushToast('请填写商品名称', 'error');
  if (!(createForm.budget > 0)) return pushToast('投放预算需大于 0', 'error');
  if (!(createForm.marginPct > 0 && createForm.marginPct < 100)) return pushToast('毛利率需在 0–100% 之间', 'error');
  if (!(createForm.bid > 0)) return pushToast('出价需大于 0', 'error');
  if (createForm.convLink === '企微私域' && !(createForm.privRate >= 0 && createForm.privRate <= 100)) return pushToast('私域沉淀率需在 0–100% 之间', 'error');
  const p = addPlan({
    goodsName: createForm.goodsName.trim(), store: createForm.store, target: createForm.target,
    budget: createForm.budget, margin: Math.round(createForm.marginPct * 10) / 1000, accType: createForm.accType, bid: createForm.bid,
    category: createForm.category || undefined,
    packageId: beeState.packages.find((x) => x.name === createForm.pkgName)?.id,
    convLink: createForm.convLink,
    privRate: Math.round(createForm.privRate * 10) / 1000,
    ltvGross: createForm.ltvGross,
  });
  createOpen.value = false;
  resetQuery();
  pushToast(`计划「${p.name}」已创建，等待起量`);
};

/* ---------- 刷新 / 导出 ---------- */
const onRefresh = () => { refreshPlans(); pushToast('已同步最新投放数据，盈亏与智能建议已重算', 'info'); };
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const onExport = () => {
  const rows = filtered.value;
  const head = ['计划ID', '计划名称', '商品', '商品ID', '系列编码', '店铺', '转化链路', '状态', '消耗金额', '成交金额', '退款金额', '结算成交金额', '毛利率', '毛利额', '盈亏', '成交ROI', '毛利ROI', '私域LTV ROI', '保本ROI', '出价', '转化成本', '单均毛利', '日预算', '预算使用率', '智能建议', '建议依据', '数据更新时间'];
  const lines = rows.map((p) => {
    const a = advOf(p);
    return [p.id, p.name, p.goodsName, p.goodsId, p.seriesCode, p.store, p.convLink, p.status, p.spend.toFixed(1), p.gmv.toFixed(1), p.refund.toFixed(1), settledOf(p).toFixed(1), fmtPct(p.margin), grossOf(p).toFixed(1), pnlOf(p).toFixed(1), fmtRoi(roiDealOf(p)), fmtRoi(roiGrossOf(p)), fmtRoi(roiLtvOf(p)), fmtRoi(breakevenOf(p)), p.bid.toFixed(1), p.dealOrders > 0 ? convCostOf(p).toFixed(1) : '—', p.dealOrders > 0 ? grossPerOrderOf(p).toFixed(1) : '—', p.budget.toFixed(1), fmtPct(budgetPctOf(p)), a.label, a.reason, p.updatedAt].map(csvCell).join(',');
  });
  const blob = new Blob([`\ufeff${[head.join(','), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '蜜蜂投流v2-投放数据.csv';
  a.click();
  URL.revokeObjectURL(url);
  pushToast(`已导出 ${rows.length} 条投放数据`);
};
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">投放数据</span>
      <div class="b2-headacts">
        <button type="button" class="b2-btn" @click="onRefresh">刷新</button>
        <button type="button" class="b2-btn primary" @click="openCreate">创建计划</button>
        <button type="button" class="b2-btn" @click="onExport">导出</button>
      </div>
    </div>

    <!-- 查询条件（品控 sg-filter 规范：标签在上 + 四列栅格 + 气泡下拉 + 快捷时间档） -->
    <div class="b2-filter">
      <div class="b2-grid">
        <div class="b2-field"><label>搜索</label>
          <span class="sg-inputwrap">
            <input v-model="draft.q" class="b2-input" placeholder="计划ID / 计划名称 / 商品名称" @keyup.enter="applyQuery">
            <button v-if="draft.q" type="button" class="sg-clear" title="清除" @click="draft.q = ''; applyQuery()">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
          </span>
        </div>
        <div class="b2-field"><label>状态</label>
          <BubbleSelect class-name="sg-select" :value="draft.status" :options="STATUS_OPTS" @change="(v: string) => (draft.status = v)" />
        </div>
        <div class="b2-field"><label>投放目标</label>
          <BubbleSelect class-name="sg-select" :value="draft.target" :options="targetOpts" @change="(v: string) => (draft.target = v)" />
        </div>
        <div class="b2-field"><label>店铺</label>
          <BubbleSelect class-name="sg-select" :value="draft.store" :options="storeOpts" @change="(v: string) => (draft.store = v)" />
        </div>
        <div class="b2-field"><label>商品</label>
          <BubbleSelect class-name="sg-select" :value="draft.goods" :options="goodsOpts" @change="(v: string) => (draft.goods = v)" />
        </div>
        <div class="b2-field"><label>智能建议</label>
          <BubbleSelect class-name="sg-select" :value="draft.advice" :options="ADVICE_OPTS" @change="(v: string) => (draft.advice = v)" />
        </div>
        <div class="b2-field"><label>日期区间</label>
          <QcRangeToggle
            :value="draft.rangeKey"
            :custom="draft.custom"
            :labels="B2_RANGE_LABELS"
            :on-change="(r: RangeKey) => (draft.rangeKey = r)"
            :on-custom="(d: DateRange) => (draft.custom = d)"
            :min="MIN_DATE"
            :max="TODAY"
          />
        </div>
        <div class="b2-actions">
          <button type="button" class="b2-btn" @click="resetQuery">重置</button>
          <button type="button" class="b2-btn primary" @click="applyQuery">查询</button>
        </div>
      </div>
    </div>

    <!-- KPI（白底描边，随筛选联动；毛利/盈亏为结算口径） -->
    <div class="b2-kcards">
      <div class="b2-kcard"><span class="k"><i style="background:#4f7cff" />累计消耗</span><div class="v">{{ fmtMoney(kpi.spend) }}</div></div>
      <div class="b2-kcard" title="成交金额 order_amount（平台口径，含退款）；毛利按结算口径扣除退款"><span class="k"><i style="background:#722ed1" />成交金额</span><div class="v">{{ fmtMoney(kpi.gmv) }}</div><div class="sub">退款 {{ fmtMoney(kpi.refund) }}</div></div>
      <div class="b2-kcard" title="毛利额 = (成交金额 − 退款金额) × 毛利率（结算口径）"><span class="k"><i style="background:#13c2c2" />毛利额</span><div class="v">{{ fmtMoney(kpi.gross) }}</div></div>
      <div class="b2-kcard" title="盈亏 = 毛利额 − 消耗；毛利额按结算成交（成交 − 退款）计算"><span class="k"><i :style="{ background: kpi.pnl >= 0 ? '#00b42a' : '#f53f3f' }" />盈亏（毛利口径）</span><div class="v" :class="kpi.pnl >= 0 ? 'pos' : 'neg'">{{ kpi.pnl >= 0 ? '+' : '' }}{{ fmtMoney(kpi.pnl) }}</div></div>
      <div class="b2-kcard" title="成交ROI = 成交金额 / 消耗（平台口径，含退款）"><span class="k"><i style="background:#ff7d00" />成交ROI</span><div class="v">{{ fmtRoi(kpi.roiDeal) }}</div></div>
      <div class="b2-kcard" title="毛利ROI = 毛利额 / 消耗（结算口径，已扣退款）"><span class="k"><i style="background:#00b42a" />毛利ROI</span><div class="v" :class="kpi.roiGross >= 1 ? 'pos' : 'neg'">{{ fmtRoi(kpi.roiGross) }}</div></div>
      <div class="b2-kcard" title="综合保本ROI = 成交金额合计 / 毛利额合计（成交加权毛利率的倒数）"><span class="k"><i style="background:#ffb400" />综合保本ROI</span><div class="v">{{ fmtRoi(kpi.breakeven) }}</div></div>
      <div class="b2-kcard" title="命中止损线 / 无消耗阈值 / 预算撞线的投放中计划数"><span class="k"><i style="background:#f53f3f" />建议止损</span><div class="v neg">{{ kpi.stopN }} 个</div></div>
    </div>

    <!-- 自动停投横幅 -->
    <div v-if="autoBanner" class="b2-banner">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>
      <span>自动停投已开启 · {{ globalStopPlans.length }} 个计划命中止损条件（含预算撞线），建议立即处理</span>
      <span class="sp" />
      <button type="button" class="b2-btn" @click="emit('goto', 'strategy')">查看策略</button>
      <button type="button" class="b2-btn danger" @click="batchOpen = true">一键执行停投</button>
    </div>

    <!-- 数据表 -->
    <div class="b2-tablecard">
      <div class="b2-tblwrap">
        <table class="b2-table">
          <colgroup>
            <col style="width:218px"><col style="width:124px"><col style="width:92px"><col style="width:92px"><col style="width:124px">
            <col style="width:78px"><col style="width:78px"><col style="width:86px"><col style="width:74px"><col style="width:74px">
            <col style="width:74px"><col style="width:74px"><col style="width:74px"><col style="width:92px"><col style="width:168px"><col style="width:96px">
          </colgroup>
          <thead>
            <tr>
              <th>商品信息</th><th>店铺</th><th>状态</th>
              <th>智能建议</th><th>热点窗口</th>
              <th class="num">消耗金额</th>
              <th class="num" title="成交金额 order_amount（平台口径，含退款）；退款见行内小字">成交金额</th>
              <th class="num" title="毛利额 = (成交金额 − 退款金额) × 毛利率；点击编辑可实时重算盈亏与建议">毛利率</th>
              <th class="num" title="毛利额 = (成交金额 − 退款金额) × 毛利率（结算口径）">毛利额</th>
              <th class="num" title="盈亏 = 毛利额 − 消耗（结算口径）">盈亏</th>
              <th class="num" title="成交ROI = 成交金额 / 消耗（平台口径，含退款）">成交ROI</th>
              <th class="num" title="毛利ROI = 毛利额 / 消耗（结算口径）；红=低于止损线 橙=止损线~目标线 绿=达标">毛利ROI</th>
              <th class="num" title="保本ROI = 1 / 毛利率">保本ROI</th>
              <th class="num">无消耗时长</th><th>数据更新时间</th>
              <th class="col-act">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in paged" :key="p.id">
              <td><div class="b2-name"><div class="nm">{{ p.goodsName }}</div><div class="tm" :title="`商品ID ${p.goodsId} · ${p.seriesCode}`">商品ID {{ p.goodsId }} · {{ p.seriesCode }}</div></div></td>
              <td><span class="b2-store" :title="p.store">{{ p.store }}</span></td>
              <td><span class="b2-status" :class="statusClass(p)"><i class="dot" />{{ p.status }}</span></td>
              <td><span class="b2-adv" :class="`adv-${advOf(p).kind}`" :title="advOf(p).reason">{{ advOf(p).label }}</span></td>
              <td><span v-if="hotOf(p)" class="b2-hot" :title="hotOf(p)!.name">{{ hotOf(p)!.name }}</span><span v-else class="b2-hot none">—</span></td>
              <td class="num">{{ p.spend.toFixed(1) }}</td>
              <td class="num"><div class="b2-gmv">{{ p.gmv.toFixed(1) }}</div><div v-if="p.refund > 0" class="b2-refund" title="退款金额 refund_amount，毛利按结算口径扣除">退款 {{ p.refund.toFixed(1) }}</div></td>
              <td class="num"><span class="b2-margin">{{ fmtPct(p.margin) }}<span class="b2-lnk" @click="openMargin(p)">编辑</span></span></td>
              <td class="num">{{ grossOf(p).toFixed(1) }}</td>
              <td class="num"><span :class="pnlOf(p) >= 0 ? 'pnl-pos' : 'pnl-neg'">{{ pnlOf(p) >= 0 ? '+' : '' }}{{ pnlOf(p).toFixed(1) }}</span></td>
              <td class="num">{{ fmtRoi(roiDealOf(p)) }}</td>
              <td class="num"><span :class="roiClass(p)" :title="`止损线 ${fmtRoi(stopLineOf(p, beeState.strategy))} · 目标线 ${fmtRoi(keepLineOf(p, beeState.strategy))}`">{{ fmtRoi(roiGrossOf(p)) }}</span></td>
              <td class="num">{{ fmtRoi(breakevenOf(p)) }}</td>
              <td class="num">{{ fmtIdle(p.idleHours) }}</td>
              <td>{{ p.updatedAt }}</td>
              <td class="col-act">
                <div class="b2-ops">
                  <span class="b2-lnk" @click="drawerId = p.id">详情</span>
                  <span v-if="p.status === '投放中'" class="b2-lnk danger" @click="openStop(p)">停投</span>
                  <span v-else-if="p.status === '已暂停'" class="b2-lnk" @click="doResume(p)">恢复</span>
                  <span v-else class="b2-lnk" @click="doRelaunch(p)">复投</span>
                </div>
              </td>
            </tr>
            <tr v-if="!paged.length"><td colspan="16"><div class="b2-empty">暂无符合条件的投放计划</div></td></tr>
          </tbody>
        </table>
      </div>
      <div class="ib-pagination">
        <div class="ib-pageinfo">共 {{ filtered.length }} 条</div>
        <BubbleSelect class-name="ib-page-size" :value="`${pageSize}条/页`" :options="['10条/页', '20条/页', '50条/页']" @change="onPageSize" />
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

    <!-- 详情抽屉 -->
    <template v-if="drawerPlan">
      <div class="b2-mask" @click="drawerId = null" />
      <div class="b2-drawer">
        <div class="hd"><span class="tt">投放详情 · {{ drawerPlan.goodsName }}</span><button type="button" class="x" @click="drawerId = null">×</button></div>
        <div class="bd">
          <div class="b2-sec">
            <div class="b2-sec-t">计划信息</div>
            <div class="b2-frows">
              <div class="b2-frow full"><span class="b2-fl">计划名称</span><span class="b2-fv">{{ drawerPlan.name }}</span></div>
              <div class="b2-frow"><span class="b2-fl">计划ID</span><span class="b2-fv">{{ drawerPlan.id }}</span></div>
              <div class="b2-frow"><span class="b2-fl">状态</span><span class="b2-fv"><span class="b2-status" :class="statusClass(drawerPlan)"><i class="dot" />{{ drawerPlan.status }}</span></span></div>
              <div class="b2-frow"><span class="b2-fl">商品ID</span><span class="b2-fv">{{ drawerPlan.goodsId }}</span></div>
              <div class="b2-frow"><span class="b2-fl">系列编码</span><span class="b2-fv">{{ drawerPlan.seriesCode }}</span></div>
              <div class="b2-frow"><span class="b2-fl">店铺</span><span class="b2-fv" :title="drawerPlan.store">{{ drawerPlan.store }}</span></div>
              <div class="b2-frow"><span class="b2-fl">类目</span><span class="b2-fv">{{ drawerPlan.category }}</span></div>
              <div class="b2-frow"><span class="b2-fl">投放目标</span><span class="b2-fv">{{ drawerPlan.target }}</span></div>
              <div class="b2-frow"><span class="b2-fl">转化链路</span><span class="b2-fv">{{ drawerPlan.convLink }}<template v-if="hasPrivOf(drawerPlan)"> · 沉淀率 {{ fmtPct(drawerPlan.privRate) }}</template></span></div>
              <div class="b2-frow"><span class="b2-fl">投放号</span><span class="b2-fv">{{ drawerPlan.account }}（{{ drawerPlan.accType }}）</span></div>
              <div class="b2-frow full"><span class="b2-fl">部门 / 员工</span><span class="b2-fv">{{ drawerPlan.dept }}</span></div>
              <div class="b2-frow"><span class="b2-fl">创建时间</span><span class="b2-fv">{{ drawerPlan.createdAt }}</span></div>
              <div class="b2-frow"><span class="b2-fl">数据更新</span><span class="b2-fv">{{ drawerPlan.updatedAt }}</span></div>
            </div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">毛利核算（结算口径）</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">消耗金额</span><span class="b2-fv">{{ fmtMoney(drawerPlan.spend) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">成交金额</span><span class="b2-fv">{{ fmtMoney(drawerPlan.gmv) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">退款金额</span><span class="b2-fv" :class="drawerPlan.refund > 0 ? 'pnl-neg' : ''">{{ fmtMoney(drawerPlan.refund) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">结算成交金额</span><span class="b2-fv">{{ fmtMoney(settledOf(drawerPlan)) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">毛利率</span><span class="b2-fv">{{ fmtPct(drawerPlan.margin) }} <span class="b2-lnk" @click="openMargin(drawerPlan)">编辑</span></span></div>
              <div class="b2-frow"><span class="b2-fl">毛利额</span><span class="b2-fv">{{ fmtMoney(grossOf(drawerPlan)) }}</span></div>
              <div class="b2-frow full"><span class="b2-fl">盈亏（毛利口径）</span><span class="b2-fv" :class="pnlOf(drawerPlan) >= 0 ? 'pnl-pos' : 'pnl-neg'">{{ pnlOf(drawerPlan) >= 0 ? '+' : '' }}{{ fmtMoney(pnlOf(drawerPlan)) }}</span></div>
            </div>
            <div class="b2-calc" style="margin-top:10px">
              <div v-if="drawerPlan.refund > 0">结算成交 = {{ fmtMoney(drawerPlan.gmv) }} − {{ fmtMoney(drawerPlan.refund) }} = {{ fmtMoney(settledOf(drawerPlan)) }}</div>
              <div>毛利额 = {{ fmtMoney(drawerPlan.refund > 0 ? settledOf(drawerPlan) : drawerPlan.gmv) }} × {{ fmtPct(drawerPlan.margin) }} = {{ fmtMoney(grossOf(drawerPlan)) }}</div>
              <div>盈亏 = {{ fmtMoney(grossOf(drawerPlan)) }} − {{ fmtMoney(drawerPlan.spend) }} = {{ pnlOf(drawerPlan) >= 0 ? '+' : '' }}{{ fmtMoney(pnlOf(drawerPlan)) }}</div>
            </div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">投放与转化</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">出价</span><span class="b2-fv">{{ fmtMoney(drawerPlan.bid) }}{{ bidUnitOf(drawerPlan.target) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">优化目标</span><span class="b2-fv">{{ drawerPlan.target }}</span></div>
              <div class="b2-frow"><span class="b2-fl">转化成本</span><span class="b2-fv">{{ drawerPlan.dealOrders > 0 ? fmtMoney(convCostOf(drawerPlan)) : '—' }}</span></div>
              <div class="b2-frow"><span class="b2-fl">单均毛利</span><span class="b2-fv">{{ drawerPlan.dealOrders > 0 ? fmtMoney(grossPerOrderOf(drawerPlan)) : '—' }}</span></div>
              <div class="b2-frow"><span class="b2-fl">点击成本</span><span class="b2-fv">{{ drawerPlan.clicks > 0 ? fmtMoney(cpcOf(drawerPlan)) : '—' }}</span></div>
              <div class="b2-frow"><span class="b2-fl">点击率</span><span class="b2-fv">{{ drawerPlan.views > 0 ? `${(ctrOf(drawerPlan) * 100).toFixed(1)}%` : '—' }}</span></div>
              <div class="b2-frow"><span class="b2-fl">日预算</span><span class="b2-fv">{{ fmtMoney(drawerPlan.budget) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">下单 / 成交单数</span><span class="b2-fv">{{ drawerPlan.orders }} / {{ drawerPlan.dealOrders }}</span></div>
              <div v-if="budgetInfo" class="b2-frow full"><span class="b2-fl">预算使用</span>
                <div class="b2-budget" :class="{ hit: budgetInfo.hit, near: budgetInfo.near }">
                  <div class="tr"><i :style="{ width: `${budgetInfo.pct}%` }" /></div>
                  <span class="pv">{{ budgetInfo.pct.toFixed(1) }}%</span>
                  <span v-if="budgetInfo.hit" class="b2-adv adv-stop">已撞线</span>
                  <span v-else-if="budgetInfo.near" class="b2-adv adv-watch">临近撞线</span>
                </div>
                <div class="b2-tip">{{ drawerPlan.autoStopOn ? drawerPlan.autoStopRule : '未设置自动关停规则' }}</div>
              </div>
            </div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">双ROI 与保本线</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">成交ROI（平台口径）</span><span class="b2-fv">{{ fmtRoi(roiDealOf(drawerPlan)) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">毛利ROI（结算口径）</span><span class="b2-fv" :class="roiClass(drawerPlan)">{{ fmtRoi(roiGrossOf(drawerPlan)) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">保本ROI（1/毛利率）</span><span class="b2-fv">{{ fmtRoi(breakevenOf(drawerPlan)) }}</span></div>
            </div>
            <template v-if="gauge">
              <div class="b2-gauge">
                <i class="zone z-stop" :style="{ left: 0, width: `${gauge.stopPct}%` }" />
                <i class="zone z-watch" :style="{ left: `${gauge.stopPct}%`, width: `${gauge.keepPct - gauge.stopPct}%` }" />
                <i class="zone z-keep" :style="{ left: `${gauge.keepPct}%`, width: `${100 - gauge.keepPct}%` }" />
                <i class="needle" :style="{ left: `${gauge.roiPct}%` }" />
              </div>
              <div class="b2-gauge-lbl">
                <span>0</span>
                <span>止损线 {{ fmtRoi(gauge.stop) }}</span>
                <span>目标线 {{ fmtRoi(gauge.keep) }}</span>
                <span>{{ fmtRoi(gauge.max) }}</span>
              </div>
            </template>
          </div>

          <div class="b2-sec" v-if="hasPrivOf(drawerPlan)">
            <div class="b2-sec-t">两层算账（首单 + 私域LTV）<span class="b2-lnk" style="margin-left:8px" @click="openPriv(drawerPlan)">编辑私域参数</span></div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">私域沉淀率</span><span class="b2-fv">{{ fmtPct(drawerPlan.privRate) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">沉淀客户数</span><span class="b2-fv">{{ privOrdersOf(drawerPlan).toFixed(1) }} 人</span></div>
              <div class="b2-frow"><span class="b2-fl">单客复购毛利</span><span class="b2-fv">{{ fmtMoney(drawerPlan.ltvGross) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">私域复购毛利</span><span class="b2-fv">{{ fmtMoney(privGrossOf(drawerPlan)) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">首单毛利ROI</span><span class="b2-fv" :class="roiClass(drawerPlan)">{{ fmtRoi(roiGrossOf(drawerPlan)) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">私域LTV ROI</span><span class="b2-fv" :style="{ color: roiLtvOf(drawerPlan) >= 1 ? '#00b42a' : '#f53f3f' }">{{ fmtRoi(roiLtvOf(drawerPlan)) }}</span></div>
              <div class="b2-frow full"><span class="b2-fl">两层盈亏</span><span class="b2-fv" :class="pnlLtvOf(drawerPlan) >= 0 ? 'pnl-pos' : 'pnl-neg'">{{ pnlLtvOf(drawerPlan) >= 0 ? '+' : '' }}{{ fmtMoney(pnlLtvOf(drawerPlan)) }}</span></div>
            </div>
            <div class="b2-calc" style="margin-top:10px">
              <div>私域复购毛利 = 成交单数 {{ drawerPlan.dealOrders }} × 沉淀率 {{ fmtPct(drawerPlan.privRate) }} × 单客复购毛利 {{ fmtMoney(drawerPlan.ltvGross) }} = {{ fmtMoney(privGrossOf(drawerPlan)) }}</div>
              <div>私域LTV ROI = (毛利额 {{ fmtMoney(grossOf(drawerPlan)) }} + 私域复购毛利 {{ fmtMoney(privGrossOf(drawerPlan)) }}) / 消耗 {{ fmtMoney(drawerPlan.spend) }} = {{ fmtRoi(roiLtvOf(drawerPlan)) }}</div>
              <div>两层盈亏 = 毛利额 + 私域复购毛利 − 消耗 = {{ pnlLtvOf(drawerPlan) >= 0 ? '+' : '' }}{{ fmtMoney(pnlLtvOf(drawerPlan)) }}</div>
            </div>
            <div class="b2-tip" style="margin-top:8px">首单常保本微亏，利润赚在私域复购；在停投策略开启「私域LTV计入判定」后，止损/目标线按两层口径判定。<span v-if="beeState.strategy.ltvJudge" class="b2-adv adv-keep" style="margin-left:6px">判定已按两层口径</span></div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">智能判定</div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
              <span class="b2-adv" :class="`adv-${advOf(drawerPlan).kind}`">{{ advOf(drawerPlan).label }}</span>
              <span v-if="advOf(drawerPlan).hot" class="b2-hot">{{ advOf(drawerPlan).hot }}</span>
            </div>
            <div class="b2-tip" style="margin-bottom:8px">{{ advOf(drawerPlan).reason }}</div>
            <div v-if="advOf(drawerPlan).lines.length" class="b2-calc">
              <div v-for="(l, i) in advOf(drawerPlan).lines" :key="i">{{ l }}</div>
            </div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">迭代动作</div>
            <div class="b2-iter">
              <span class="b2-lnk" title="前往素材数据页，按本商品搜索素材，换素材形式/切入角度赛马测试" @click="gotoMaterial(drawerPlan)">换素材 · 素材库</span>
              <span class="b2-lnk" title="前往投流推荐页，查看人群画像与候选商品，扩人群/换品" @click="gotoPick()">扩人群 · 投流推荐</span>
              <span class="b2-lnk" title="调整出价，冷启动学习期建议 ±10% 小步调价" @click="openBid(drawerPlan)">调出价</span>
              <span class="b2-lnk" title="创建新计划测试其它商品" @click="drawerId = null; openCreate()">换品 · 创建计划</span>
            </div>
            <div class="b2-tip" style="margin-top:8px">复盘迭代四动作：换素材 / 扩人群 / 调出价 / 换品；素材是最大杠杆，切入方向、卖点与社会热点最终都落在素材上。</div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">接口字段映射</div>
            <div class="b2-api">
              <div v-for="m in API_MAP" :key="m[1]" class="r"><span class="f">{{ m[0] }}</span><code>{{ m[1] }}</code></div>
            </div>
            <div class="b2-tip" style="margin-top:8px">数据来源：微信营销开放接口 · 视频号投放报表；毛利与盈亏按结算口径（已扣退款）核算。</div>
          </div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="openMargin(drawerPlan)">编辑毛利率</button>
          <button v-if="drawerPlan.status === '投放中'" type="button" class="b2-btn danger" @click="openStop(drawerPlan)">停投</button>
          <button v-else-if="drawerPlan.status === '已暂停'" type="button" class="b2-btn primary" @click="doResume(drawerPlan)">恢复投放</button>
          <button v-else type="button" class="b2-btn primary" @click="doRelaunch(drawerPlan)">计划复投</button>
        </div>
      </div>
    </template>

    <!-- 毛利率编辑 -->
    <div v-if="marginFor" class="b2-modal-mask" @click.self="marginFor = null">
      <div class="b2-modal">
        <div class="hd"><span class="tt">编辑毛利率 · {{ marginFor.goodsName }}</span><button type="button" class="x" @click="marginFor = null">×</button></div>
        <div class="bd">
          <div class="b2-fm">
            <span class="b2-fm-l">毛利率</span>
            <div class="b2-fm-v" style="display:flex;align-items:center;gap:8px">
              <input v-model.number="marginInput" type="number" class="b2-input" min="0.5" max="99" step="0.5" style="flex:1">
              <span style="color:#8b92a1">%</span>
            </div>
          </div>
          <div class="b2-tip">商品成本口径：毛利率 =（售价 − 成本）/ 售价。毛利额按结算成交（成交 − 退款）计算，保存后盈亏、毛利ROI 与智能建议立即重算。</div>
          <div v-if="marginPreview" class="b2-preview">
            <div class="pc"><div class="l">毛利额</div><div class="v">{{ fmtMoney(marginPreview.gross) }}</div></div>
            <div class="pc"><div class="l">盈亏</div><div class="v" :class="marginPreview.pnl >= 0 ? 'pnl-pos' : 'pnl-neg'">{{ marginPreview.pnl >= 0 ? '+' : '' }}{{ fmtMoney(marginPreview.pnl) }}</div></div>
            <div class="pc"><div class="l">毛利ROI</div><div class="v">{{ fmtRoi(marginPreview.roiG) }}</div></div>
            <div class="pc"><div class="l">保本ROI</div><div class="v">{{ fmtRoi(marginPreview.be) }}</div></div>
            <div class="pc"><div class="l">成交ROI</div><div class="v">{{ fmtRoi(roiDealOf(marginFor)) }}</div></div>
            <div class="pc"><div class="l">智能建议</div><div class="v"><span class="b2-adv" :class="`adv-${marginPreview.adv.kind}`">{{ marginPreview.adv.label }}</span></div></div>
          </div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="marginFor = null">取消</button>
          <button type="button" class="b2-btn primary" @click="saveMargin">保存</button>
        </div>
      </div>
    </div>

    <!-- 出价编辑（迭代动作·调出价） -->
    <div v-if="bidFor" class="b2-modal-mask" @click.self="bidFor = null">
      <div class="b2-modal">
        <div class="hd"><span class="tt">调整出价 · {{ bidFor.goodsName }}</span><button type="button" class="x" @click="bidFor = null">×</button></div>
        <div class="bd">
          <div class="b2-fm">
            <span class="b2-fm-l">出价</span>
            <div class="b2-fm-v" style="display:flex;align-items:center;gap:8px">
              <input v-model.number="bidInput" type="number" class="b2-input" min="0.1" step="0.1" style="flex:1">
              <span style="color:#8b92a1">{{ bidUnitOf(bidFor.target) }}</span>
            </div>
          </div>
          <div class="b2-tip">出价即目标转化成本（oCPM 智能出价）。调整只影响后续竞价起量，历史消耗与成交不变；冷启动学习期建议 ±10% 小步调价，避免重新进入学习期。</div>
          <div class="b2-preview">
            <div class="pc"><div class="l">当前出价</div><div class="v">{{ fmtMoney(bidFor.bid) }}</div></div>
            <div class="pc"><div class="l">实际转化成本</div><div class="v">{{ bidFor.dealOrders > 0 ? fmtMoney(convCostOf(bidFor)) : '—' }}</div></div>
            <div class="pc"><div class="l">单均毛利</div><div class="v">{{ bidFor.dealOrders > 0 ? fmtMoney(grossPerOrderOf(bidFor)) : '—' }}</div></div>
          </div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="bidFor = null">取消</button>
          <button type="button" class="b2-btn primary" @click="saveBid">保存</button>
        </div>
      </div>
    </div>

    <!-- 私域参数编辑（两层算账） -->
    <div v-if="privFor" class="b2-modal-mask" @click.self="privFor = null">
      <div class="b2-modal">
        <div class="hd"><span class="tt">编辑私域参数 · {{ privFor.goodsName }}</span><button type="button" class="x" @click="privFor = null">×</button></div>
        <div class="bd">
          <div class="b2-fm">
            <span class="b2-fm-l">私域沉淀率</span>
            <div class="b2-fm-v" style="display:flex;align-items:center;gap:8px">
              <input v-model.number="privRateInput" type="number" class="b2-input" min="0" max="100" step="5" style="flex:1">
              <span style="color:#8b92a1">%</span>
            </div>
          </div>
          <div class="b2-fm">
            <span class="b2-fm-l">单客复购毛利</span>
            <div class="b2-fm-v" style="display:flex;align-items:center;gap:8px">
              <input v-model.number="privLtvInput" type="number" class="b2-input" min="0" step="10" style="flex:1">
              <span style="color:#8b92a1">元</span>
            </div>
          </div>
          <div class="b2-tip">沉淀率＝成交单中加到企微的比例；单客复购毛利＝私域客户生命周期复购贡献的毛利。两层算账：首单常保本微亏，利润赚在私域复购。</div>
          <div v-if="privPreview" class="b2-preview">
            <div class="pc"><div class="l">私域复购毛利</div><div class="v">{{ fmtMoney(privPreview.privGross) }}</div></div>
            <div class="pc"><div class="l">私域LTV ROI</div><div class="v">{{ fmtRoi(privPreview.roiLtv) }}</div></div>
            <div class="pc"><div class="l">两层盈亏</div><div class="v" :class="privPreview.pnlLtv >= 0 ? 'pnl-pos' : 'pnl-neg'">{{ privPreview.pnlLtv >= 0 ? '+' : '' }}{{ fmtMoney(privPreview.pnlLtv) }}</div></div>
          </div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="privFor = null">取消</button>
          <button type="button" class="b2-btn primary" @click="savePriv">保存</button>
        </div>
      </div>
    </div>

    <!-- 停投确认 -->
    <div v-if="stopFor" class="b2-modal-mask" @click.self="stopFor = null">
      <div class="b2-modal">
        <div class="hd"><span class="tt">确认停投</span><button type="button" class="x" @click="stopFor = null">×</button></div>
        <div class="bd">
          <div class="b2-fm"><span class="b2-fm-l">计划</span><div class="b2-fm-v"><b>{{ stopFor.name }}</b></div></div>
          <div class="b2-fm"><span class="b2-fm-l">当前盈亏</span><div class="b2-fm-v"><span :class="pnlOf(stopFor) >= 0 ? 'pnl-pos' : 'pnl-neg'">{{ pnlOf(stopFor) >= 0 ? '+' : '' }}{{ fmtMoney(pnlOf(stopFor)) }}</span></div></div>
          <div class="b2-fm"><span class="b2-fm-l">判定依据</span><div class="b2-fm-v b2-tip">{{ advOf(stopFor).reason }}</div></div>
          <div class="b2-warn">停投后消耗立即冻结，历史数据保留，可随时恢复投放。</div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="stopFor = null">取消</button>
          <button type="button" class="b2-btn danger" @click="confirmStop">确认停投</button>
        </div>
      </div>
    </div>

    <!-- 一键智能停投 -->
    <div v-if="batchOpen" class="b2-modal-mask" @click.self="batchOpen = false">
      <div class="b2-modal">
        <div class="hd"><span class="tt">一键执行智能停投</span><button type="button" class="x" @click="batchOpen = false">×</button></div>
        <div class="bd">
          <div class="b2-tip" style="margin-bottom:10px">以下 {{ globalStopPlans.length }} 个计划命中当前策略止损条件（含预算撞线），确认后统一停投：</div>
          <div class="b2-aff">
            <div v-for="p in globalStopPlans" :key="p.id" class="b2-aff-row">
              <span class="nm">{{ p.name }}</span>
              <span class="rs" :title="advOf(p).reason">{{ advOf(p).reason }}</span>
              <span class="b2-adv adv-stop">止损</span>
            </div>
          </div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="batchOpen = false">取消</button>
          <button type="button" class="b2-btn danger" @click="confirmBatch">确认停投 {{ globalStopPlans.length }} 个</button>
        </div>
      </div>
    </div>

    <!-- 创建计划 -->
    <div v-if="createOpen" class="b2-modal-mask" @click.self="createOpen = false">
      <div class="b2-modal">
        <div class="hd"><span class="tt">创建计划</span><button type="button" class="x" @click="createOpen = false">×</button></div>
        <div class="bd">
          <div class="b2-fm"><span class="b2-fm-l">商品名称</span><div class="b2-fm-v"><input v-model="createForm.goodsName" class="b2-input" placeholder="如：保暖手套"></div></div>
          <div class="b2-fm"><span class="b2-fm-l">店铺</span><div class="b2-fm-v"><BubbleSelect class-name="sg-select" :value="createForm.store" :options="STORES" @change="(v: string) => (createForm.store = v)" /></div></div>
          <div class="b2-fm"><span class="b2-fm-l">投放目标</span><div class="b2-fm-v"><BubbleSelect class-name="sg-select" :value="createForm.target" :options="TARGETS" @change="(v: string) => (createForm.target = v)" /></div></div>
          <div class="b2-fm"><span class="b2-fm-l">投放号类型</span><div class="b2-fm-v"><BubbleSelect class-name="sg-select" :value="createForm.accType" :options="['视频号', '小店']" @change="(v: string) => (createForm.accType = v)" /></div></div>
          <div class="b2-fm"><span class="b2-fm-l">出价</span><div class="b2-fm-v" style="display:flex;align-items:center;gap:8px"><input v-model.number="createForm.bid" type="number" class="b2-input" min="0.1" step="0.1" style="flex:1"><span style="color:#8b92a1">{{ bidUnitOf(createForm.target) }}</span></div></div>
          <div class="b2-fm"><span class="b2-fm-l">投放预算</span><div class="b2-fm-v"><input v-model.number="createForm.budget" type="number" class="b2-input" min="1" step="10"></div></div>
          <div class="b2-fm"><span class="b2-fm-l">毛利率</span><div class="b2-fm-v" style="display:flex;align-items:center;gap:8px"><input v-model.number="createForm.marginPct" type="number" class="b2-input" min="0.5" max="99" step="0.5" style="flex:1"><span style="color:#8b92a1">%</span></div></div>
          <div class="b2-fm"><span class="b2-fm-l">计划包</span><div class="b2-fm-v"><BubbleSelect class-name="sg-select" :value="createForm.pkgName" :options="pkgOpts" @change="(v: string) => (createForm.pkgName = v)" /></div></div>
          <div class="b2-fm"><span class="b2-fm-l">转化链路</span><div class="b2-fm-v"><BubbleSelect class-name="sg-select" :value="createForm.convLink" :options="CONV_LINKS" @change="(v: string) => (createForm.convLink = v as ConvLink)" /></div></div>
          <template v-if="createForm.convLink === '企微私域'">
            <div class="b2-fm"><span class="b2-fm-l">私域沉淀率</span><div class="b2-fm-v" style="display:flex;align-items:center;gap:8px"><input v-model.number="createForm.privRate" type="number" class="b2-input" min="0" max="100" step="5" style="flex:1"><span style="color:#8b92a1">%</span></div></div>
            <div class="b2-fm"><span class="b2-fm-l">单客复购毛利</span><div class="b2-fm-v" style="display:flex;align-items:center;gap:8px"><input v-model.number="createForm.ltvGross" type="number" class="b2-input" min="0" step="10" style="flex:1"><span style="color:#8b92a1">元</span></div></div>
          </template>
          <div class="b2-tip">创建后计划进入「投放中」，消耗未达门槛前智能建议为「观察」；消耗达日预算将按自动关停规则止损。转化链路：小店商详＝直接卖货 / 直播间＝直播GMV / 企微私域＝私域获客赚复购（两层ROI）/ 小程序＝轻量转化。</div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="createOpen = false">取消</button>
          <button type="button" class="b2-btn primary" @click="saveCreate">创建</button>
        </div>
      </div>
    </div>
  </div>
</template>