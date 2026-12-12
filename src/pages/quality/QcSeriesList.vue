<script lang="ts">
import { DEFAULT_CUSTOM_RANGE, type DateRange, type RangeKey } from './qcCenterData';

export type SortKey =
  | 'orders' | 'refundRate' | 'afterSales' | 'chatRiskHits'
  | 'afterRate' | 'refundOrders'
  | 'chatTotal' | 'chatAnalyzed' | 'chatCoverage' | 'chatRisk' | 'chatRate'
  | 'reviewTotal' | 'reviewBad' | 'reviewRate'
  | 'score' | 'scoreQuality' | 'scoreLogistics' | 'scoreAfter' | 'scoreRefund' | 'scoreReview'
  | 'hitCount';

/** 区间条件字段键（SeriesFilter 中字符串数值字段子集）：复合列条件浮层输入绑定用 */
export type RangeField = { [K in keyof SeriesFilter]: string extends SeriesFilter[K] ? K : never }[keyof SeriesFilter];
export type CondMetric = { key: SortKey; label: string; min: RangeField; max: RangeField; pct?: boolean };

/** 系列评分复合列指标（总分＋五维子分，与行内展示同源）：排序＋区间条件共用 */
export const SCORE_SORT_METRICS: CondMetric[] = [
  { key: 'score', label: '系列评分', min: 'scoreMin', max: 'scoreMax' },
  { key: 'scoreQuality', label: '品质', min: 'scoreQualityMin', max: 'scoreQualityMax' },
  { key: 'scoreLogistics', label: '物流', min: 'scoreLogisticsMin', max: 'scoreLogisticsMax' },
  { key: 'scoreAfter', label: '售后', min: 'scoreAfterMin', max: 'scoreAfterMax' },
  { key: 'scoreRefund', label: '退款', min: 'scoreRefundMin', max: 'scoreRefundMax' },
  { key: 'scoreReview', label: '差评', min: 'scoreReviewMin', max: 'scoreReviewMax' },
];

/** 订单数据复合列指标（线上口径：订单总数/退款订单/售后单/退款率/售后率）；率类区间单位 % */
export const ORDER_SORT_METRICS: CondMetric[] = [
  { key: 'orders', label: '订单总数', min: 'ordersMin', max: 'ordersMax' },
  { key: 'refundOrders', label: '退款订单', min: 'refundOrdersMin', max: 'refundOrdersMax' },
  { key: 'afterSales', label: '售后单', min: 'afterSalesMin', max: 'afterSalesMax' },
  { key: 'refundRate', label: '退款率', min: 'rateMin', max: 'rateMax', pct: true },
  { key: 'afterRate', label: '售后率', min: 'asMin', max: 'asMax', pct: true },
];

/** 聊天数据复合列指标；覆盖率/风险率区间单位 % */
export const CHAT_SORT_METRICS: CondMetric[] = [
  { key: 'chatTotal', label: '会话总数', min: 'chatTotalMin', max: 'chatTotalMax' },
  { key: 'chatAnalyzed', label: '已分析会话', min: 'chatAnalyzedMin', max: 'chatAnalyzedMax' },
  { key: 'chatCoverage', label: '分析覆盖率', min: 'chatCoverageMin', max: 'chatCoverageMax', pct: true },
  { key: 'chatRisk', label: '风险会话', min: 'chatRiskMin', max: 'chatRiskMax' },
  { key: 'chatRate', label: '风险率', min: 'crMin', max: 'crMax', pct: true },
];

/** 评价数据复合列指标；差评占比区间单位 % */
export const REVIEW_SORT_METRICS: CondMetric[] = [
  { key: 'reviewTotal', label: '评价数', min: 'reviewTotalMin', max: 'reviewTotalMax' },
  { key: 'reviewBad', label: '差评数', min: 'reviewBadMin', max: 'reviewBadMax' },
  { key: 'reviewRate', label: '差评占比', min: 'reviewRateMin', max: 'reviewRateMax', pct: true },
];

