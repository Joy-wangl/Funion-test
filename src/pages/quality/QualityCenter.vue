<script setup lang="ts">
/* =========================================================
   品控中心 v3
   1. 问题类型看板：数据总览 · 问题类型占比 · 问题趋势（今日/近7天/自定义）
   2. 系列编码列表：复刻品控管理系列维度 · 展开各平台数据 · 命中问题类型列
   ========================================================= */
import { computed, onMounted, ref, watch } from 'vue';
import {
  QC_CENTER_SERIES,
  PROBLEM_DEPT,
  QC_PROBLEM_TYPES,
  applySeriesView,
  defaultDutyDept,
  deptsOfTypes,
  seriesHasProblemCode,
  type QcCenterCode,
  type QcCenterSeries,
  type ScopeTotals,
} from './qcCenterData';
import { CHAT_SESSIONS, SHOP_NAME, sessionsOf, type ChatHit, type ChatSession, type Platform, type PlatformStat } from './data';
import { codesMatchTagFilter } from '../quality2/qc2Data';
import { onlineSeries, onlineSeriesOfCode, onlineSessionsOf, onlineOwnerOf, onlineChatBrief, onlineReviewBrief, onlineScoreOf, onlineRefundOrders, patchOnlineSession, seriesProblemCodes, seriesOptOf, seriesOptEverOf, shopOptOf, codeCsHits, isHitCanceled, afterJumpSeed, reviewJumpSeed, shopGoodsJumpSeed, shopImpactJumpSeed, type AfterJump, type ShopGood, type OnlineShop } from './qcOnlineData';
import { QC_TODOS, todoFromDraft } from './qcTodoData';
import { qcGet } from './qcApi';
import QcDashboard from './QcDashboard.vue';
import QcSeriesList, { DEFAULT_SERIES_FILTER, type SeriesFilter, type SortKey } from './QcSeriesList.vue';
import QcSeriesDrawer from './QcSeriesDrawer.vue';
import Qc2Dashboard from '../quality2/Qc2Dashboard.vue';
import Qc2Config from '../quality2/Qc2Config.vue';
import QcChatModal from './QcChatModal.vue';
import QcTrendModal from './QcTrendModal.vue';
import QcAfterSales from './QcAfterSales.vue';
import QcAfterOrdersDrawer from './QcAfterOrdersDrawer.vue';
import QcProblemDef from './QcProblemDef.vue';
import QcShopList from './QcShopList.vue';
import QcShopGoods from './QcShopGoods.vue';
import QcShopImpact from './QcShopImpact.vue';
import QcHitManage from './QcHitManage.vue';
import QcPermMember from './QcPermMember.vue';
import QcPermPost from './QcPermPost.vue';
import QcMetricCfg from './QcMetricCfg.vue';
import QcReviewList from './QcReviewList.vue';
import QcViolation from './QcViolation.vue';
import QcTodoList from './QcTodoList.vue';
import QcOptTaskList from './QcOptTaskList.vue';
import QcCsMonitor from './QcCsMonitor.vue';
import QcSyncMonitor, { type SyncView } from './QcSyncMonitor.vue';
import QcTodoCreateDrawer, { type TodoCreatePayload } from './QcTodoCreateDrawer.vue';
import QcTodoDetailDrawer from './QcTodoDetailDrawer.vue';
import './style.css';
import './qcCenter.css';
import './qcAudit.css';
import '../quality2/qc2.css';
/* React 版 App.tsx 静态引入 OpsCenter 使 sg-* 筛选样式全局生效，此处对齐 */
import '../ops-center/OpsCenter.css';

type View = 'dashboard' | 'series' | 'cfg' | 'after' | 'hit' | 'pdef' | 'shop' | 'violation' | 'perm' | 'appeal' | 'mcfg' | 'todo' | 'opt' | 'csmon' | 'sync';
/** 壳级模式：原功能（问题类型驱动）/ 商品标签（数据概览的标签模块切换，左侧菜单不变） */
type Mode = 'legacy' | 'tags';

const props = defineProps<{ sidebarCollapsed: boolean; online?: boolean }>();