/** 系列编码列表筛选条件（草稿/生效分离，与任务中心等模块交互一致）；标签四维与品控 2.0 编码标签同源 */
export type SeriesFilter = {
  q: string;
  platform: string;
  type: string;
  /** 问题类型小类（穿梭框下钻）：null = 大类口径 */
  sub: string | null;
  dept: string;
  duty: string;
  range: RangeKey;
  custom: DateRange;
  /** 标签级联多选：一级大类名 / 二级标签名混选，并集语义；空 = 不限 */
  tags: string[];
  tagHealth: string;
  tagJudge: string;
  /** 线上壳：组别 / 运维人员归属筛选 */
  group: string;
  operator: string;
  /** 线上壳：问题编码状态筛选（全部 / 有问题编码 / 无问题编码） */
  pcode: string;
  /** 线上壳：问题来源（全部来源 / 客服打标 / 系统稽查）＝问题小类的标记来源 */
  psrc: string;
  /** 线上壳：优化任务状态筛选（全部 / 优化中 / 已结束 / 无优化任务），口径同首列标签 */
  opt: string;
  /** 线上壳：是否优化过（全部 / 优化过 / 未优化过）＝旗下任一商品有优化任务或历史优化周期 */
  ever: string;
  /** 线上壳：数值区间（空串 = 不限），订单量/退款率(%)/售后率(%)/风险率(%) */
  ordersMin: string;
  ordersMax: string;
  rateMin: string;
  rateMax: string;
  asMin: string;
  asMax: string;
  crMin: string;
  crMax: string;
  /** 线上壳：复合列条件浮层区间（空串 = 不限）；率/占比/覆盖率单位 %，评分单位分 */
  refundOrdersMin: string;
  refundOrdersMax: string;
  afterSalesMin: string;
  afterSalesMax: string;
  chatTotalMin: string;
  chatTotalMax: string;
  chatAnalyzedMin: string;
  chatAnalyzedMax: string;
  chatCoverageMin: string;
  chatCoverageMax: string;
  chatRiskMin: string;
  chatRiskMax: string;
  reviewTotalMin: string;
  reviewTotalMax: string;
  reviewBadMin: string;
  reviewBadMax: string;
  reviewRateMin: string;
  reviewRateMax: string;
  scoreMin: string;
  scoreMax: string;
  scoreQualityMin: string;
  scoreQualityMax: string;
  scoreLogisticsMin: string;
  scoreLogisticsMax: string;
  scoreAfterMin: string;
  scoreAfterMax: string;
  scoreRefundMin: string;
  scoreRefundMax: string;
  scoreReviewMin: string;
  scoreReviewMax: string;
};

export const DEFAULT_SERIES_FILTER: SeriesFilter = {
  q: '',
  platform: '全部平台',
  type: '全部类型',
  sub: null,
  dept: '全部部门',
  duty: '全部部门',
  range: 'custom',
  custom: DEFAULT_CUSTOM_RANGE,
  tags: [],
  tagHealth: '全部等级',
  tagJudge: '全部方式',
  group: '全部组别',
  operator: '全部运维',
  pcode: '全部',
  psrc: '全部来源',
  opt: '全部',
  ever: '全部',
  ordersMin: '',
  ordersMax: '',
  rateMin: '',
  rateMax: '',
  asMin: '',
  asMax: '',
  crMin: '',
  crMax: '',
  refundOrdersMin: '',
  refundOrdersMax: '',
  afterSalesMin: '',
  afterSalesMax: '',
  chatTotalMin: '',
  chatTotalMax: '',
  chatAnalyzedMin: '',
  chatAnalyzedMax: '',
  chatCoverageMin: '',
  chatCoverageMax: '',
  chatRiskMin: '',
  chatRiskMax: '',
  reviewTotalMin: '',
  reviewTotalMax: '',
  reviewBadMin: '',
  reviewBadMax: '',
  reviewRateMin: '',
  reviewRateMax: '',
  scoreMin: '',
  scoreMax: '',
  scoreQualityMin: '',
  scoreQualityMax: '',
  scoreLogisticsMin: '',
  scoreLogisticsMax: '',
  scoreAfterMin: '',
  scoreAfterMax: '',
  scoreRefundMin: '',
  scoreRefundMax: '',
  scoreReviewMin: '',
  scoreReviewMax: '',
};
</script>

<script setup lang="ts">
/* ---------- 系列编码列表 ---------- */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  PROBLEM_DEPT,
  QC_DEPTS,
  QC_PLATFORMS,
  QC_PROBLEM_TYPES,
  defaultDutyDept,
  type QcCenterCode,
  type QcCenterSeries,
} from './qcCenterData';
import { JUDGE_LABEL, QC2_CATS, qc2Labels } from '../quality2/qc2Data';
import { pushToast } from '../../components/toast';
import type { Platform, PlatformStat } from './data';
import BubbleSelect from '../../components/BubbleSelect.vue';
import CascadeSelect from '../../components/CascadeSelect.vue';
import SortTh from '../../components/SortTh.vue';
import QcDateRangePicker from './QcDateRangePicker.vue';
import QcGroupShuttle from './QcGroupShuttle.vue';
import QcTypeShuttle from './QcTypeShuttle.vue';
import QcSeriesRow from './QcSeriesRow.vue';