/* 深链：hash 第二段指定初始视图（分享 HTML 直落监控列表等）；线上壳 cfg 由下方 watch 回落 */
const readInitialView = (): View => {
  const seg = location.hash.replace(/^#/, '').split('/')[1];
  return seg === 'series' || seg === 'cfg' ? seg : 'dashboard';
};

const view = ref<View>(readInitialView());
const pickAfterJump = (s: AfterJump) => { afterJumpSeed.value = s; shopOpen.value = true; view.value = 'after'; };
const mode = ref<Mode>('legacy');
/* 品控-线上：编码监控一级分组（数据概览/监控列表 二级路由）与配置中心一级分组（命中问题管理/问题商品定义 二级路由）展开态 */
const codeOpen = ref(true);
const confOpen = ref(true);
/* 品控-线上侧栏图标（stroke currentColor，16x16，viewBox 0 0 24 24） */
const NAV_ICONS: Record<string, string> = {
  dashboard: '<line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="18" y1="20" x2="18" y2="10"/>',
  series: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  after: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  appeal: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8"/><path d="M8 13h5"/>',
  todo: '<rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  task: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  hit: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  pdef: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  shop: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2-5.6-3.1-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z"/>',
  violation: '<path d="M12 3l8 3v6c0 4.6-3.2 8-8 9.5C7.2 20 4 16.6 4 12V6z"/><path d="M12 8v4.5"/><circle cx="12" cy="16" r=".6" fill="currentColor" stroke="none"/>',
  perm: '<path d="M12 3l7 3v6c0 4.4-2.9 7.5-7 9-4.1-1.5-7-4.6-7-9V6Z"/><path d="m9.3 11.8 2 2 3.4-3.6"/>',
  csmon: '<path d="M4 13a8 8 0 0 1 16 0"/><rect x="2.5" y="13" width="4" height="6" rx="1.5"/><rect x="17.5" y="13" width="4" height="6" rx="1.5"/><path d="M19.5 19v.5a2 2 0 0 1-2 2H14"/>',
  sync: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/>',
};
const NAV_ICON_SVG = (k: string) =>
  `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${NAV_ICONS[k] ?? ''}</svg>`;
/* 权限管理父级分组：展开态 + 当前子页 */
const permOpen = ref(true);
type PermView = 'member' | 'post';
const permView = ref<PermView>('member');
/* 店铺监控父级分组：店铺列表 / 店铺商品 / 售后数据 / 评价数据 子路由（数据概览页已按用户指令删除） */
const shopOpen = ref(true);
type ShopView = 'list' | 'goods' | 'impact';
const shopView = ref<ShopView>('list');
/* 违规监控父级分组（店铺监控下方）：数据看板 / 违规记录 子路由 */
const vioOpen = ref(true);
type VioView = 'board' | 'list';
const vioView = ref<VioView>('board');
/* 客服监控二级路由：接待看板 / 接待明细 */
type CsView = 'board' | 'list';
const csView = ref<CsView>('board');
const csOpen = ref(false);
/* 数据监控父级分组（客服监控下方）：同步概览 / 同步任务 / 失败明细 子路由 */
const syncOpen = ref(true);
const syncView = ref<SyncView>('overview');
/* 任务中心父级分组：待办事项（原待办任务）/ 优化任务 子路由 */
const taskOpen = ref(true);
/* 店铺列表操作列「店铺商品」：带入「店铺 + 平台」查询条件跳店铺商品（种子由 QcShopGoods 消费后清空） */
const pickShopGoods = (shopId: string) => { shopGoodsJumpSeed.value = { shopId }; shopView.value = 'goods'; };
/* 店铺列表操作列「影响分析」：带入店铺跳销量影响分析（种子由 QcShopImpact 消费后清空，侧栏直达默认首店） */
const pickShopImpact = (shopId: string) => { shopImpactJumpSeed.value = { shopId }; shopOpen.value = true; view.value = 'shop'; shopView.value = 'impact'; };
/* 影响分析「查看违规详情」：跳违规记录列表（店铺名+全年时间窗由 vioJumpSeed 带入） */
const jumpVioList = () => { vioOpen.value = true; view.value = 'violation'; vioView.value = 'list'; };
/* 影响分析「客服明细」：跳客服监控·接待明细（五源闭环之客服标签） */
const jumpCsList = () => { csOpen.value = true; view.value = 'csmon'; csView.value = 'list'; };
/* 店铺列表看板·数据总览卡跳转（用户红框注释）：订单→售后单列表、聊天→商品列表、评价→评价列表；售后/评价经种子直入二级列表 */
const jumpAfterList = () => { afterJumpSeed.value = {}; shopOpen.value = true; view.value = 'after'; };
const jumpGoodsList = () => { shopOpen.value = true; view.value = 'shop'; shopView.value = 'goods'; };
const jumpReviewList = () => { reviewJumpSeed.value = true; shopOpen.value = true; view.value = 'appeal'; };
const jumpOptList = () => { taskOpen.value = true; view.value = 'opt'; };
/* 监控列表操作列「关联ID」单编码口径：带入商品编码跳店铺监控·店铺商品并按编码查询（种子由 QcShopGoods 消费后清空） */
const pickSeriesGoods = (codes: string[]) => {
  shopGoodsJumpSeed.value = { q: codes.join(' ') };
  view.value = 'shop';
  shopView.value = 'goods';
};
/* 监控列表「关联ID」系列级口径（系列行操作列 / 矩阵全部 tab）：代入店铺商品「系列编码」查询条件并立即查询 */
const pickSeriesGoodsBySeries = (name: string) => {
  shopGoodsJumpSeed.value = { series: name };
  view.value = 'shop';
  shopView.value = 'goods';
};
/* 系列详情·关联商品「详情」：关抽屉跳店铺商品并按商品ID查询，同时打开该商品详情（商品列表/详情页） */
const openGoodDetail = (g: { id: string }) => {
  detail.value = null;
  shopGoodsJumpSeed.value = { q: g.id, openDetail: true };
  view.value = 'shop';
  shopView.value = 'goods';
};
/* 模板分支内直接比较会被 TS 窄化报错，统一走 helper */
const modeIs = (m: Mode) => mode.value === m;
const sortKey = ref<SortKey | null>('orders');
const sortDesc = ref(true);
const detail = ref<{ series: QcCenterSeries; code?: string; types?: string[] } | null>(null);
const chatCtx = ref<{ codes: QcCenterCode[]; platforms: Platform[]; platform: Platform } | null>(null);
/** 趋势图弹层上下文：系列维度 / 平台维度（数据口径不同，交互一致）；optRange＝优化任务周期（图上区间色带） */
const trendCtx = ref<{ title: string; totals: ScopeTotals; seriesCode: string; optRange?: { start: string; end: string; openEnd?: boolean } | null } | null>(null);
/* 品控-线上壳无标签配置菜单：切入线上态时若停留在该视图回退数据概览 */
watch(() => props.online, (v) => {
  if (v && view.value === 'cfg') view.value = 'dashboard';
}, { immediate: true });
/** 售后单列表抽屉上下文（售后列表「查看详情」，逐单明细，区别于系列编码详情） */
const afterCtx = ref<QcCenterSeries | null>(null);
/* 编码监控-监控列表「优化任务」：预设该系列与编码优化类型，抽屉内可选全系列或指定商品编码；
   提交后把优化周期写回编码解析出的店铺商品（挂优化中标签＋趋势色带），并落一条待办 */
const optSeries = ref<QcCenterSeries | null>(null);
/* 优化中行「查看优化任务」：打开关联待办详情抽屉（同店铺商品口径，不跳待办页） */
const optTodoId = ref<string | null>(null);
const optTodo = computed(() => QC_TODOS.find((t) => t.id === optTodoId.value) ?? null);
/* 切换左侧菜单时关掉该抽屉，避免遮罩与详情滞留在新页面上 */
watch(view, () => { optTodoId.value = null; });
/* 快捷创建（监控列表「优化任务」）：落一条「我发起·待处理」待办，待办任务模块可直接查看；
   优化周期写回编码解析出的店铺商品（挂优化中标签＋趋势色带） */
const onSeriesOptCreated = (p: TodoCreatePayload) => {
  const todo = todoFromDraft({
    title: p.title,
    priority: p.priority,
    body: p.body,
    files: p.files,
    goods: p.goods,
    senders: p.senders,
    deadline: p.deadline,
    type: p.type || '系列编码优化',
    optPlan: p.optPlan,
    optEnd: p.optEnd,
    optCycle: p.optCycle,
    shops: p.shops,
    autoTo: p.senders.length ? undefined : '接待段',
  });
  QC_TODOS.push(todo);
  /* 即时生效方案（编码禁用）无优化周期：不写回 optTask，仅落待办 */
  if (p.optCycle) p.goods.forEach((gd) => { gd.optTask = { ...p.optCycle!, todoId: todo.id }; });
  optSeries.value = null;
};
/* 店铺分监控-店铺列表「创建任务」：预设该店铺与店铺优化类型，抽屉内关联店铺已预选；
   提交后把优化周期写回店铺旗下全部商品（店铺级态由 shopOptOf 派生→挂标签），并落一条「店铺优化」待办 */
const optShop = ref<OnlineShop | null>(null);
const onShopOptCreated = (p: TodoCreatePayload) => {
  const todo = todoFromDraft({
    title: p.title,
    priority: p.priority,
    body: p.body,
    files: p.files,
    goods: p.goods,
    senders: p.senders,
    deadline: p.deadline,
    type: p.type || '店铺优化',
    optPlan: p.optPlan,
    optEnd: p.optEnd,
    optCycle: p.optCycle,
    shops: p.shops,
    autoTo: p.senders.length ? undefined : '接待段',
  });
  QC_TODOS.push(todo);
  if (p.optCycle) p.goods.forEach((gd) => { gd.optTask = { ...p.optCycle!, todoId: todo.id }; });
  optShop.value = null;
};
/* 待办详情「关联商品」点击：跳店铺监控·店铺商品并按商品ID查询（种子由 QcShopGoods 消费后清空） */
const onTodoJumpGoods = (g: ShopGood) => {
  shopGoodsJumpSeed.value = { q: g.id };
  optTodoId.value = null;
  view.value = 'shop';
  shopView.value = 'goods';
};
/** 聊天会话（上提：全屏弹窗修改命中类型后卡片 / 统计同步闭环）；线上壳按系列惰性生成（命中总数=聊天风险） */
const chatSessions = ref<ChatSession[]>(CHAT_SESSIONS);
const onlineSessions = ref<ChatSession[]>([]);
const onlineSessionVer = ref(0);
watch(detail, (d) => { if (props.online && d) onlineSessions.value = [...onlineSessionsOf(d.series)]; });
const drawerSessions = computed(() => (props.online ? onlineSessions.value : chatSessions.value));
const chatModalSessions = computed(() => {
  if (!props.online || !chatCtx.value) return chatSessions.value;
  void onlineSessionVer.value;
  const first = chatCtx.value.codes[0];
  const s = first ? onlineSeriesOfCode(first.code) : null;
  return s ? [...onlineSessionsOf(s)] : [];
});
const updateSessionHits = (id: string, hits: ChatHit[]) => {
  if (props.online) {
    patchOnlineSession(id, hits);
    onlineSessions.value = onlineSessions.value.map((x) => (x.id === id ? { ...x, hits } : x));
    onlineSessionVer.value++;
  } else {
    chatSessions.value = chatSessions.value.map((x) => (x.id === id ? { ...x, hits } : x));
  }
};
const draft = ref<SeriesFilter>(DEFAULT_SERIES_FILTER);
const applied = ref<SeriesFilter>(DEFAULT_SERIES_FILTER);
/** 标签概览 / 标签配置下钻：预设监控列表标签筛选并跳转（标签字段已合并进监控列表） */
const pickTagCat = (cat: string | null) => {
  const tags = cat ? [cat] : [];
  draft.value = { ...draft.value, tags };
  applied.value = { ...applied.value, tags };
  view.value = 'series';
};
const pickTagLabel = (label: string | null) => {
  const tags = label ? [label] : [];
  draft.value = { ...draft.value, tags };
  applied.value = { ...applied.value, tags };
  view.value = 'series';
};
/** 责任部门绑定（全局式，持久化）：系列编码 → 部门；未绑定回退默认责任部门 */
const dutyMap = ref<Record<string, string>>((() => {
  try { return JSON.parse(localStorage.getItem('funion:dutyDepts') || '{}'); } catch { return {}; }
})());
const changeDuty = (code: string, dept: string | null) => {
  const next = { ...dutyMap.value };
  if (dept === null) delete next[code];
  else next[code] = dept;
  localStorage.setItem('funion:dutyDepts', JSON.stringify(next));
  dutyMap.value = next;
};

const patchDraft = (patch: Partial<SeriesFilter>) => { draft.value = { ...draft.value, ...patch }; };

const seriesView = (problemType: string | null) => (props.online ? onlineSeries() : QC_CENTER_SERIES)
  .map((s) => applySeriesView(s, {
    platform: applied.value.platform === '全部平台' ? null : (applied.value.platform as Platform),
    range: applied.value.range,
    custom: applied.value.custom,
    problemType,
  }))
  .filter((x): x is QcCenterSeries => x !== null);
const viewSeries = computed(() => seriesView(applied.value.type === '全部类型' ? null : applied.value.type));
/* 问题类型小类下钻（穿梭框）：系列下任一会话命中（大类+小类）即保留；线上壳取系列会话、离线壳取编码会话 */
const seriesHasSubHit = (s: QcCenterSeries, type: string, sub: string): boolean => (props.online
  ? onlineSessionsOf(s).some((sess) => sess.hits.some((h) => h.type === type && h.sub === sub))
  : s.codes.some((c) => sessionsOf(c.code).some((sess) => sess.hits.some((h) => h.type === type && h.sub === sub))));
/* 命中问题类型点入详情：详情内保留全部问题类型（不按列表类型筛选收敛），仅默认选中点入的那一类 */
const viewSeriesAllTypes = computed(() => seriesView(null));
const pickTypeDetail = (s: QcCenterSeries, t: string) => {
  detail.value = { series: viewSeriesAllTypes.value.find((x) => x.seriesCode === s.seriesCode) ?? s, types: [t] };
};

const filtered = computed(() => {
  let list = viewSeries.value;
  if (applied.value.dept !== '全部部门') {
    list = list.filter((s) => deptsOfTypes(s.problemHits.map((h) => h.type)).includes(applied.value.dept));
  }
  if (applied.value.duty !== '全部部门') {
    list = list.filter((s) => (dutyMap.value[s.seriesCode] ?? defaultDutyDept(s)) === applied.value.duty);
  }
  if (applied.value.type !== '全部类型' && applied.value.sub) {
    list = list.filter((s) => seriesHasSubHit(s, applied.value.type, applied.value.sub!));
  }
  /* 线上壳：组别 / 运维人员归属 + 数值区间筛选（订单量/退款率%/售后率%/风险率%） */
  if (props.online) {
    const f = applied.value;
    if (f.group !== '全部组别' || f.operator !== '全部运维') {
      list = list.filter((s) => {
        const o = onlineOwnerOf(s.seriesCode);
        if (!o) return false;
        return (f.group === '全部组别' || o.group === f.group) && (f.operator === '全部运维' || o.operator === f.operator);
      });
    }
    const num = (v: string) => (v.trim() === '' ? null : Number(v));
    const inRange = (val: number, min: string, max: string) => {
      const lo = num(min); const hi = num(max);
      return (lo === null || Number.isNaN(lo) || val >= lo) && (hi === null || Number.isNaN(hi) || val <= hi);
    };
    /* 数值区间＝行内复合列同口径（率/占比/覆盖率百分数一位小数，评分一位小数）；条件浮层与筛选面板同键共用 */
    list = list.filter((s) => {
      const cb = onlineChatBrief(s);
      const rb = onlineReviewBrief(s);
      const sc = onlineScoreOf(s);
      const p1 = (r: number) => Math.round(r * 1000) / 10;
      return inRange(s.orders, f.ordersMin, f.ordersMax)
        && inRange(onlineRefundOrders(s), f.refundOrdersMin, f.refundOrdersMax)
        && inRange(s.afterSales, f.afterSalesMin, f.afterSalesMax)
        && inRange(p1(s.orders ? onlineRefundOrders(s) / s.orders : 0), f.rateMin, f.rateMax)
        && inRange(p1(s.orders ? s.afterSales / s.orders : 0), f.asMin, f.asMax)
        && inRange(cb.total, f.chatTotalMin, f.chatTotalMax)
        && inRange(cb.analyzed, f.chatAnalyzedMin, f.chatAnalyzedMax)
        && inRange(p1(cb.coverage), f.chatCoverageMin, f.chatCoverageMax)
        && inRange(cb.risk, f.chatRiskMin, f.chatRiskMax)
        && inRange(p1(cb.rate), f.crMin, f.crMax)
        && inRange(rb.total, f.reviewTotalMin, f.reviewTotalMax)
        && inRange(rb.bad, f.reviewBadMin, f.reviewBadMax)
        && inRange(p1(rb.rate), f.reviewRateMin, f.reviewRateMax)
        && inRange(sc.total, f.scoreMin, f.scoreMax)
        && inRange(sc.quality, f.scoreQualityMin, f.scoreQualityMax)
        && inRange(sc.logistics, f.scoreLogisticsMin, f.scoreLogisticsMax)
        && inRange(sc.after, f.scoreAfterMin, f.scoreAfterMax)
        && inRange(sc.refund, f.scoreRefundMin, f.scoreRefundMax)
        && inRange(sc.review, f.scoreReviewMin, f.scoreReviewMax);
    });
    /* 问题编码状态筛选：与首列标识同口径（系列下任一编码存在问题命中） */
    if (f.pcode !== '全部') {
      const want = f.pcode === '有问题编码';
      list = list.filter((s) => (props.online ? seriesProblemCodes(s).length > 0 : seriesHasProblemCode(s)) === want);
    }
    /* 优化任务筛选：与首列标签同口径（系列下任一商品优化中＝优化中；无任务＝无优化任务） */
    if (f.opt !== '全部') {
      list = list.filter((s) => {
        const st = seriesOptOf(s)?.status ?? null;
        if (f.opt === '无优化任务') return !st;
        return st === f.opt;
      });
    }
    /* 是否优化过：系列下任一商品有优化任务（任意状态）或历史优化周期＝优化过 */
    if (f.ever === '优化过') list = list.filter((s) => seriesOptEverOf(s));
    else if (f.ever === '未优化过') list = list.filter((s) => !seriesOptEverOf(s));
    /* 问题来源筛选（问题小类的标记来源）：编码命中按来源改写——客服打标＝会话客服打标(csTag 小类归大类)；
       系统稽查＝系统命中；无该来源命中的编码剔除、系列下无剩余编码则整行剔除（行内芯片/编码/部门列同口径收敛） */
    if (f.psrc !== '全部来源') {
      list = list
        .map((s) => {
          const codes = s.codes
            .map((c) => ({ ...c, problemHits: f.psrc === '客服打标' ? codeCsHits(c.code) : c.problemHits.filter((h) => h.count > 0) }))
            .filter((c) => c.problemHits.length > 0);
          return codes.length ? { ...s, codes } : null;
        })
        .filter((x): x is QcCenterSeries => x !== null);
    }
  }
  /* 标签筛选（级联多选 + 健康等级 + 判定方式）：系列下属任一商品编码命中即保留（与编码标签页同源口径）；线上壳无该维度 */
  const f = applied.value;
  if (!props.online && (f.tags.length || f.tagHealth !== '全部等级' || f.tagJudge !== '全部方式')) {
    list = list.filter((s) => codesMatchTagFilter(s.seriesCode, f.tags, f.tagHealth, f.tagJudge));
  }
  const kw = applied.value.q.trim().toLowerCase();
  if (!kw) return list;
  return list.filter(
    (s) => s.seriesCode.toLowerCase().includes(kw)
      || s.name.toLowerCase().includes(kw)
      || s.codes.some((c) => c.code.toLowerCase().includes(kw) || c.name.toLowerCase().includes(kw))
      || s.platforms.some((p) => p.includes(applied.value.q.trim()) || SHOP_NAME[p].toLowerCase().includes(kw)),
  );
});

/* 复合列排序指标取值：派生口径与行内展示同源（评分五维/订单五口径/聊天五口径/评价三口径） */
const sortVal = (s: QcCenterSeries): number => {
  switch (sortKey.value) {
    case 'afterRate': return s.orders ? s.afterSales / s.orders : 0;
    case 'refundOrders': return onlineRefundOrders(s);
    case 'chatTotal': return onlineChatBrief(s).total;
    case 'chatAnalyzed': return onlineChatBrief(s).analyzed;
    case 'chatCoverage': return onlineChatBrief(s).coverage;
    case 'chatRisk': return onlineChatBrief(s).risk;
    case 'chatRate': return onlineChatBrief(s).rate;
    case 'reviewTotal': return onlineReviewBrief(s).total;
    case 'reviewBad': return onlineReviewBrief(s).bad;
    case 'reviewRate': return onlineReviewBrief(s).rate;
    case 'score': return onlineScoreOf(s).total;
    case 'scoreQuality': return onlineScoreOf(s).quality;
    case 'scoreLogistics': return onlineScoreOf(s).logistics;
    case 'scoreAfter': return onlineScoreOf(s).after;
    case 'scoreRefund': return onlineScoreOf(s).refund;
    case 'scoreReview': return onlineScoreOf(s).review;
    case 'refundRate': return s.orders ? onlineRefundOrders(s) / s.orders : 0;
    case 'afterSales': return s.afterSales;
    case 'chatRiskHits': return s.chatRiskHits;
    /* 命中问题类型数量：与行内芯片同聚合（剔除已取消命中编码、仅计 count>0），问题来源＝客服打标时即客服打标数量 */
    case 'hitCount': return s.codes.filter((c) => !isHitCanceled(c.code))
      .reduce((n, c) => n + c.problemHits.reduce((m, h) => m + (h.count > 0 ? h.count : 0), 0), 0);
    default: return s.orders;
  }
};

const sortedCalc = computed(() => (sortKey.value ? [...filtered.value].sort((a, b) => {
  const diff = sortVal(a) - sortVal(b);
  return sortDesc.value ? -diff : diff;
}) : filtered.value));
/* 模拟接口读取：监控列表行经 /qc/monitor/series 返回（入参＝生效筛选＋排序），界面只消费响应 data */
const sorted = ref<QcCenterSeries[]>([]);
const loading = ref(false);
watch(sortedCalc, async (v) => {
  loading.value = true;
  const res = await qcGet('/qc/monitor/series', {
    filter: applied.value,
    sort: sortKey.value ? { key: sortKey.value, desc: sortDesc.value } : null,
  }, () => v);
  sorted.value = res.data;
  loading.value = false;
}, { immediate: true });
onMounted(() => {
  void qcGet('/qc/db/bootstrap', { app: '品控-线上' }, () => ({
    series: onlineSeries().length,
    sessions: CHAT_SESSIONS.length,
  }));
});

const toggleSort = (key: SortKey) => {
  if (sortKey.value === key) sortDesc.value = !sortDesc.value;
  else { sortKey.value = key; sortDesc.value = true; }
};
/** 复合列头气泡内直接指定升降序 */
const setSort = (key: SortKey, desc: boolean) => {
  sortKey.value = key;
  sortDesc.value = desc;
};
/** 复合列头气泡清除排序：恢复数据默认顺序 */
const clearSort = () => { sortKey.value = null; };

/** 平台维度趋势弹窗辅助 */
const onTrendStat = (st: PlatformStat, label: string, seriesCode: string) => {
  const s = onlineSeries().find((x) => x.seriesCode === seriesCode) ?? null;
  trendCtx.value = {
    title: `${label} · ${st.platform}`,
    totals: { orders: st.orders, refundRate: st.refundRate, afterSales: st.afterSales, chatRisks: st.chatRisks },
    seriesCode,
    optRange: (props.online && s ? seriesOptOf(s)?.task : null) ?? null,
  };
};
</script>

<template>
  <div class="pm-page qc-page qc-center-page qc-mode-page">
    <div class="qc-page qc-mode-body">
      <aside class="qc-side" :class="[sidebarCollapsed ? 'collapsed' : '', online ? 'qcon-side' : '']">
      <div class="qc-side-brand">
        {{ online ? '品控中心' : '运维管理后台' }}
        <span>问题类型驱动 · 系列编码追踪</span>
      </div>
      <div
        v-if="online"
        class="qc-nav qc-nav-parent"
        :class="{ child: view === 'dashboard' || view === 'series' }"
        @click="codeOpen = !codeOpen; view = 'dashboard'; draft = { ...draft, q: '' }"
      >
        <span class="qc-nav-ico" v-html="NAV_ICON_SVG('series')" />
        <span class="qc-nav-text">编码监控</span>
        <span class="qc-nav-arrow" :class="{ open: codeOpen }">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </div>
      <div v-if="online && codeOpen" class="qc-subnav-wrap">
        <div
          class="qc-nav qc-subnav"
          :class="view === 'dashboard' ? 'active' : ''"
          @click="view = 'dashboard'; draft = { ...draft, q: '' }"
        ><span class="qc-nav-text">数据概览</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'series' ? 'active' : ''"
          @click="view = 'series'; draft = { ...draft, q: '' }"
        ><span class="qc-nav-text">编码列表</span></div>
      </div>
      <div
        v-if="!online"
        class="qc-nav"
        :class="view === 'dashboard' ? 'active' : ''"
        @click="view = 'dashboard'; draft = { ...draft, q: '' }"
      >
        <span class="qc-nav-ico">▦</span>
        <span class="qc-nav-text">数据概览</span>
      </div>
      <div
        v-if="!online"
        class="qc-nav"
        :class="view === 'series' ? 'active' : ''"
        @click="view = 'series'; draft = { ...draft, q: '' }"
      >
        <span class="qc-nav-ico">▤</span>
        <span class="qc-nav-text">编码列表</span>
      </div>
      <div
        v-if="online"
        class="qc-nav qc-nav-parent"
        :class="{ child: view === 'shop' || view === 'after' || view === 'appeal' }"
        @click="shopOpen = !shopOpen; view = 'shop'; shopView = 'list'"
      >
        <span class="qc-nav-ico" v-html="NAV_ICON_SVG('shop')" />
        <span class="qc-nav-text">店铺监控</span>
        <span class="qc-nav-arrow" :class="{ open: shopOpen }">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </div>
      <div v-if="online && shopOpen" class="qc-subnav-wrap">
        <div
          class="qc-nav qc-subnav"
          :class="view === 'shop' && shopView === 'list' ? 'active' : ''"
          @click="view = 'shop'; shopView = 'list'"
        ><span class="qc-nav-text">店铺列表</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'shop' && shopView === 'goods' ? 'active' : ''"
          @click="view = 'shop'; shopView = 'goods'"
        ><span class="qc-nav-text">店铺商品</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'after' ? 'active' : ''"
          @click="view = 'after'"
        ><span class="qc-nav-text">售后数据</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'appeal' ? 'active' : ''"
          @click="view = 'appeal'"
        ><span class="qc-nav-text">评价数据</span></div>
      </div>
      <!-- 客服监控：一级分组，下挂接待看板/接待明细两个二级路由 -->
      <div
        v-if="online"
        class="qc-nav qc-nav-parent"
        :class="{ child: view === 'csmon' }"
        @click="csOpen = !csOpen; view = 'csmon'; csView = 'board'"
      >
        <span class="qc-nav-ico" v-html="NAV_ICON_SVG('csmon')" />
        <span class="qc-nav-text">客服监控</span>
        <span class="qc-nav-arrow" :class="{ open: csOpen }">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </div>
      <div v-if="online && csOpen" class="qc-subnav-wrap">
        <div
          class="qc-nav qc-subnav"
          :class="view === 'csmon' && csView === 'board' ? 'active' : ''"
          @click="view = 'csmon'; csView = 'board'"
        ><span class="qc-nav-text">接待看板</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'csmon' && csView === 'list' ? 'active' : ''"
          @click="view = 'csmon'; csView = 'list'"
        ><span class="qc-nav-text">接待明细</span></div>
      </div>
      <!-- 数据监控：一级分组（客服监控下方），下挂同步概览/同步任务/失败明细三个二级路由 -->
      <div
        v-if="online"
        class="qc-nav qc-nav-parent"
        :class="{ child: view === 'sync' }"
        @click="syncOpen = !syncOpen; view = 'sync'; syncView = 'overview'"
      >
        <span class="qc-nav-ico" v-html="NAV_ICON_SVG('sync')" />
        <span class="qc-nav-text">数据监控</span>
        <span class="qc-nav-arrow" :class="{ open: syncOpen }">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </div>
      <div v-if="online && syncOpen" class="qc-subnav-wrap">
        <div
          class="qc-nav qc-subnav"
          :class="view === 'sync' && syncView === 'overview' ? 'active' : ''"
          @click="view = 'sync'; syncView = 'overview'"
        ><span class="qc-nav-text">同步概览</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'sync' && syncView === 'tasks' ? 'active' : ''"
          @click="view = 'sync'; syncView = 'tasks'"
        ><span class="qc-nav-text">同步任务</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'sync' && syncView === 'fail' ? 'active' : ''"
          @click="view = 'sync'; syncView = 'fail'"
        ><span class="qc-nav-text">失败明细</span></div>
      </div>
      <div
        v-if="online"
        class="qc-nav qc-nav-parent"
        :class="{ child: view === 'violation' }"
        @click="vioOpen = !vioOpen; view = 'violation'; vioView = 'board'"
      >
        <span class="qc-nav-ico" v-html="NAV_ICON_SVG('violation')" />
        <span class="qc-nav-text">违规监控</span>
        <span class="qc-nav-arrow" :class="{ open: vioOpen }">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </div>
      <div v-if="online && vioOpen" class="qc-subnav-wrap">
        <div
          class="qc-nav qc-subnav"
          :class="view === 'violation' && vioView === 'board' ? 'active' : ''"
          @click="view = 'violation'; vioView = 'board'"
        ><span class="qc-nav-text">数据看板</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'violation' && vioView === 'list' ? 'active' : ''"
          @click="view = 'violation'; vioView = 'list'"
        ><span class="qc-nav-text">违规记录</span></div>
      </div>
      <div
        v-if="online"
        class="qc-nav qc-nav-parent"
        :class="{ child: view === 'todo' || view === 'opt' }"
        @click="taskOpen = !taskOpen; view = 'todo'"
      >
        <span class="qc-nav-ico" v-html="NAV_ICON_SVG('task')" />
        <span class="qc-nav-text">任务中心</span>
        <span class="qc-nav-arrow" :class="{ open: taskOpen }">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </div>
      <div v-if="online && taskOpen" class="qc-subnav-wrap">
        <div
          class="qc-nav qc-subnav"
          :class="view === 'todo' ? 'active' : ''"
          @click="view = 'todo'"
        ><span class="qc-nav-text">待办事项</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'opt' ? 'active' : ''"
          @click="view = 'opt'"
        ><span class="qc-nav-text">优化任务</span></div>
      </div>
      <div
        v-if="online"
        class="qc-nav qc-nav-parent"
        :class="{ child: view === 'hit' || view === 'pdef' || view === 'mcfg' }"
        @click="confOpen = !confOpen; view = 'hit'"
      >
        <span class="qc-nav-ico" v-html="NAV_ICON_SVG('pdef')" />
        <span class="qc-nav-text">配置中心</span>
        <span class="qc-nav-arrow" :class="{ open: confOpen }">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </div>
      <div v-if="online && confOpen" class="qc-subnav-wrap">
        <div
          class="qc-nav qc-subnav"
          :class="view === 'hit' ? 'active' : ''"
          @click="view = 'hit'"
        ><span class="qc-nav-text">命中问题管理</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'pdef' ? 'active' : ''"
          @click="view = 'pdef'"
        ><span class="qc-nav-text">问题商品定义</span></div>
        <div
          class="qc-nav qc-subnav"
          :class="view === 'mcfg' ? 'active' : ''"
          @click="view = 'mcfg'"
        ><span class="qc-nav-text">指标配置</span></div>
      </div>
      <template v-if="online">
        <div
          class="qc-nav qc-nav-parent"
          :class="{ child: view === 'perm' }"
          @click="permOpen = !permOpen; view = 'perm'; permView = 'member'"
        >
          <span class="qc-nav-ico" v-html="NAV_ICON_SVG('perm')" />
          <span class="qc-nav-text">权限管理</span>
          <span class="qc-nav-arrow" :class="{ open: permOpen }">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
          </span>
        </div>
        <div v-if="permOpen" class="qc-subnav-wrap">
          <div
            class="qc-nav qc-subnav"
            :class="view === 'perm' && permView === 'member' ? 'active' : ''"
            @click="view = 'perm'; permView = 'member'"
          ><span class="qc-nav-text">成员管理</span></div>
          <div
            class="qc-nav qc-subnav"
            :class="view === 'perm' && permView === 'post' ? 'active' : ''"
            @click="view = 'perm'; permView = 'post'"
          ><span class="qc-nav-text">岗位管理</span></div>
        </div>
      </template>
      <div
        v-if="!online"
        class="qc-nav"
        :class="view === 'cfg' ? 'active' : ''"
        @click="view = 'cfg'"
      >
        <span class="qc-nav-ico">⚙</span>
        <span class="qc-nav-text">标签配置</span>
      </div>
    </aside>

    <div class="qc-main">
      <!-- 模式切换仅作为数据概览的模块切换：左侧菜单与其余视图不随模式变化 -->
      <div v-if="view === 'dashboard' && !online" class="qc-mode-bar">
        <div class="qc-mode-tabs">
          <button type="button" :class="{ active: modeIs('legacy') }" @click="mode = 'legacy'">原功能</button>
          <button type="button" :class="{ active: modeIs('tags') }" @click="mode = 'tags'">商品标签</button>
        </div>
        <span class="qc-mode-desc">{{ modeIs('legacy') ? '问题类型驱动 · 系列编码追踪' : '商品标签驱动 · 时机与决策' }}</span>
      </div>
      <QcDashboard
        v-if="view === 'dashboard' && (online || modeIs('legacy'))"
        :online="online"
        :on-pick-type="(t: string) => {
          draft = { ...draft, type: t, sub: null };
          applied = { ...applied, type: t, sub: null };
          view = 'series';
        }"
        :on-open-code="(seriesCode: string, code: string) => {
          const s = (online ? onlineSeries() : QC_CENTER_SERIES).find((x) => x.seriesCode === seriesCode);
          if (s) detail = { series: s, code };
        }"
        :on-pick-dept="online ? (d: string) => {
          draft = { ...draft, dept: d };
          applied = { ...applied, dept: d };
          view = 'series';
        } : undefined"
        :on-pick-after="pickAfterJump"
      />
      <Qc2Dashboard
        v-else-if="view === 'dashboard' && !online"
        :on-pick-cat="pickTagCat"
        :on-pick-label="pickTagLabel"
      />
      <QcSeriesList
        v-else-if="view === 'series'"
        :series="sorted"
        :loading="loading"
        :sort-key="sortKey"
        :sort-desc="sortDesc"
        :on-toggle-sort="toggleSort"
        :on-set-sort="setSort"
        :on-clear-sort="clearSort"
        :draft="draft"
        :applied="applied"
        :on-draft="patchDraft"
        :on-query="() => (applied = draft)"
        :on-reset="() => { draft = DEFAULT_SERIES_FILTER; applied = DEFAULT_SERIES_FILTER; }"
        :on-detail="(s: QcCenterSeries) => (detail = { series: s })"
        :on-chat="(codes: QcCenterCode[], platforms: Platform[], platform: Platform) => (chatCtx = { codes, platforms, platform })"
        :on-trend="(s: QcCenterSeries) => (trendCtx = {
          title: `系列 ${s.name}`,
          totals: { orders: s.orders, refundRate: s.refundRate, afterSales: s.afterSales, chatRisks: s.chatRiskHits },
          seriesCode: s.seriesCode,
          optRange: online ? seriesOptOf(s)?.task ?? null : null,
        })"
        :on-trend-stat="onTrendStat"
        :duty-map="dutyMap"
        :on-duty="changeDuty"
        :online="online"
        :scope-dept="applied.dept"
        :on-pick-type="pickTypeDetail"
        :on-pick-dept="(s: QcCenterSeries, d: string) => (detail = {
          series: s,
          types: QC_PROBLEM_TYPES.filter((x) => PROBLEM_DEPT[x] === d),
        })"
        :on-codes="pickSeriesGoods"
        :on-series-jump="pickSeriesGoodsBySeries"
        :on-opt="online ? (s: QcCenterSeries) => (optSeries = s) : undefined"
        :on-view-opt="online ? (s: QcCenterSeries) => (optTodoId = seriesOptOf(s)?.task.todoId ?? null) : undefined"
      />
      <QcAfterSales
        v-else-if="view === 'after'"
      />
      <!-- 评价列表：看板（指标/问题类型占比/星级分布）＋扁平评价明细列表两级结构 -->
      <QcReviewList v-else-if="view === 'appeal'" />
      <!-- 客服指标监控：看板（4 指标卡+公司/片区/客服级联筛选+接待/打标双趋势）＋客服接待明细二级列表 -->
      <QcCsMonitor v-else-if="view === 'csmon'" :sub="csView" :on-nav="(s: CsView) => (csView = s)" :on-pick-after="pickAfterJump" />
      <!-- 数据同步监控：同步概览（KPI/告警/数据到达）＋同步任务矩阵＋失败明细，三二级路由共用页头查询 -->
      <QcSyncMonitor v-else-if="view === 'sync'" :sub="syncView" :on-nav="(s: SyncView) => (syncView = s)" />
      <!-- 违规监控：看板（违规总览/类型占比/处置分布/趋势+TOP）＋违规记录列表两级结构（单实例保留筛选态） -->
      <QcViolation v-else-if="view === 'violation'" :sub="vioView" @nav="(v: VioView) => (vioView = v)" />
      <QcTodoList v-else-if="view === 'todo'" @jump-goods="onTodoJumpGoods" />
      <QcOptTaskList v-else-if="view === 'opt'" />
      <QcHitManage v-else-if="view === 'hit'" />
      <QcProblemDef v-else-if="view === 'pdef'" />
      <QcShopList
        v-else-if="view === 'shop' && shopView === 'list'"
        :on-pick-goods="pickShopGoods"
        :on-pick-impact="pickShopImpact"
        :on-jump-after="jumpAfterList"
        :on-jump-goods="jumpGoodsList"
        :on-jump-review="jumpReviewList"
        :on-jump-opt="jumpOptList"
        :on-shop-opt="online ? (s: OnlineShop) => (optShop = s) : undefined"
        :on-shop-view-opt="online ? (s: OnlineShop) => (optTodoId = shopOptOf(s)?.task.todoId ?? null) : undefined"
      />
      <QcShopGoods v-else-if="view === 'shop' && shopView === 'goods'" />
      <QcShopImpact
        v-else-if="view === 'shop' && shopView === 'impact'"
        :on-back="() => (shopView = 'list')"
        :on-jump-after="jumpAfterList"
        :on-jump-review="jumpReviewList"
        :on-jump-vio="jumpVioList"
        :on-jump-goods="pickShopGoods"
        :on-jump-cs="jumpCsList"
      />
      <QcPermMember v-else-if="view === 'perm' && permView === 'member'" />
      <QcPermPost v-else-if="view === 'perm' && permView === 'post'" />
      <QcMetricCfg v-else-if="view === 'mcfg'" />
      <Qc2Config
        v-else
        :on-pick-label="pickTagLabel"
      />
      </div>
    </div>

    <QcSeriesDrawer
      v-if="detail"
      :key="`${detail.series.seriesCode}-${detail.code ?? 'all'}-${(detail.types ?? []).join(',')}`"
      :series="detail.series"
      :initial-code="detail.code"
      :initial-types="detail.types"
      :on-close="() => (detail = null)"
      :all-sessions="drawerSessions"
      :on-update-hits="updateSessionHits"
      :on-open-good="openGoodDetail"
      :online="online"
    />
    <QcChatModal
      v-if="chatCtx"
      :codes="chatCtx.codes"
      :platforms="chatCtx.platforms"
      :initial-platform="chatCtx.platform"
      :sessions="chatModalSessions"
      :online="online"
      :on-update-hits="updateSessionHits"
      :on-close="() => (chatCtx = null)"
    />
    <QcTrendModal
      v-if="trendCtx"
      :title="trendCtx.title"
      :totals="trendCtx.totals"
      :series-code="trendCtx.seriesCode"
      :online="online"
      :opt-range="trendCtx.optRange ?? null"
      :on-close="() => (trendCtx = null)"
    />
    <QcAfterOrdersDrawer
      v-if="afterCtx"
      :series="afterCtx"
      :on-close="() => (afterCtx = null)"
    />
    <QcTodoCreateDrawer
      v-if="optSeries"
      :key="optSeries.seriesCode"
      preset-type="编码优化"
      :preset-series="optSeries"
      @close="optSeries = null"
      @created="onSeriesOptCreated"
    />
    <!-- 店铺优化任务：店铺列表「创建任务」入口，预设店铺优化类型与关联店铺；提交后周期写回店铺旗下全部商品 -->
    <QcTodoCreateDrawer
      v-if="optShop"
      :key="optShop.id"
      preset-type="店铺优化"
      :preset-shop="optShop"
      @close="optShop = null"
      @created="onShopOptCreated"
    />
    <!-- 优化任务详情抽屉：监控列表/店铺列表优化中行「优化任务」，展示关联待办发起人与处理人 -->
    <QcTodoDetailDrawer v-if="optTodo" :todo="optTodo" :on-close="() => (optTodoId = null)" :on-open-good="onTodoJumpGoods" />
  </div>
</template>