const props = defineProps<{
  series: QcCenterSeries[];
  /** 模拟接口请求中：查询钮禁用＋表体降透明 */
  loading?: boolean;
  /** null = 未排序（数据默认顺序） */
  sortKey: SortKey | null;
  sortDesc: boolean;
  onToggleSort: (key: SortKey) => void;
  onSetSort: (key: SortKey, desc: boolean) => void;
  /** 复合列气泡清除排序：恢复默认顺序 */
  onClearSort: () => void;
  draft: SeriesFilter;
  /** 已生效筛选：复合列头区间计数徽章口径 */
  applied: SeriesFilter;
  onDraft: (patch: Partial<SeriesFilter>) => void;
  onQuery: () => void;
  onReset: () => void;
  onDetail: (s: QcCenterSeries) => void;
  onChat: (codes: QcCenterCode[], platforms: Platform[], platform: Platform) => void;
  onTrend: (s: QcCenterSeries) => void;
  onTrendStat: (stat: PlatformStat, label: string, seriesCode: string) => void;
  dutyMap: Record<string, string>;
  onDuty: (code: string, dept: string | null) => void;
  /** 品控-线上壳：无标签筛选/标签列，列序对齐线上，启用分页 */
  online?: boolean;
  /** 品控-线上：已生效的问题涉及部门；命中类型/部门列按该部门收敛展示 */
  scopeDept?: string;
  /** 命中类型标签点击：打开详情抽屉并选中该类型 */
  onPickType?: (s: QcCenterSeries, type: string) => void;
  /** 问题涉及部门标签点击：打开详情抽屉并选中该部门关联的全部问题类型 */
  onPickDept?: (s: QcCenterSeries, dept: string) => void;
  /** 品控-线上：操作列「关联ID」点击，按系列下商品编码跳店铺商品列表查询 */
  onCodes?: (codes: string[]) => void;
  /** 品控-线上：系列级「关联ID」点击，代入店铺商品「系列编码」查询条件 */
  onSeriesJump?: (name: string) => void;
  /** 品控-线上：操作列「优化任务」点击，按该系列发起编码优化待办 */
  onOpt?: (s: QcCenterSeries) => void;
  /** 品控-线上：操作列「查看优化任务」点击（优化中行），打开关联待办详情抽屉 */
  onViewOpt?: (s: QcCenterSeries) => void;
}>();

const expanded = ref<Set<string>>(new Set());
const toggle = (key: string) => {
  const next = new Set(expanded.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expanded.value = next;
};

const sortState = (key: SortKey | null): 'none' | 'desc' | 'asc' =>
  !key || props.sortKey !== key ? 'none' : props.sortDesc ? 'desc' : 'asc';

/* 复合列当前排序指标：未排序或排序键不属于本列时为 null（列头图标灰双箭、气泡无选中项） */
const scoreMetric = computed<SortKey | null>(() => {
  const k = props.sortKey;
  return k && SCORE_SORT_METRICS.some((m) => m.key === k) ? k : null;
});
const orderMetric = computed<SortKey | null>(() => {
  const k = props.sortKey;
  return k && ORDER_SORT_METRICS.some((m) => m.key === k) ? k : null;
});
const chatMetric = computed<SortKey | null>(() => {
  const k = props.sortKey;
  return k && CHAT_SORT_METRICS.some((m) => m.key === k) ? k : null;
});
const reviewMetric = computed<SortKey | null>(() => {
  const k = props.sortKey;
  return k && REVIEW_SORT_METRICS.some((m) => m.key === k) ? k : null;
});
/* 复合列头点击出指标气泡：再点列头或点外部收起，选定后隐藏；同指标再选＝切换升降序 */
const openPick = ref<'score' | 'order' | 'chat' | 'review' | null>(null);
const onPickDoc = (e: MouseEvent) => {
  if (openPick.value && !(e.target as Element).closest('.qc-pick-th')) openPick.value = null;
};
onMounted(() => document.addEventListener('mousedown', onPickDoc));
onBeforeUnmount(() => document.removeEventListener('mousedown', onPickDoc));
/* 操作列右固定：左投影仅在「可横滚且未到右端」时亮起；滚动/resize/数据变化后重算 */
const bodyRef = ref<HTMLElement | null>(null);
const opFloat = ref(false);
const syncOpFloat = () => {
  const el = bodyRef.value;
  opFloat.value = !!el && el.scrollWidth > el.clientWidth + 1 && el.scrollLeft < el.scrollWidth - el.clientWidth - 1;
};
onMounted(() => {
  bodyRef.value?.addEventListener('scroll', syncOpFloat);
  window.addEventListener('resize', syncOpFloat);
  syncOpFloat();
});
onBeforeUnmount(() => {
  bodyRef.value?.removeEventListener('scroll', syncOpFloat);
  window.removeEventListener('resize', syncOpFloat);
});
watch(() => props.series, () => nextTick(syncOpFloat));
/* 气泡内升降序分段：对本列当前指标直接指定方向；再点已选中方向＝清除排序恢复默认顺序；条件浮层内点排序不收起 */
const onPickDir = (k: SortKey, desc: boolean) => {
  if (props.sortKey === k && props.sortDesc === desc) props.onClearSort();
  else props.onSetSort(k, desc);
};

/* 复合列查询条件浮层（图二样式）：区间输入走草稿，应用区间＝提交查询并收起；清除区间＝清空本列区间并立即提交 */
const COND_COLS = { score: SCORE_SORT_METRICS, order: ORDER_SORT_METRICS, chat: CHAT_SORT_METRICS, review: REVIEW_SORT_METRICS };
type CondCol = keyof typeof COND_COLS;
const colRangeActive = (c: CondCol, f: SeriesFilter) => COND_COLS[c].some((m) => f[m.min] !== '' || f[m.max] !== '');
const condBadge = (c: CondCol) => COND_COLS[c].filter((m) => props.applied[m.min] !== '' || props.applied[m.max] !== '').length;
const onCondInput = (m: CondMetric, field: 'min' | 'max', v: string) => props.onDraft({ [m[field]]: v } as Partial<SeriesFilter>);
const applyCond = () => { props.onQuery(); openPick.value = null; };
const clearCond = (c: CondCol) => {
  const patch: Partial<SeriesFilter> = {};
  for (const m of COND_COLS[c]) { patch[m.min] = ''; patch[m.max] = ''; }
  props.onDraft(patch);
  props.onQuery();
};

/* 问题涉及部门联动（线上壳）：问题类型穿梭左列仅列该部门负责类型，行命中类型/部门列按该部门收敛 */
const typesOfDept = (d: string) => QC_PROBLEM_TYPES.filter((t) => PROBLEM_DEPT[t] === d);
const typeOptions = computed(() => (!props.online || props.draft.dept === '全部部门'
  ? QC_PROBLEM_TYPES
  : typesOfDept(props.draft.dept)));
const onDeptChange = (v: string) => {
  const stale = props.online && v !== '全部部门' && props.draft.type !== '全部类型' && !typesOfDept(v).includes(props.draft.type);
  props.onDraft(stale ? { dept: v, type: '全部类型', sub: null } : { dept: v });
};
const rowScope = computed(() => (props.online && props.scopeDept && props.scopeDept !== '全部部门' ? props.scopeDept : undefined));

/* 标签级联多选选项：一级 = 大类（可勾选），二级 = 启用中标签（可单独勾选） */
const tagGroups = computed(() => QC2_CATS.map((cat) => ({
  name: cat,
  children: qc2Labels.value.filter((l) => l.enabled && l.cat === cat).map((l) => l.name),
})).filter((g) => g.children.length > 0));

/* 分页（仅线上壳）：项目统一 ib-pagination 模式，页码窗 = 首页窗/居中窗 + 省略号 + 末页 */
const page = ref(1);
const pageSize = ref(20);
const jumpVal = ref('1');
const pageCount = computed(() => Math.max(1, Math.ceil(props.series.length / pageSize.value)));
const rows = computed(() => (props.online
  ? props.series.slice((page.value - 1) * pageSize.value, page.value * pageSize.value)
  : props.series));
const pageList = computed((): (number | 'gap')[] => {
  const total = pageCount.value;
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const cur = page.value;
  if (cur <= 6) return [1, 2, 3, 4, 5, 6, 'gap', total];
  if (cur >= total - 5) return [1, 'gap', total - 5, total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'gap', cur - 1, cur, cur + 1, 'gap', total];
});
const onPageSize = (v: string) => { pageSize.value = parseInt(v, 10) || 20; page.value = 1; };
const onJump = () => {
  const n = parseInt(jumpVal.value, 10);
  if (!Number.isNaN(n)) page.value = Math.min(Math.max(1, n), pageCount.value);
  jumpVal.value = String(page.value);
};
watch([() => props.series, () => props.online], () => { page.value = 1; jumpVal.value = '1'; });
watch(page, (v) => { jumpVal.value = String(v); });
</script>

<template>
  <div class="qc-head">
    <div class="qc-title">
      监控列表
    </div>
  </div>
  <div class="sg-filter">
    <div class="sg-grid">
      <div class="sg-field">
        <label>搜索</label>
        <span class="sg-inputwrap">
          <input
            class="sg-input"
            placeholder="请输入店铺 / 系列编码 / 商品编码"
            :value="draft.q"
            @input="props.onDraft({ q: ($event.target as HTMLInputElement).value })"
          >
          <button v-if="draft.q" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ q: '' }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div class="sg-field">
        <label>平台</label>
        <BubbleSelect class-name="sg-select" clearable :value="draft.platform" :options="['全部平台', ...QC_PLATFORMS]" @change="(v: string) => props.onDraft({ platform: v })" @clear="props.onQuery()" />
      </div>
      <div v-if="!online" class="sg-field">
        <label>标签</label>
        <span class="sg-inputwrap">
          <CascadeSelect
            class-name="sg-select"
            multiple
            searchable
            :groups="tagGroups"
            :values="draft.tags"
            all-label="全部标签"
            @multi-change="(v: string[]) => props.onDraft({ tags: v })"
          />
          <button v-if="draft.tags.length" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ tags: [] }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div v-if="!online" class="sg-field">
        <label>健康等级</label>
        <BubbleSelect class-name="sg-select" clearable :value="draft.tagHealth" :options="['全部等级', 'A', 'B', 'C', 'D']" @change="(v: string) => props.onDraft({ tagHealth: v })" @clear="props.onQuery()" />
      </div>
      <div v-if="!online" class="sg-field">
        <label>判定方式</label>
        <BubbleSelect class-name="sg-select" clearable :value="draft.tagJudge" :options="['全部方式', JUDGE_LABEL.rule, JUDGE_LABEL.ai]" @change="(v: string) => props.onDraft({ tagJudge: v })" @clear="props.onQuery()" />
      </div>
      <div class="sg-field">
        <label>问题类型</label>
        <span class="sg-inputwrap">
          <QcTypeShuttle
            class-name="sg-select"
            :ptype="draft.type === '全部类型' ? null : draft.type"
            :sub="draft.sub"
            :types="typeOptions"
            @change="(t: string | null, s: string | null) => props.onDraft({ type: t ?? '全部类型', sub: s })"
          />
          <button v-if="draft.type !== '全部类型' || draft.sub" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ type: '全部类型', sub: null }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div class="sg-field">
        <label>问题涉及部门</label>
        <BubbleSelect class-name="sg-select" clearable :value="draft.dept" :options="['全部部门', ...QC_DEPTS]" @change="onDeptChange" @clear="props.onQuery()" />
      </div>
      <div class="sg-field">
        <label>责任部门</label>
        <BubbleSelect class-name="sg-select" clearable :value="draft.duty" :options="['全部部门', ...QC_DEPTS]" @change="(v: string) => props.onDraft({ duty: v })" @clear="props.onQuery()" />
      </div>
      <div v-if="online" class="sg-field">
        <label>组别 / 运维人员</label>
        <span class="sg-inputwrap">
          <QcGroupShuttle
            class-name="sg-select"
            :group="draft.group"
            :operator="draft.operator"
            @change="(g: string, o: string) => props.onDraft({ group: g, operator: o })"
          />
          <button v-if="draft.group !== '全部组别' || draft.operator !== '全部运维'" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ group: '全部组别', operator: '全部运维' }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div v-if="online" class="sg-field">
        <label>订单量</label>
        <span class="sg-inputwrap">
          <span class="qc-numpair">
            <input class="sg-input" placeholder="最小" :value="draft.ordersMin" @input="props.onDraft({ ordersMin: ($event.target as HTMLInputElement).value })">
            <i>~</i>
            <input class="sg-input" placeholder="最大" :value="draft.ordersMax" @input="props.onDraft({ ordersMax: ($event.target as HTMLInputElement).value })">
          </span>
          <button v-if="draft.ordersMin || draft.ordersMax" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ ordersMin: '', ordersMax: '' }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div v-if="online" class="sg-field">
        <label>退款率（%）</label>
        <span class="sg-inputwrap">
          <span class="qc-numpair">
            <input class="sg-input" placeholder="最小" :value="draft.rateMin" @input="props.onDraft({ rateMin: ($event.target as HTMLInputElement).value })">
            <i>~</i>
            <input class="sg-input" placeholder="最大" :value="draft.rateMax" @input="props.onDraft({ rateMax: ($event.target as HTMLInputElement).value })">
          </span>
          <button v-if="draft.rateMin || draft.rateMax" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ rateMin: '', rateMax: '' }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div v-if="online" class="sg-field">
        <label>售后率（%）</label>
        <span class="sg-inputwrap">
          <span class="qc-numpair">
            <input class="sg-input" placeholder="最小" :value="draft.asMin" @input="props.onDraft({ asMin: ($event.target as HTMLInputElement).value })">
            <i>~</i>
            <input class="sg-input" placeholder="最大" :value="draft.asMax" @input="props.onDraft({ asMax: ($event.target as HTMLInputElement).value })">
          </span>
          <button v-if="draft.asMin || draft.asMax" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ asMin: '', asMax: '' }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div v-if="online" class="sg-field">
        <label>风险率（%）</label>
        <span class="sg-inputwrap">
          <span class="qc-numpair">
            <input class="sg-input" placeholder="最小" :value="draft.crMin" @input="props.onDraft({ crMin: ($event.target as HTMLInputElement).value })">
            <i>~</i>
            <input class="sg-input" placeholder="最大" :value="draft.crMax" @input="props.onDraft({ crMax: ($event.target as HTMLInputElement).value })">
          </span>
          <button v-if="draft.crMin || draft.crMax" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ crMin: '', crMax: '' }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div class="sg-field">
        <label>日期区间</label>
        <span class="sg-inputwrap">
          <QcDateRangePicker :custom="draft.custom" :on-change="(d) => props.onDraft({ custom: d })" />
          <button v-if="draft.custom.start !== DEFAULT_CUSTOM_RANGE.start || draft.custom.end !== DEFAULT_CUSTOM_RANGE.end" type="button" class="sg-clear" title="清除" @click="(props.onDraft({ custom: DEFAULT_CUSTOM_RANGE }), props.onQuery())">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div v-if="online" class="sg-field">
        <label>问题编码</label>
        <BubbleSelect class-name="sg-select" clearable :value="draft.pcode" :options="['全部', '有问题编码', '无问题编码']" @change="(v: string) => props.onDraft({ pcode: v })" @clear="props.onQuery()" />
      </div>
      <div v-if="online" class="sg-field">
        <label>问题来源</label>
        <BubbleSelect class-name="sg-select" :value="draft.psrc" :options="['全部来源', '客服打标', '系统稽查']" @change="(v: string) => props.onDraft({ psrc: v })" />
      </div>
      <div v-if="online" class="sg-field">
        <label>优化任务</label>
        <BubbleSelect class-name="sg-select" :value="draft.opt" :options="['全部', '优化中', '已结束', '无优化任务']" @change="(v: string) => props.onDraft({ opt: v })" />
      </div>
      <div v-if="online" class="sg-field">
        <label>是否优化过</label>
        <BubbleSelect class-name="sg-select" :value="draft.ever" :options="['全部', '优化过', '未优化过']" @change="(v: string) => props.onDraft({ ever: v })" />
      </div>
      <div class="sg-field-actions" :class="{ 'sg-acts-wide': online }">
        <button v-if="online" class="sg-btn" @click="pushToast('已下载导入模板，上传后自动解析')">
          导入
        </button>
        <button v-if="online" class="sg-btn" @click="pushToast(`已导出 ${props.series.length} 条系列数据`)">
          导出
        </button>
        <button class="sg-btn" @click="props.onReset">
          重置
        </button>
        <button class="sg-btn primary" :disabled="props.loading" @click="props.onQuery">
          查询
        </button>
      </div>
    </div>
  </div>
  <div ref="bodyRef" class="qc-body">
    <table class="table qc-wide" :class="{ 'is-loading': props.loading, 'qc-online-wide': online, 'qc-op-float': online && opFloat }">
      <thead>
        <tr>
          <th style="width: 40px" />
          <th style="width: 140px">系列编码</th>
          <template v-if="online">
            <SortTh class="qc-pick-th" :class="{ open: openPick === 'score' }" single label="系列评分" width="160px" :state="sortState(scoreMetric)" @sort="openPick = openPick === 'score' ? null : 'score'">
              <i v-if="condBadge('score')" class="qc-cond-badge">{{ condBadge('score') }}</i>
              <span v-if="openPick === 'score'" class="qc-cond-menu" @click.stop>
                <span v-for="m in SCORE_SORT_METRICS" :key="m.key" class="qc-cond-row">
                  <i class="qc-cond-lb">{{ m.label }}</i>
                  <span class="qc-cond-range">
                    <input class="qc-cond-input" placeholder="最小" :value="draft[m.min]" @input="onCondInput(m, 'min', ($event.target as HTMLInputElement).value)">
                    <i>~</i>
                    <input class="qc-cond-input" placeholder="最大" :value="draft[m.max]" @input="onCondInput(m, 'max', ($event.target as HTMLInputElement).value)">
                  </span>
                  <span class="qc-sort-pick-dir">
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'asc' }" @click="onPickDir(m.key, false)">升序</span>
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'desc' }" @click="onPickDir(m.key, true)">降序</span>
                  </span>
                </span>
                <span class="qc-cond-foot">
                  <span v-if="colRangeActive('score', draft)" class="qc-cond-clear" @click="clearCond('score')">清除区间</span>
                  <span class="qc-cond-apply" @click="applyCond">应用区间</span>
                </span>
              </span>
            </SortTh>
            <SortTh class="qc-pick-th" :class="{ open: openPick === 'order' }" single label="订单数据" width="190px" :state="sortState(orderMetric)" @sort="openPick = openPick === 'order' ? null : 'order'">
              <i v-if="condBadge('order')" class="qc-cond-badge">{{ condBadge('order') }}</i>
              <span v-if="openPick === 'order'" class="qc-cond-menu" @click.stop>
                <span v-for="m in ORDER_SORT_METRICS" :key="m.key" class="qc-cond-row">
                  <i class="qc-cond-lb">{{ m.label }}</i>
                  <span class="qc-cond-range">
                    <input class="qc-cond-input" placeholder="最小" :value="draft[m.min]" @input="onCondInput(m, 'min', ($event.target as HTMLInputElement).value)">
                    <i>~</i>
                    <input class="qc-cond-input" placeholder="最大" :value="draft[m.max]" @input="onCondInput(m, 'max', ($event.target as HTMLInputElement).value)">
                  </span>
                  <span class="qc-sort-pick-dir">
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'asc' }" @click="onPickDir(m.key, false)">升序</span>
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'desc' }" @click="onPickDir(m.key, true)">降序</span>
                  </span>
                </span>
                <span class="qc-cond-foot">
                  <span v-if="colRangeActive('order', draft)" class="qc-cond-clear" @click="clearCond('order')">清除区间</span>
                  <span class="qc-cond-apply" @click="applyCond">应用区间</span>
                </span>
              </span>
            </SortTh>
          </template>
          <template v-else>
            <SortTh label="订单量" width="110px" :state="sortState('orders')" @sort="props.onToggleSort('orders')" />
            <SortTh label="退款率" width="90px" :state="sortState('refundRate')" @sort="props.onToggleSort('refundRate')" />
            <SortTh label="售后单" width="90px" :state="sortState('afterSales')" @sort="props.onToggleSort('afterSales')" />
          </template>
          <SortTh v-if="online" class="qc-pick-th" :class="{ open: openPick === 'chat' }" single label="聊天数据" width="210px" :state="sortState(chatMetric)" @sort="openPick = openPick === 'chat' ? null : 'chat'">
            <i v-if="condBadge('chat')" class="qc-cond-badge">{{ condBadge('chat') }}</i>
            <span v-if="openPick === 'chat'" class="qc-cond-menu" @click.stop>
              <span v-for="m in CHAT_SORT_METRICS" :key="m.key" class="qc-cond-row">
                <i class="qc-cond-lb">{{ m.label }}</i>
                <span class="qc-cond-range">
                  <input class="qc-cond-input" placeholder="最小" :value="draft[m.min]" @input="onCondInput(m, 'min', ($event.target as HTMLInputElement).value)">
                  <i>~</i>
                  <input class="qc-cond-input" placeholder="最大" :value="draft[m.max]" @input="onCondInput(m, 'max', ($event.target as HTMLInputElement).value)">
                </span>
                <span class="qc-sort-pick-dir">
                  <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'asc' }" @click="onPickDir(m.key, false)">升序</span>
                  <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'desc' }" @click="onPickDir(m.key, true)">降序</span>
                </span>
              </span>
              <span class="qc-cond-foot">
                <span v-if="colRangeActive('chat', draft)" class="qc-cond-clear" @click="clearCond('chat')">清除区间</span>
                <span class="qc-cond-apply" @click="applyCond">应用区间</span>
              </span>
            </span>
          </SortTh>
          <template v-else>
            <SortTh label="聊天风险" width="90px" :state="sortState('chatRiskHits')" @sort="props.onToggleSort('chatRiskHits')" />
            <th style="width: 110px">聊天风险率</th>
          </template>
          <SortTh v-if="online" class="qc-pick-th" :class="{ open: openPick === 'review' }" single label="评价数据" width="150px" :state="sortState(reviewMetric)" @sort="openPick = openPick === 'review' ? null : 'review'">
            <i v-if="condBadge('review')" class="qc-cond-badge">{{ condBadge('review') }}</i>
            <span v-if="openPick === 'review'" class="qc-cond-menu" @click.stop>
              <span v-for="m in REVIEW_SORT_METRICS" :key="m.key" class="qc-cond-row">
                <i class="qc-cond-lb">{{ m.label }}</i>
                <span class="qc-cond-range">
                  <input class="qc-cond-input" placeholder="最小" :value="draft[m.min]" @input="onCondInput(m, 'min', ($event.target as HTMLInputElement).value)">
                  <i>~</i>
                  <input class="qc-cond-input" placeholder="最大" :value="draft[m.max]" @input="onCondInput(m, 'max', ($event.target as HTMLInputElement).value)">
                </span>
                <span class="qc-sort-pick-dir">
                  <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'asc' }" @click="onPickDir(m.key, false)">升序</span>
                  <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'desc' }" @click="onPickDir(m.key, true)">降序</span>
                </span>
              </span>
              <span class="qc-cond-foot">
                <span v-if="colRangeActive('review', draft)" class="qc-cond-clear" @click="clearCond('review')">清除区间</span>
                <span class="qc-cond-apply" @click="applyCond">应用区间</span>
              </span>
            </span>
          </SortTh>
          <th style="width: 230px">上架平台</th>
          <!-- 线上壳命中问题类型可排序：数量＝当前问题来源下各行芯片计数合计（客服打标态即客服打标数量） -->
          <SortTh v-if="online" label="命中问题类型" width="240px" :state="sortState('hitCount')" @sort="props.onToggleSort('hitCount')" />
          <th v-else>命中问题类型</th>
          <th v-if="!online" style="width: 90px">健康等级</th>
          <th v-if="!online" style="width: 180px">命中标签</th>
          <th style="width: 260px">问题涉及部门</th>
          <th v-if="online" style="width: 100px">运维归属</th>
          <th class="qc-op-sticky" style="width: 120px">操作</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="s in rows" :key="s.seriesCode">
          <QcSeriesRow
            :series="s"
            :open="expanded.has(s.seriesCode)"
            :on-toggle="() => toggle(s.seriesCode)"
            :on-detail="() => props.onDetail(s)"
            :on-chat="(codes, platforms, platform) => props.onChat(codes, platforms, platform)"
            :on-trend="() => props.onTrend(s)"
            :on-trend-stat="props.onTrendStat"
            :duty="dutyMap[s.seriesCode] ?? defaultDutyDept(s)"
            :has-override="!!dutyMap[s.seriesCode]"
            :on-duty="props.onDuty"
            :online="online"
            :scope-dept="rowScope"
            :on-pick-type="(t: string) => props.onPickType?.(s, t)"
            :on-pick-dept="(d: string) => props.onPickDept?.(s, d)"
            :on-codes="props.onCodes"
            :on-series-jump="props.onSeriesJump"
            :on-opt="props.onOpt ? () => props.onOpt?.(s) : undefined"
            :on-view-opt="props.onViewOpt ? () => props.onViewOpt?.(s) : undefined"
          />
        </template>
        <tr v-if="rows.length === 0 && !props.loading">
          <td :colspan="online ? 11 : 13" style="text-align: center; color: var(--text-4); padding: 40px 0">无匹配系列</td>
        </tr>
      </tbody>
    </table>
  </div>
  <div v-if="online && pageCount > 1" class="ib-pagination">
    <div class="ib-pageinfo">共 {{ series.length }} 条</div>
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
</template>
