<script setup lang="ts">
/* ---------- 品控-线上 · 客服监控（侧栏一级分组，下挂两个二级路由） ----------
   接待看板（sub=board）：页标题行左标题＋右查询条件（平台/接待类型）＋时间范围日历区间（最右；公司/客服姓名条件已下线）；
        各公司打标数据＝合计横幅（承接原客服指标总览聚合与钻取，非静默指标可点跳售后单）＋每行两公司复合卡阵（搜索＋限高内滚动，点公司下钻组别；组别卡右上悬浮「明细」代入公司＋组别跳接待明细）＋右侧公司占比饼图（指标可切换，扇区/图例可点下钻），
        指标含接待会话数/无需打标会话数/非静默·静默打标数与率（非静默打标率分母＝接待会话数−无需打标会话数）；＋客服标签数据（问题类型打标）卡阵
        ＋售后接待趋势单图+问题编码排行双排行（编码行 caret 可展开看该编码下问题类型数量与占比，子行条=平台堆叠+悬浮出各平台指标）；
   接待明细（sub=list）：客服名称（副行公司＋接待类型）/组别/售后数据/标签数据/操作五列（公司并入名称副行，独立公司列已下线；售后数据/标签数据两复合列各挂指标气泡，列头点击出浮层选指标＋升降序；公司/组别/客服/平台/接待类型五条件；公司/组别同看板10公司维度，看板组别卡「明细」代入公司＋组别直入本列表），
        售后数据复合列＝静默/非静默/无需打标三行（无需打标⊂非静默，已从打标率分母排除）；标签数据复合列＝静默/非静默两行各「打标数 / 打标率」（静默率分母＝静默会话数，非静默率分母＝非静默会话数−无需打标，与看板同源闭合）；
   操作列「关联售后单」代入该客服名称跳售后数据列表查询、「查看会话」开该客服接待会话的聊天记录全屏弹窗（同售后列表查看会话同源）。
   数据口径：qcCsData 单一数据源＝售后单池实测聚合（证据窗，与售后列表钻取计数对账相等）；非静默＝买家有发言的售后接待会话，静默＝买家发起售后未发言的接待会话（仍挂接待客服，无无需打标）；无需打标＝非静默中豁免打标会话（计入会话数、排除出打标率分母）；公司/组别＝看板10公司维度（看板与明细同源），客服复用聚合接待名单。 ---------- */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import SortTh from '../../components/SortTh.vue';
import ProblemTrendChart from './ProblemTrendChart.vue';
import PlatLogo from './PlatLogo.vue';
import QcDateRangePicker from './QcDateRangePicker.vue';
import ChatFullModal from './ChatFullModal.vue';
import PieChart from './PieChart.vue';
import {
  CS_BOARD_COMPANIES, CS_BOARD_GROUPS, CS_DAY_LABELS, CS_FILTER_ALL, CS_PLAT_OPTIONS, CS_RANGE_FULL, CS_RTYPE_OPTIONS,
  CS_TREND_COLORS, CS_TREND_SCOPES,
  csAgentSessions, csCodeRank, csCodeTypeRank, csCompanyRank, csPlatIsAll, csRecvTrend, csRowsOf, csTypeRank, csTypeSubRank,
  type CsAgentRow, type CsCodeTypeRow, type CsFilter, type CsTagMetrics, type CsTrendScope,
} from './qcCsData';
import { PROBLEM_TYPE_COLOR, type DateRange } from './qcCenterData';
import { patchOnlineSession, type AfterJump } from './qcOnlineData';
import type { ChatHit, Platform } from './data';

const props = defineProps<{ sub: 'board' | 'list'; onPickAfter?: (seed: AfterJump) => void; onNav?: (s: 'board' | 'list') => void }>();

/* 两级＝客服监控下两个二级路由（接待看板/接待明细）：壳层传入 sub，页内切换经 onNav 回写（侧栏高亮跟随） */
const tier = computed(() => props.sub);
const f = ref<CsFilter>({ ...CS_FILTER_ALL, cos: [], range: { ...CS_RANGE_FULL } });
const cloneFilter = (x: CsFilter): CsFilter => ({ ...x, cos: [...x.cos], range: { ...x.range } });
/* 明细筛选＝草稿 draft＋已应用 applied：控件只改草稿，点「查询」才提交生效（手动查询交互）；看板仍即时读 f。
   进入明细时从 f 克隆（承接看板条件与组别卡「明细」预填），离开回看板再进入则重新承接 */
const draft = ref<CsFilter>(cloneFilter(f.value));
const applied = ref<CsFilter>(cloneFilter(f.value));
/* 返回看板即复位明细专属的公司/组别条件：看板「各公司打标数据」恒为全量总览，不被明细钻取残留条件过滤成单公司 */
watch(tier, (t) => {
  if (t === 'board') { f.value.cos = []; f.value.grp = ''; }
  else { draft.value = cloneFilter(f.value); applied.value = cloneFilter(f.value); }
});

/* ---------- 看板 ---------- */
/* 明细行取「已应用」筛选 applied：点查询才生效；看板各卡仍即时读 f */
const rows = computed(() => csRowsOf(applied.value));
/* 售后接待趋势口径：全部（默认）/静默/非静默；即时随看板 f 与本口径重算（两折线＋打标率柱） */
const trendScope = ref<CsTrendScope>('all');
const recvTrend = computed(() => csRecvTrend(f.value, trendScope.value));
const trendBars = computed(() => ({ name: '打标率', color: CS_TREND_COLORS['打标率'], points: recvTrend.value.rate }));
/* 各公司打标数据：合计横幅＋每行两公司复合卡阵（白底描边，点公司下钻组别）＋右侧占比饼图；接待会话数＋无需打标＋非静默打标·未打标（数·率同置）＋静默打标，
   非静默打标率分母＝接待会话数−无需打标会话数；合计横幅承接原「客服指标总览」聚合口径与钻取 */
const companyRank = computed(() => csCompanyRank(f.value));
const companyTotal = computed(() => {
  const list = companyRank.value;
  const sessions = list.reduce((s, c) => s + c.sessions, 0);
  const noNeed = list.reduce((s, c) => s + c.noNeed, 0);
  const taggedNonSilent = list.reduce((s, c) => s + c.taggedNonSilent, 0);
  const silentTotal = list.reduce((s, c) => s + c.silentTotal, 0);
  const taggedSilent = list.reduce((s, c) => s + c.taggedSilent, 0);
  const denom = sessions - noNeed;
  const untaggedNonSilent = denom - taggedNonSilent;
  return {
    sessions, noNeed, taggedNonSilent, untaggedNonSilent, silentTotal, taggedSilent,
    rateNonSilent: denom ? Math.round((taggedNonSilent / denom) * 1000) / 10 : 0,
    rateUntaggedNonSilent: denom ? Math.round((untaggedNonSilent / denom) * 1000) / 10 : 0,
    rateSilent: silentTotal ? Math.round((taggedSilent / silentTotal) * 1000) / 10 : 0,
  };
});
const CO_COLORS = ['#4f7cff', '#f2555f', '#722ed1', '#13c2c2', '#fa8c16', '#52c41a', '#eb2f96', '#faad14', '#2f54eb', '#a0d911'];
const companyColor = (n: string) => CO_COLORS[CS_BOARD_COMPANIES.indexOf(n)] ?? '#4f7cff';
/* 指标看板下钻：默认＝合计卡＋各公司卡；点公司卡下钻其组别卡阵（标题返回钮，语言同客服标签数据大类→小类）；筛选变化复位 */
const companyDetail = ref<string | null>(null);
const coSearch = ref('');
const drilledCompany = computed(() => companyRank.value.find((c) => c.company === companyDetail.value) ?? null);
const drillCompany = (name: string) => { companyDetail.value = name; coSearch.value = ''; };
const backToCompanies = () => { companyDetail.value = null; coSearch.value = ''; };
const totalAgents = computed(() => companyRank.value.reduce((s, c) => s + c.agents, 0));
/* 统一卡片描述：合计卡（isTotal，不可下钻）＋公司卡（drill＝公司名）/组别卡（叶子）；每卡共用会话数 headline＋静默·非静默打标数/率 2×2 统计瓦 */
interface CoCard { key: string; name: string; meta: string; color: string | null; isTotal: boolean; drill: string | null; m: CsTagMetrics }
const coCards = computed<CoCard[]>(() => {
  const dc = drilledCompany.value;
  if (dc) {
    const head: CoCard = { key: 'sum', name: '合计', meta: `${dc.company} · ${dc.groups.length} 组`, color: null, isTotal: true, drill: null, m: dc };
    return [head, ...dc.groups.map((g, gi): CoCard => ({ key: g.group, name: g.group, meta: `关联客服 ${g.agents} 人`, color: CO_COLORS[gi % CO_COLORS.length], isTotal: false, drill: null, m: g }))];
  }
  const head: CoCard = { key: 'sum', name: '合计', meta: `${companyRank.value.length} 公司 · 关联客服 ${totalAgents.value} 人`, color: null, isTotal: true, drill: null, m: { ...companyTotal.value, agents: totalAgents.value } };
  return [head, ...companyRank.value.map((c): CoCard => ({ key: c.company, name: c.company, meta: `关联客服 ${c.agents} 人 · ${c.groups.length} 组`, color: companyColor(c.company), isTotal: false, drill: c.company, m: c }))];
});
/* 卡阵搜索：按名称模糊过滤可见公司/组别卡（合计横幅与右侧饼图恒为全量聚合，不受搜索影响）；配合限高内滚动支撑十公司浏览 */
const coStripCards = computed(() => {
  const kw = coSearch.value.trim();
  const list = coCards.value.slice(1);
  return kw ? list.filter((c) => c.name.includes(kw)) : list;
});
/* 右侧公司占比饼图：环形饼直标各公司/组别某指标占合计的份额（图例带数值·占比），指标可切换；
   恒取全量（不受卡阵搜索影响，与合计横幅同口径）；随下钻态切换公司→组别；公司扇区/图例可点下钻，组别态退化为图例显隐 */
const CO_PIE_METRICS = [
  { key: 'sessions', label: '售后会话数' },
  { key: 'taggedNonSilent', label: '非静默打标数' },
  { key: 'untaggedNonSilent', label: '非静默未打标数' },
  { key: 'taggedSilent', label: '静默打标数' },
  { key: 'noNeed', label: '无需打标会话数' },
] as const;
type CoPieMetricKey = (typeof CO_PIE_METRICS)[number]['key'];
const coPieMetric = ref<CoPieMetricKey>('sessions');
const coPieMetricOpts = CO_PIE_METRICS.map((m) => m.label);
const coPieMetricLabel = computed(() => CO_PIE_METRICS.find((m) => m.key === coPieMetric.value)?.label ?? '售后会话数');
const setPieMetric = (label: string) => { const m = CO_PIE_METRICS.find((x) => x.label === label); if (m) coPieMetric.value = m.key; };
const coPieItems = computed(() => coCards.value.slice(1)
  .map((c) => ({ label: c.name, value: c.m[coPieMetric.value], color: c.color ?? '#4f7cff' }))
  .sort((a, b) => b.value - a.value || (a.label < b.label ? -1 : 1)));
const pieDrill = (label: string) => { const card = coCards.value.slice(1).find((c) => c.name === label); if (card?.drill) drillCompany(card.drill); };
/* 组别卡右上悬浮「明细」：代入当前下钻公司＋该组别跳接待明细列表（公司/组别两条件在列表可见可改，行数与卡片接待会话数对账相等） */
const pickListDetail = (card: CoCard) => {
  const co = companyDetail.value;
  f.value.cos = co ? [co] : [];
  f.value.grp = card.name;
  props.onNav?.('list');
};
/* 总览卡/类型卡/编码行点击：代入对应条件跳售后列表。看板与列表同一售后单池实测口径，
   会话卡带「非静默售后」（静默＝无会话，故非静默＝有会话，条件在列表可见可改）、打标卡带打标态、
   类型/编码卡带「客服标签」来源（+当前平台）；静默单承接打标不入会话口径，故钻取恒带「非静默售后」保计数对账相等 */
const jumpBase = () => (csPlatIsAll(f.value.plat) ? {} : { platform: f.value.plat });
const pickSessions = () => props.onPickAfter?.({ ...jumpBase(), silent: '非静默售后' });
const pickTagged = (tagged: string) => props.onPickAfter?.({ ...jumpBase(), tagged, silent: '非静默售后' });
/* 无需打标口径悬浮提示：合计横幅标签旁 info icon，悬浮出气泡（.qc-seg-tip 语言） */
const noNeedTip = ref<{ x: number; y: number } | null>(null);
const openNoNeedTip = (e: MouseEvent) => {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  noNeedTip.value = { x: rect.left + rect.width / 2, y: rect.top - 8 };
};

/* ---------- 打标排行看板：编码 TOP10 行式 / 问题类型卡片栅格；点击代入售后单查询条件跳转 ---------- */
const codeRank = computed(() => csCodeRank(f.value, 10));
const typeRank = computed(() => csTypeRank(f.value));
const typeColor = (t: string) => PROBLEM_TYPE_COLOR[t] ?? '#4f7cff';
const pickCode = (code: string) => props.onPickAfter?.({ ...jumpBase(), kw: code, src: '客服标签', silent: '非静默售后' });
const pickType = (type: string) => props.onPickAfter?.({ ...jumpBase(), ptype: type, src: '客服标签', silent: '非静默售后' });
const typeTotal = computed(() => typeRank.value.reduce((s, r) => s + r.count, 0));

/* 大类/小类下钻（2026-11-13 用户指令恢复）：默认大类卡阵，点大类卡下钻其小类卡阵（标题＝返回钮+大类名）；
   大类态每卡右上悬浮「明细」纯文字钮代入该大类跳售后列表（卡片本身点击＝下钻，明细钮 @click.stop 阻止冒泡） */
const typeDetail = ref<string | null>(null);
const subRank = computed(() => (typeDetail.value ? csTypeSubRank(f.value, typeDetail.value) : []));
const subTotal = computed(() => subRank.value.reduce((s, r) => s + r.count, 0));
const pickSub = (sub: string) => {
  if (!typeDetail.value) return;
  props.onPickAfter?.({ ...jumpBase(), ptype: typeDetail.value, sub, src: '客服标签', silent: '非静默售后' });
};

/* 编码排行展开：行首 caret 展开该编码下问题类型数量与占比（子行语言同图二小类行）；点子行代入编码+类型跳售后单 */
const codeOpen = ref<string[]>([]);
const toggleCode = (code: string) => {
  codeOpen.value = codeOpen.value.includes(code) ? codeOpen.value.filter((c) => c !== code) : [...codeOpen.value, code];
};
const codeTypeMap = computed(() => {
  const m = new Map<string, CsCodeTypeRow[]>();
  for (const r of codeRank.value) m.set(r.code, csCodeTypeRank(f.value, r.code));
  return m;
});
const codeTypesOf = (code: string) => codeTypeMap.value.get(code) ?? [];
const pickCodeType = (code: string, type: string) => props.onPickAfter?.({ ...jumpBase(), kw: code, ptype: type, src: '客服标签', silent: '非静默售后' });
watch(f, () => { codeOpen.value = []; typeDetail.value = null; companyDetail.value = null; coSearch.value = ''; }, { deep: true });
/* 子行平台堆叠条：段色同平台口径；整条悬浮出气泡（.qc-seg-tip 语言同图二模块）一次列出该类型各平台次数与占比 */
const CS_PLAT_COLORS: Record<string, string> = {
  天猫: '#f2555f', 拼多多: '#ff9f43', 抖音: '#5b6472', 京东: '#4f7cff', 淘宝: '#9b6bff', 快手: '#2ec7a5',
};
const typeTip = ref<{ x: number; y: number; type: string; items: { pl: Platform; count: number; pct: string }[] } | null>(null);
const openTypeTip = (e: MouseEvent, t: CsCodeTypeRow) => {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  typeTip.value = {
    x: rect.left + rect.width / 2,
    y: rect.top - 8,
    type: t.type,
    items: t.plats.map((p) => ({ pl: p.pl as Platform, count: p.count, pct: `${t.count ? ((p.count / t.count) * 100).toFixed(1) : '0.0'}%` })),
  };
};

/* ---------- 二级列表：窗口累计口径；售后数据/标签数据两复合列各挂指标气泡（列头点击出浮层选指标＋升降序），三态循环同店铺列表 ---------- */
type CsSortKey = 'silent' | 'sessions' | 'noNeed' | 'silentTagged' | 'silentRate' | 'tagged' | 'rate';
type CsSortCol = 'data' | 'tag';
const CS_SORT_GROUPS: Record<CsSortCol, { key: CsSortKey; label: string }[]> = {
  data: [{ key: 'silent', label: '静默' }, { key: 'sessions', label: '非静默' }, { key: 'noNeed', label: '无需打标' }],
  tag: [{ key: 'silentTagged', label: '静默打标数' }, { key: 'silentRate', label: '静默打标率' }, { key: 'tagged', label: '非静默打标数' }, { key: 'rate', label: '非静默打标率' }],
};
const sortDim = ref<CsSortKey | null>('sessions');
const sortDir = ref<'desc' | 'asc'>('desc');
const toggleSort = (k: CsSortKey) => {
  if (sortDim.value === k) {
    if (sortDir.value === 'desc') sortDir.value = 'asc';
    else { sortDim.value = null; sortDir.value = 'desc'; }
  } else { sortDim.value = k; sortDir.value = 'desc'; }
  page.value = 1;
};
const setSort = (k: CsSortKey, desc: boolean) => { sortDim.value = k; sortDir.value = desc ? 'desc' : 'asc'; page.value = 1; };
const clearSort = () => { sortDim.value = null; sortDir.value = 'desc'; page.value = 1; };
const sortState = (k: CsSortKey | null): 'none' | 'desc' | 'asc' => (!k || sortDim.value !== k ? 'none' : sortDir.value);
/* 各 scope 列当前排序指标：未排序或排序键不属于本列时为 null（列头灰双箭、气泡无选中项） */
const colMetric = (c: CsSortCol): CsSortKey | null => (sortDim.value && CS_SORT_GROUPS[c].some((m) => m.key === sortDim.value) ? sortDim.value : null);
const openPickCol = ref<CsSortCol | null>(null);
const onPickMetric = (k: CsSortKey) => { toggleSort(k); openPickCol.value = null; };
const onPickDir = (k: CsSortKey, desc: boolean) => {
  if (sortDim.value === k && sortDir.value === (desc ? 'desc' : 'asc')) clearSort();
  else setSort(k, desc);
  openPickCol.value = null;
};
const onPickDoc = (e: MouseEvent) => { if (openPickCol.value && !(e.target as Element).closest('.qc-pick-th')) openPickCol.value = null; };
onMounted(() => document.addEventListener('mousedown', onPickDoc));
onBeforeUnmount(() => document.removeEventListener('mousedown', onPickDoc));
const sortVal = (r: CsAgentRow, k: CsSortKey): number => ({
  silent: r.silent,
  sessions: r.sessions,
  noNeed: r.noNeed,
  silentTagged: r.silentTagged,
  silentRate: r.silentRate,
  tagged: r.tagged,
  rate: r.rate,
}[k]);
const listRows = computed(() => {
  const k = sortDim.value;
  if (!k) return rows.value.slice();
  return rows.value.slice().sort((a, b) => (sortDir.value === 'desc' ? sortVal(b, k) - sortVal(a, k) : sortVal(a, k) - sortVal(b, k)));
});
const page = ref(1);
const pageSize = ref(20);
const jumpVal = ref('1');
const pageCount = computed(() => Math.max(1, Math.ceil(listRows.value.length / pageSize.value)));
const pageRows = computed(() => listRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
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
watch(applied, () => { page.value = 1; jumpVal.value = '1'; }, { deep: true });
watch(page, (v) => { jumpVal.value = String(v); });

/* ---------- 接待明细公司/组别筛选：同看板10公司维度（公司单选＋组别随公司联动），与看板组别卡「明细」代入条件同源；控件写草稿 draft，点查询提交 applied ---------- */
const coOptions = ['全部', ...CS_BOARD_COMPANIES];
const coSelVal = computed(() => draft.value.cos[0] ?? '全部');
const onCoSel = (v: string) => { draft.value.cos = v === '全部' ? [] : [v]; draft.value.grp = ''; };
const grpOptions = computed(() => ['全部', ...(coSelVal.value === '全部' ? Object.values(CS_BOARD_GROUPS).flat() : (CS_BOARD_GROUPS[coSelVal.value] ?? []))]);
const onGrpSel = (v: string) => { draft.value.grp = v === '全部' ? '' : v; };
/* 查询：把草稿条件提交为已应用，列表据此刷新并回到第 1 页 */
const runQuery = () => { applied.value = cloneFilter(draft.value); };

/* ---------- 操作列「关联售后单」：代入客服名称跳售后列表查询（不弹窗）；平台取已应用 applied.plat，与当前查询结果一致 ---------- */
const pickAgent = (row: CsAgentRow) => props.onPickAfter?.({ ...(csPlatIsAll(applied.value.plat) ? {} : { platform: applied.value.plat }), agent: row.name, silent: '非静默售后' });

/* ---------- 操作列「查看会话」：开该客服接待会话的聊天记录（会话源同售后列表，左栏可同编码切换） ---------- */
const csSess = ref<{ name: string; id: string } | null>(null);
const csSessData = computed(() => (csSess.value ? csAgentSessions(csSess.value.name) : null));
const openCsSession = (row: CsAgentRow) => {
  const first = csAgentSessions(row.name).sessions[0];
  if (first) csSess.value = { name: row.name, id: first.id };
};
const onCsSessHits = (id: string, hits: ChatHit[]) => patchOnlineSession(id, hits);
</script>

<template>
  <div class="qc-ss-page qc-cs-page">
    <!-- 一级：客服指标看板 -->
    <div v-if="tier === 'board'" class="qc-rv-ov">
      <!-- 页标题行：左标题＋右查询条件（平台/接待类型）＋时间范围日历区间（公司/客服姓名条件已下线，改由总览下方「各公司打标数据」横向呈现各公司） -->
      <div class="qc-cs-topbar">
        <div class="qc-cs-page-title">接待看板</div>
        <div class="qc-cs-topbar-right">
          <div class="qc-rv-ov-tools qc-cs-ov-tools">
            <BubbleSelect class-name="sg-select qc-cs-plat-sel" :value="f.plat" :options="CS_PLAT_OPTIONS" @change="(v: string) => (f.plat = v)" />
            <BubbleSelect class-name="sg-select qc-cs-rt-sel" :value="f.rtype" :options="CS_RTYPE_OPTIONS" @change="(v: string) => (f.rtype = v)" />
          </div>
          <QcDateRangePicker :custom="f.range" :on-change="(d: DateRange) => (f.range = d)" :min="CS_RANGE_FULL.start" :max="CS_RANGE_FULL.end" />
        </div>
      </div>
      <div class="qc-ov-panel">
        <!-- 各公司打标数据：合计横幅（承接原客服指标总览聚合与钻取）＋每行两公司复合卡阵（搜索＋限高内滚动，十公司可浏览）＋右侧公司占比饼图；点公司卡/扇区下钻组别 -->
        <div class="qc-cs-company">
          <div class="qc-sec-head co-head">
            <div class="qc-sec-title qc-cs-type-title">
              <template v-if="companyDetail">
                <button type="button" class="qc-detail-back" title="返回全部公司" @click="backToCompanies">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 6l-6 6 6 6" /></svg>
                </button>
                <b class="qc-detail-name">{{ companyDetail }}</b>
              </template>
              <template v-else>各公司打标数据</template>
            </div>
            <span class="co-search">
              <svg class="co-search-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /></svg>
              <input v-model="coSearch" class="co-search-input" :placeholder="companyDetail ? '搜索组别' : '搜索公司'">
              <button v-if="coSearch" type="button" class="co-search-clear" title="清除搜索" @click="coSearch = ''">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </span>
          </div>
          <div class="co-sum">
            <span class="co-sum-id">
              <b class="co-sum-name">合计<span class="co-total-badge">全部</span></b>
              <span class="co-sum-meta">{{ coCards[0].meta }}</span>
            </span>
            <span class="co-m co-m-sess co-m-click" title="当前筛选下客服接待的售后会话总数 · 点击查看对应售后单" @click="pickSessions"><i>售后会话数</i><b>{{ coCards[0].m.sessions.toLocaleString() }}</b></span>
            <span class="co-m"><span class="co-m-lb"><i>无需打标会话数</i><span class="co-noneed-ico" @mouseenter="openNoNeedTip" @mouseleave="noNeedTip = null"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></svg></span></span><b class="co-noneed">{{ coCards[0].m.noNeed.toLocaleString() }}</b></span>
            <span class="co-m co-m-click" title="非静默接待中客服已完成打标的会话数 · 点击查看对应售后单" @click="pickTagged('已打标')"><i>非静默打标数</i><b>{{ coCards[0].m.taggedNonSilent.toLocaleString() }}</b></span>
            <span class="co-m co-m-rate co-m-click" title="非静默打标率 = 非静默打标数 ÷（售后会话数 − 无需打标会话数）· 点击查看对应售后单" @click="pickSessions"><i>非静默打标率</i><b class="co-rate-non">{{ coCards[0].m.rateNonSilent.toFixed(1) }}%</b><span class="co-bar co-bar-non"><i :style="{ width: coCards[0].m.rateNonSilent + '%' }" /></span></span>
            <span class="co-m co-m-silent-start" :title="`静默售后单量 ${coCards[0].m.silentTotal.toLocaleString()} · 承接公司主动打标 ${coCards[0].m.taggedSilent.toLocaleString()}`"><i>静默打标数</i><b>{{ coCards[0].m.taggedSilent.toLocaleString() }}</b></span>
            <span class="co-m co-m-rate" title="静默打标率 = 静默打标数 ÷ 静默售后单量"><i>静默打标率</i><b class="co-rate-silent">{{ coCards[0].m.rateSilent.toFixed(1) }}%</b><span class="co-bar"><i :style="{ width: coCards[0].m.rateSilent + '%' }" /></span></span>
          </div>
          <div class="co-body">
            <!-- 左：每行两公司复合卡（收紧）；打标/未打标各自「数·率」同格并置＋占比条；点公司卡下钻组别 -->
            <div class="co-cards">
              <div
                v-for="card in coStripCards"
                :key="card.key"
                class="co-card"
                :class="{ 'co-card-drill': card.drill }"
                :title="card.drill ? `点击查看「${card.name}」各组打标数据` : `${card.name} · 打标指标`"
                @click="card.drill && drillCompany(card.drill)"
              >
                <div class="co-card-head">
                  <i v-if="card.color" class="co-dot" :style="{ background: card.color }" />
                  <b class="co-card-name">{{ card.name }}</b>
                  <span class="co-card-meta">{{ card.meta }}</span>
                  <span v-if="card.drill" class="co-card-go">各组
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                  </span>
                  <a v-else class="co-card-detail" title="带入公司＋组别查看接待明细" @click.stop="pickListDetail(card)">明细</a>
                </div>
                <div class="co-card-base">
                  <span class="co-m co-m-sess"><i>售后会话数</i><b>{{ card.m.sessions.toLocaleString() }}</b></span>
                  <span class="co-m" title="无需打标会话数 · 豁免打标，已从非静默打标率分母排除"><i>无需打标</i><b class="co-noneed">{{ card.m.noNeed.toLocaleString() }}</b></span>
                </div>
                <div class="co-card-pair">
                  <span class="co-cell" title="非静默＝有会话接待售后单 · 客服已打标会话数；率＝打标数 ÷（售后会话数 − 无需打标）">
                    <i>非静默打标</i>
                    <span class="co-cell-v"><b>{{ card.m.taggedNonSilent.toLocaleString() }}</b><em class="co-rate-non">{{ card.m.rateNonSilent.toFixed(1) }}%</em></span>
                    <span class="co-bar co-bar-non"><i :style="{ width: card.m.rateNonSilent + '%' }" /></span>
                  </span>
                  <span class="co-cell" title="非静默未打标＝需打标会话中尚未打标；率＝未打标数 ÷（售后会话数 − 无需打标）">
                    <i>非静默未打标</i>
                    <span class="co-cell-v"><b>{{ card.m.untaggedNonSilent.toLocaleString() }}</b><em class="co-rate-un">{{ card.m.rateUntaggedNonSilent.toFixed(1) }}%</em></span>
                    <span class="co-bar co-bar-un"><i :style="{ width: card.m.rateUntaggedNonSilent + '%' }" /></span>
                  </span>
                </div>
                <div class="co-card-foot" :title="`静默售后单量 ${card.m.silentTotal.toLocaleString()} · 承接公司主动打标 ${card.m.taggedSilent.toLocaleString()}`">
                  <i>静默打标</i>
                  <b>{{ card.m.taggedSilent.toLocaleString() }}</b>
                  <em class="co-rate-silent">{{ card.m.rateSilent.toFixed(1) }}%</em>
                  <span class="co-bar co-bar-silent"><i :style="{ width: card.m.rateSilent + '%' }" /></span>
                </div>
              </div>
              <div v-if="!coStripCards.length" class="co-cards-empty">未找到匹配的{{ companyDetail ? '组别' : '公司' }}，请调整搜索关键词</div>
            </div>
            <!-- 右：公司占比饼图（环形＋图例直标数值·占比），指标可切换；恒取全量（不受卡阵搜索影响），公司扇区/图例可点下钻组别 -->
            <div class="co-pie">
              <div class="co-pie-head">
                <span class="co-pie-title">{{ companyDetail ? '组别占比' : '公司占比' }}</span>
                <BubbleSelect class-name="sg-select co-pie-sel" :options="coPieMetricOpts" :value="coPieMetricLabel" @change="setPieMetric" />
              </div>
              <PieChart :items="coPieItems" :drillable="!companyDetail" :on-drill="pieDrill" :total-label="coPieMetricLabel" show-value value-unit="" />
            </div>
          </div>
        </div>

        <div class="qc-ov-divider" />
        <!-- 客服标签数据：总览下方全宽；默认大类卡阵，点大类下钻小类；大类卡右上悬浮「明细」代入跳售后单 -->
        <div class="qc-cs-rank qc-cs-typeband">
          <div class="qc-sec-head">
            <div class="qc-sec-title qc-cs-type-title">
              <template v-if="typeDetail">
                <button type="button" class="qc-detail-back" title="返回全部大类" @click="typeDetail = null">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 6l-6 6 6 6" /></svg>
                </button>
                <b class="qc-detail-name">{{ typeDetail }}</b>
              </template>
              <template v-else>客服标签数据</template>
            </div>
          </div>
          <div class="qc-flat-grid cols-4 qc-cs-type-cards">
            <template v-if="!typeDetail">
              <div v-for="r in typeRank" :key="r.type" class="flat-card type-card" :title="`问题类型「${r.type}」· 客服打标 ${r.count.toLocaleString()} 次 · 点击查看问题小类`" @click="typeDetail = r.type">
                <button type="button" class="qc-card-detail" title="选中该问题类型进入列表" @click.stop="pickType(r.type)">明细</button>
                <div class="k"><i class="type-dot" :style="{ background: typeColor(r.type) }" />{{ r.type }}</div>
                <div class="v">{{ r.count.toLocaleString() }}<span class="dept-pct">{{ typeTotal ? ((r.count / typeTotal) * 100).toFixed(1) : '0.0' }}%</span></div>
              </div>
              <div v-if="!typeRank.length" class="qc-cs-rank-empty">暂无数据，请调整筛选条件</div>
            </template>
            <template v-else>
              <div v-for="r in subRank" :key="r.sub" class="flat-card type-card" :title="`问题小类「${r.sub}」· 客服打标 ${r.count.toLocaleString()} 次 · 点击查看对应售后单`" @click="pickSub(r.sub)">
                <div class="k"><i class="type-dot" :style="{ background: typeColor(typeDetail) }" />{{ r.sub }}</div>
                <div class="v">{{ r.count.toLocaleString() }}<span class="dept-pct">{{ subTotal ? ((r.count / subTotal) * 100).toFixed(1) : '0.0' }}%</span></div>
              </div>
              <div v-if="!subRank.length" class="qc-cs-rank-empty">该大类暂无问题小类命中</div>
            </template>
          </div>
        </div>

        <div class="qc-ov-divider" />
        <!-- 售后接待趋势与问题编码排行同行等分；编码行点击代入查询条件进入售后单列表 -->
        <div class="qc-cs-trendrow">
          <div class="qc-cs-trend">
            <div class="qc-sec-head">
              <div class="qc-sec-title">售后接待趋势</div>
              <div class="qc-range-toggle qc-cs-scope">
                <button
                  v-for="s in CS_TREND_SCOPES"
                  :key="s.key"
                  type="button"
                  :class="trendScope === s.key ? 'active' : ''"
                  @click="trendScope = s.key"
                >{{ s.label }}</button>
              </div>
            </div>
            <ProblemTrendChart :labels="CS_DAY_LABELS" :series="recvTrend.series" :bars="trendBars" :height="560" :area="false" fine />
          </div>
          <div class="qc-cs-rank">
            <div class="qc-sec-head">
              <div class="qc-sec-title">问题编码排行</div>
            </div>
            <!-- 编码行：行首 caret 展开该编码下问题类型构成（子行同图二小类行语言）；行身点击仍代入编码跳售后单 -->
            <template v-for="(r, i) in codeRank" :key="r.code">
              <div class="top-row qc-cs-rank-row" :title="`商品编码 ${r.code} · 客服打标 ${r.count.toLocaleString()} 次 · 点击查看对应售后单`" @click="pickCode(r.code)">
                <button
                  type="button"
                  class="qc-cs-rank-caret"
                  :class="{ open: codeOpen.includes(r.code) }"
                  :title="codeOpen.includes(r.code) ? `收起「${r.code}」问题类型构成` : `展开「${r.code}」问题类型构成`"
                  @click.stop="toggleCode(r.code)"
                >
                  <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
                </button>
                <span class="top-rank" :class="i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : ''">{{ i + 1 }}</span>
                <span class="top-info">
                  <span class="n">{{ r.name || r.code }}</span>
                  <span class="m mono">{{ r.code }}</span>
                </span>
                <span class="qc-cs-rank-metric"><i>客服打标</i><b>{{ r.count.toLocaleString() }}</b><i>次</i></span>
                <span v-if="codeOpen.includes(r.code)" class="qc-cs-rank-pct">100.0%</span>
              </div>
              <div v-if="codeOpen.includes(r.code)" class="qc-cs-rank-subs">
                <div
                  v-for="t in codeTypesOf(r.code)"
                  :key="t.type"
                  class="qc-cs-rank-sub"
                  :title="`问题类型「${t.type}」· 该编码下打标 ${t.count.toLocaleString()} 次 · 点击查看对应售后单`"
                  @click="pickCodeType(r.code, t.type)"
                >
                  <span class="qc-cs-sub-tag">{{ t.type }}</span>
                  <span class="qc-cs-rank-bar sub" @mouseenter="openTypeTip($event, t)" @mouseleave="typeTip = null">
                    <i
                      v-for="p in t.plats"
                      :key="p.pl"
                      :style="{ width: `${r.count ? ((p.count / r.count) * 100).toFixed(2) : 0}%`, background: CS_PLAT_COLORS[p.pl] ?? '#4f7cff' }"
                    />
                  </span>
                  <span class="top-val"><b>{{ t.count.toLocaleString() }}</b><i>次</i></span>
                  <span class="qc-cs-rank-pct">{{ r.count ? ((t.count / r.count) * 100).toFixed(1) : '0.0' }}%</span>
                </div>
                <div v-if="!codeTypesOf(r.code).length" class="qc-cs-rank-empty">该编码暂无问题类型命中</div>
              </div>
            </template>
            <div v-if="!codeRank.length" class="qc-cs-rank-empty">暂无数据，请调整筛选条件</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 二级：客服接待明细列表 -->
    <section v-else class="qc-ss-sec">
      <div class="qc-sec-head qc-cs-list-head">
        <div class="qc-sec-title">
          <b class="qc-detail-name">接待明细</b>
        </div>
      </div>
      <div class="sg-filter">
        <div class="sg-grid">
          <div class="sg-field">
            <label>公司</label>
            <BubbleSelect class-name="sg-select" :value="coSelVal" :options="coOptions" @change="onCoSel" />
          </div>
          <div class="sg-field">
            <label>组别</label>
            <BubbleSelect class-name="sg-select" :value="draft.grp || '全部'" :options="grpOptions" @change="onGrpSel" />
          </div>
          <div class="sg-field">
            <label>客服</label>
            <span class="sg-inputwrap">
              <input
                class="sg-input"
                placeholder="输入客服姓名搜索"
                :value="draft.agent"
                @input="draft.agent = ($event.target as HTMLInputElement).value"
              >
              <button v-if="draft.agent" type="button" class="sg-clear" title="清除" @click="draft.agent = ''">
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
              </button>
            </span>
          </div>
          <div class="sg-field">
            <label>平台</label>
            <BubbleSelect class-name="sg-select" :value="draft.plat" :options="CS_PLAT_OPTIONS" @change="(v: string) => (draft.plat = v)" />
          </div>
          <div class="sg-field">
            <label>接待类型</label>
            <BubbleSelect class-name="sg-select" :value="draft.rtype" :options="CS_RTYPE_OPTIONS" @change="(v: string) => (draft.rtype = v)" />
          </div>
          <div class="sg-field sg-field-action">
            <button type="button" class="sg-query-btn" @click="runQuery">查询</button>
          </div>
        </div>
      </div>
      <table class="qc-rv-table qc-cs-table">
        <thead>
          <tr>
            <th>客服名称</th>
            <th>组别</th>
            <SortTh
              v-for="col in (['data', 'tag'] as const)" :key="col"
              class="qc-pick-th"
              :label="col === 'data' ? '售后数据' : '标签数据'"
              :state="sortState(colMetric(col))"
              @sort="openPickCol = openPickCol === col ? null : col"
            >
              <span v-if="col === 'tag'" class="qc-cs-tag-hint">打标数／打标率</span>
              <span v-if="openPickCol === col" class="qc-sort-pick-menu">
                <span
                  v-for="m in CS_SORT_GROUPS[col]" :key="m.key"
                  class="qc-sort-pick-opt" :class="{ active: m.key === colMetric(col) }"
                  @click.stop="onPickMetric(m.key)"
                >
                  {{ m.label }}
                  <span class="qc-sort-pick-dir">
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'asc' }" @click.stop="onPickDir(m.key, false)">升序</span>
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'desc' }" @click.stop="onPickDir(m.key, true)">降序</span>
                  </span>
                </span>
                <span v-if="sortState(colMetric(col)) !== 'none'" class="qc-sort-pick-clear" @click.stop="clearSort(); openPickCol = null">清除排序</span>
              </span>
            </SortTh>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in pageRows" :key="r.agentId">
            <td>
              <div class="qc-cs-name">{{ r.name }}</div>
              <div class="qc-cs-sub">{{ r.company }}</div>
              <div class="qc-cs-sub">{{ r.rtype }}</div>
            </td>
            <td class="qc-cs-cell">{{ r.group }}</td>
            <td class="qc-cs-info qc-cs-sess">
              <div title="静默接待会话数（买家发起售后但未发言，仍挂接待客服）"><span class="lb">静默</span><b>{{ r.silent.toLocaleString() }}</b></div>
              <div title="非静默接待会话数（买家有发言的售后接待会话）"><span class="lb">非静默</span><b>{{ r.sessions.toLocaleString() }}</b></div>
              <div title="无需打标会话数（非静默中豁免打标，已从打标率分母排除）"><span class="lb">无需打标</span><b>{{ r.noNeed.toLocaleString() }}</b></div>
            </td>
            <td class="qc-cs-info qc-cs-tag">
              <div class="qc-cs-tag-row" title="静默售后：打标数与打标率（率＝静默打标数÷静默会话数，静默无无需打标）">
                <span class="scope">静默</span>
                <b class="cnt">{{ r.silentTagged.toLocaleString() }}</b>
                <b class="rt rt-silent">{{ r.silentRate.toFixed(1) }}%</b>
              </div>
              <div class="qc-cs-tag-row" title="非静默售后：打标数与打标率（率＝非静默打标数÷（非静默会话数−无需打标））">
                <span class="scope">非静默</span>
                <b class="cnt">{{ r.tagged.toLocaleString() }}</b>
                <b class="rt rt-non">{{ r.rate.toFixed(1) }}%</b>
              </div>
            </td>
            <td class="qc-rv-op">
              <div class="qc-op-col">
                <a @click="pickAgent(r)">关联售后单</a>
                <a @click="openCsSession(r)">查看会话</a>
              </div>
            </td>
          </tr>
          <tr v-if="!listRows.length">
            <td colspan="5">
              <div class="sg-empty-wrap">
                <div class="sg-empty-icon">◌</div>
                <div>暂无数据，请调整筛选条件</div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="pageCount > 1" class="ib-pagination">
        <div class="ib-pageinfo">共 {{ listRows.length }} 条</div>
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
    </section>
  </div>
  <Teleport to="body">
    <div v-if="typeTip" class="qc-seg-tip" :style="{ left: `${typeTip.x}px`, top: `${typeTip.y}px` }">
      <span class="hd">{{ typeTip.type }}</span>
      <span v-for="it in typeTip.items" :key="it.pl" class="ln">
        <PlatLogo :platform="it.pl" />
        <span class="nm">{{ it.pl }}</span>
        <span class="vl">{{ it.count }} 次</span>
        <span class="pc">{{ it.pct }}</span>
      </span>
    </div>
    <div v-if="noNeedTip" class="qc-seg-tip qc-noneed-tip" :style="{ left: `${noNeedTip.x}px`, top: `${noNeedTip.y}px` }">因特殊原因导致无法打标的会话数据，打标率计算时，会排除该项</div>
  </Teleport>
  <ChatFullModal
    v-if="csSess && csSessData"
    :sessions="csSessData.sessions"
    :current-id="csSess.id"
    :on-nav="(id: string) => csSess && (csSess = { ...csSess, id })"
    :on-close="() => (csSess = null)"
    :on-update-hits="onCsSessHits"
    :cs-tag-map="csSessData.csTagMap"
    show-sub
  />
</template>

<style scoped>
/* 页标题行：左标题＋右整排查询条件与时间范围（2026-11-15 用户指令：查询条件自指标面板头行移置页头行右端，时间范围保持最右） */
.qc-cs-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.qc-cs-topbar-right { display: flex; align-items: center; justify-content: flex-end; gap: 12px; flex-wrap: wrap; row-gap: 8px; min-width: 0; }
/* 页头查询条件：全局 .sg-select 为 width:100%，此处须定宽否则控件均分整行；
   .qc-sec-head .sg-select 全局规格为 112px/32px，定宽须提权覆盖 */
.qc-cs-ov-tools { flex-wrap: wrap; row-gap: 8px; }
/* 离开 .qc-sec-head 后失去其 32px/8 圆角压缩规格（基础 .sg-select 为 40px/10 圆角），页内镜像同规格保证与时间范围触发器齐平 */
.qc-cs-ov-tools .sg-select { flex: none; height: 32px; padding: 0 12px; border: 1px solid #e4e8ef; border-radius: 8px; background: #fff; }
.qc-cs-ov-tools .sg-select :deep(.bselect-trigger) { font-size: 12px; color: #445066; }
/* 平台/接待类型两条件等宽 170px：高 32px/白底/8 圆角/12px 字全同，与时间范围触发器齐平（公司/客服姓名条件已下线） */
.qc-cs-ov-tools .sg-select.qc-cs-plat-sel,
.qc-cs-ov-tools .sg-select.qc-cs-rt-sel { width: 170px; }
.qc-cs-page-title { font-size: 16px; font-weight: 700; color: #232b3a; }
/* 二级列表标题行：页标题（独立二级路由，无返回钮） */
.qc-cs-list-head { margin-bottom: 12px; }
/* 接待明细筛选五条件（公司/组别/客服/平台/接待类型）＋查询按钮：宽视口五条件等分＋末列自适应按钮，窄视口沿用全局两列回绕 */
@media (min-width: 1301px) { .qc-cs-page .sg-filter .sg-grid { grid-template-columns: repeat(5, minmax(0, 1fr)) auto; } }
/* 查询按钮格：无标签，底边与同行控件对齐；按钮实心主色，hover 提亮（同模块 .btn.primary 口径） */
.qc-cs-page .sg-field-action { display: flex; align-items: flex-end; }
.qc-cs-page .sg-query-btn { height: 40px; padding: 0 26px; border: none; border-radius: 10px; background: var(--color-primary); color: #fff; font-size: var(--fs-base); font-weight: var(--fw-medium); cursor: pointer; white-space: nowrap; transition: background 0.15s; }
.qc-cs-page .sg-query-btn:hover { background: var(--color-primary-hover); }
/* 明细五列定宽栅格（fixed 布局列序恒定，公司并入名称副行）：名称/组别/售后数据/标签数据/操作 */
.qc-cs-table.qc-rv-table th:nth-child(1) { width: 24%; }
.qc-cs-table.qc-rv-table th:nth-child(2) { width: 12%; }
.qc-cs-table.qc-rv-table th:nth-child(3) { width: 22%; }
.qc-cs-table.qc-rv-table th:nth-child(4) { width: 26%; }
.qc-cs-table.qc-rv-table th:nth-child(5) { width: 16%; }
/* 列表单元格字号统一走规范 token（12px 表体，主文 medium/#445066，副行 #8891a2） */
.qc-cs-name { font-size: var(--fs-aux); font-weight: var(--fw-medium); color: var(--color-text-2); line-height: 20px; }
.qc-cs-sub { font-size: var(--fs-aux); color: #8891a2; line-height: 19px; }
.qc-cs-cell { font-size: var(--fs-aux); color: var(--color-text-2); line-height: 20px; }
/* 售后数据复合列：静默/非静默/无需打标三行（标签定宽贴最长四字「无需打标」＋值，逐行左对齐） */
.qc-cs-info > div { display: flex; align-items: baseline; gap: 6px; font-size: var(--fs-aux); color: var(--color-text-2); line-height: 20px; white-space: nowrap; }
.qc-cs-info .lb { flex: none; width: 52px; color: #8891a2; }
.qc-cs-info b { font-weight: var(--fw-semibold); color: #1f2329; font-variant-numeric: tabular-nums; }
/* 标签数据复合列：指标含义由列头同行一次性说明（浅灰小字「打标数／打标率」，不另起子表头行），
   表体仅 scope＋两值定宽右对齐成列（先数后率，率带%着色：非静默 primary／静默 slate） */
.qc-cs-tag-hint { font-size: 11px; font-weight: 400; color: #a3aab8; }
.qc-cs-info .qc-cs-tag-row { gap: 12px; }
.qc-cs-tag-row .scope { flex: none; width: 40px; color: #8891a2; }
.qc-cs-tag-row .cnt { flex: none; width: 56px; text-align: right; }
.qc-cs-tag-row .rt { flex: none; width: 48px; text-align: right; }
.qc-cs-tag-row .rt.rt-non { color: var(--color-primary); }
.qc-cs-tag-row .rt.rt-silent { color: #5b6472; }

/* 各公司打标数据：合计横幅（承接原客服指标总览聚合与钻取）＋每行两公司复合卡阵（搜索＋限高内滚动，十公司可浏览）＋右侧公司占比饼图。
   卡＝身份色点/名称/副行＋会话数大号＋无需打标＋非静默打标·未打标双格（数·率同置＋占比条）＋静默打标脚行；点公司卡下钻组别卡（标题返回钮）。
   白底描边轻阴影（不挂 .flat-card，避开面板灰底瓦）；合计横幅边缘微渐变区分聚合粒度；打标/未打标双格中缝发丝线分隔 */
.qc-cs-company { min-width: 0; container-type: inline-size; }
.qc-cs-company .qc-sec-head { margin-bottom: 10px; }
/* 标题行：左标题（或返回钮+公司名）＋右公司/组别搜索入口 */
.co-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.co-search { flex: none; display: inline-flex; align-items: center; gap: 6px; width: 220px; height: 32px; padding: 0 10px; background: #fff; border: 1px solid #e4e8ef; border-radius: 8px; transition: border-color 0.15s, box-shadow 0.15s; }
.co-search:focus-within { border-color: var(--color-primary); box-shadow: 0 0 0 3px rgba(79, 124, 255, 0.1); }
.co-search-ico { flex: none; color: #8891a2; }
.co-search-input { flex: 1; min-width: 0; border: none; outline: none; background: none; font-size: 12px; color: var(--color-text-2); }
.co-search-input::placeholder { color: #a3aab8; }
.co-search-clear { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; padding: 0; border: none; border-radius: 50%; background: #eef1f6; color: #8891a2; cursor: pointer; transition: background 0.15s, color 0.15s; }
.co-search-clear:hover { background: #e2e7f0; color: #445066; }
/* 合计横幅：左身份块＋右六指标横排（发丝竖线分隔），率带进度条；主色微渐变＋主色描边；非静默指标可点跳售后单 */
.co-sum {
  display: flex; align-items: center;
  background: radial-gradient(ellipse at top left, var(--color-primary-light-2) 0%, #fff 62%);
  border: 1px solid #d7e2fb; border-radius: 12px; box-shadow: 0 8px 28px rgba(26, 34, 56, 0.045);
  padding: 14px 18px; margin-bottom: 12px;
}
.co-sum-id { display: flex; flex-direction: column; gap: 3px; flex: none; min-width: 148px; padding-right: 18px; }
.co-sum-name { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 600; color: #202532; line-height: 20px; }
.co-sum-meta { font-size: 12px; color: #8891a2; line-height: 16px; }
/* 指标单元：小标签上＋值下；横幅发丝竖线分隔；会话数大号、合计横幅会话数着主色 */
.co-m { display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0; padding: 0 18px; }
.co-sum .co-m { border-left: 1px solid #f0f3f7; }
.co-m > i, .co-m-lb > i { font-style: normal; font-size: 11px; color: #8891a2; line-height: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.co-m-lb { display: flex; align-items: center; gap: 4px; min-width: 0; }
.co-noneed-ico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; color: #a3aab8; cursor: help; transition: color 0.15s; }
.co-noneed-ico:hover { color: var(--color-primary); }
.co-m > b { font-size: 16px; font-weight: 600; color: #1f2329; line-height: 20px; font-variant-numeric: tabular-nums; }
.co-m-sess > b { font-size: 22px; line-height: 26px; }
.co-sum .co-m-sess > b { color: var(--color-primary); }
.co-m > b.co-noneed { color: #f0a02c; }
.co-m-rate > b.co-rate-silent { color: #5b6472; }
.co-m-rate > b.co-rate-non { color: var(--color-primary); }
/* 横幅可点指标：悬浮标签与值着主色，承接原总览卡钻取语义 */
.co-m-click { cursor: pointer; }
.co-m-click:hover > b, .co-m-click:hover > i { color: var(--color-primary); }
.co-bar { display: block; height: 4px; margin-top: 3px; border-radius: 2px; background: #eef1f6; overflow: hidden; }
.co-bar > i { display: block; height: 100%; border-radius: 2px; background: #5b6472; transition: width 0.4s ease; }
.co-bar.co-bar-non > i { background: var(--color-primary); }
/* 双列：左公司复合卡阵自适应＋右占比饼图定宽 320px；窄容器（<1120px）纵向堆叠饼图移至下方 */
.co-body { display: flex; gap: 14px; align-items: stretch; }
/* 公司/组别卡阵：每行两卡，限高内滚动（自定义滚动条），十公司不撑长页面 */
.co-cards { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; align-content: start; max-height: 520px; overflow-y: auto; padding: 2px 6px 2px 2px; scrollbar-width: thin; scrollbar-color: #c7d6fb #f5f8ff; }
.co-cards::-webkit-scrollbar { width: 8px; height: 8px; }
.co-cards::-webkit-scrollbar-track { background: #f5f8ff; border-radius: 4px; }
.co-cards::-webkit-scrollbar-thumb { background: #c7d6fb; border-radius: 4px; }
.co-cards::-webkit-scrollbar-thumb:hover { background: var(--color-primary); }
.co-cards-empty { grid-column: 1 / -1; padding: 28px 0; text-align: center; font-size: 13px; color: var(--color-text-3); }
/* 复合公司卡：白底描边轻阴影（同合计横幅语言）；头身份行＋会话/无需打标基线＋打标·未打标双格（数·率同置＋占比条）＋静默打标脚行 */
.co-card { display: flex; flex-direction: column; gap: 6px; background: #fff; border: 1px solid #e8ebf1; border-radius: 12px; box-shadow: 0 6px 20px rgba(26, 34, 56, 0.04); padding: 10px 13px; transition: box-shadow 0.18s, border-color 0.18s, transform 0.18s; }
.co-card-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.co-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.co-card-name { flex: none; max-width: 62%; font-size: 13px; font-weight: 600; color: #202532; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.co-card-meta { flex: 1; min-width: 0; font-size: 11px; color: #8891a2; line-height: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.co-card-go { flex: none; display: inline-flex; align-items: center; gap: 2px; font-size: 12px; font-weight: 500; color: #1f2329; opacity: 0; transition: opacity 0.15s, color 0.15s; }
.co-card-go svg { width: 12px; height: 12px; }
.co-card-drill { cursor: pointer; }
.co-card-drill:hover { border-color: #c7d6fb; box-shadow: 0 10px 28px rgba(26, 34, 56, 0.09); transform: translateY(-1px); }
.co-card-drill:hover .co-card-go { opacity: 1; color: var(--color-primary); }
/* 组别卡（不可下钻）右上悬浮「明细」纯文字钮：默认黑、悬浮蓝，点击代入公司＋组别跳接待明细；卡体本身不可点 */
.co-card-detail { flex: none; font-size: 12px; font-weight: 500; color: #1f2329; opacity: 0; pointer-events: none; cursor: pointer; transition: opacity 0.15s, color 0.15s; }
.co-card:hover .co-card-detail { opacity: 1; pointer-events: auto; }
.co-card-detail:hover { color: var(--color-primary); }
/* 基线：接待会话数（大号）＋无需打标，左对齐两格；两格数值行高一致（22px）使列等高，flex-end 下标签顶缘与数值底缘同时对齐 */
.co-card-base { display: flex; align-items: flex-end; gap: 16px; padding-bottom: 6px; border-bottom: 1px solid #f0f3f7; }
.co-card-base .co-m { flex: none; padding: 0; gap: 2px; }
.co-card-base .co-m > b { font-size: 15px; line-height: 22px; }
.co-card-base .co-m-sess > b { font-size: 18px; line-height: 22px; }
/* 打标·未打标双格：各「数·率」同格并置＋占比条；两格等分，中缝发丝线 */
.co-card-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.co-cell { display: flex; flex-direction: column; gap: 3px; min-width: 0; padding: 0 12px; }
.co-cell:first-child { padding-left: 0; border-right: 1px solid #f0f3f7; }
.co-cell:last-child { padding-right: 0; }
.co-cell > i { font-style: normal; font-size: 11px; color: #8891a2; line-height: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.co-cell-v { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.co-cell-v > b { font-size: 15px; font-weight: 600; color: #1f2329; line-height: 19px; font-variant-numeric: tabular-nums; }
.co-cell-v > em { font-style: normal; font-size: 12px; font-weight: 600; line-height: 16px; font-variant-numeric: tabular-nums; }
.co-rate-non { color: var(--color-primary); }
.co-rate-un { color: #fa8c16; }
.co-card .co-bar { margin-top: 2px; }
.co-bar-un > i { background: #fa8c16; }
/* 静默打标脚行：数·率 inline＋占比条占满余宽 */
.co-card-foot { display: flex; align-items: center; gap: 6px; padding-top: 6px; border-top: 1px solid #f0f3f7; }
.co-card-foot > i { flex: none; font-style: normal; font-size: 11px; color: #8891a2; line-height: 15px; }
.co-card-foot > b { flex: none; font-size: 13px; font-weight: 600; color: #1f2329; line-height: 17px; font-variant-numeric: tabular-nums; }
.co-card-foot > em { flex: none; font-style: normal; font-size: 12px; font-weight: 600; line-height: 16px; color: #5b6472; font-variant-numeric: tabular-nums; }
.co-card-foot .co-bar { flex: 1; margin-top: 0; margin-left: 4px; }
.co-bar-silent > i { background: #5b6472; }
.co-total-badge { flex: none; margin-left: 2px; padding: 1px 7px; font-size: 11px; font-weight: 500; color: var(--color-primary); background: var(--color-primary-light); border-radius: 5px; }
/* 右侧占比饼图栏：白底描边轻阴影（同卡阵语言）；标题＋指标切换胶囊一行，下方环形饼＋全宽图例（直标数值·占比，限高内滚） */
.co-pie { flex: none; width: 320px; display: flex; flex-direction: column; background: #fff; border: 1px solid #e8ebf1; border-radius: 12px; box-shadow: 0 6px 20px rgba(26, 34, 56, 0.04); padding: 12px 14px; }
.co-pie-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.co-pie-title { flex: none; font-size: 13px; font-weight: 600; color: #202532; }
.co-pie-head :deep(.co-pie-sel) { flex: none; width: 150px; height: 30px; padding: 0 10px; border: 1px solid #e4e8ef; border-radius: 8px; background: #fff; }
.co-pie-head :deep(.co-pie-sel .bselect-trigger) { font-size: 12px; color: #445066; }
/* 饼图竖排：环形居顶＋图例全宽列于下方（覆盖全局横排定宽图例），十公司长名直标不糊 */
.co-pie :deep(.pie-wrap) { flex-direction: column; align-items: stretch; gap: 12px; }
.co-pie :deep(.pie-svg) { align-self: center; flex: none; }
.co-pie :deep(.pie-legend) { flex-direction: column; flex-wrap: nowrap; width: auto; max-height: 232px; gap: 5px; overflow-y: auto; padding: 2px 6px 2px 2px; scrollbar-width: thin; scrollbar-color: #c7d6fb #f5f8ff; }
.co-pie :deep(.pie-legend)::-webkit-scrollbar { width: 8px; height: 8px; }
.co-pie :deep(.pie-legend)::-webkit-scrollbar-track { background: #f5f8ff; border-radius: 4px; }
.co-pie :deep(.pie-legend)::-webkit-scrollbar-thumb { background: #c7d6fb; border-radius: 4px; }
.co-pie :deep(.pie-legend)::-webkit-scrollbar-thumb:hover { background: var(--color-primary); }
.co-pie :deep(.pie-leg) { width: 100%; white-space: nowrap; font-size: 12px; }
.co-pie :deep(.pie-leg-v) { margin-left: auto; padding-left: 10px; color: var(--color-text-3); font-variant-numeric: tabular-nums; }
/* 窄视口：合计横幅内边距收敛、搜索收窄 */
@media (max-width: 1100px) {
  .co-sum { padding: 12px; }
  .co-sum-id { min-width: 120px; padding-right: 12px; }
  .co-sum .co-m { padding: 0 12px; }
  .co-search { width: 180px; }
}
/* 窄容器：饼图移至卡阵下方全宽（容器查询按公司块实宽判定，非视口）；卡阵仍每行两卡，饼图组居中收敛 */
@container (max-width: 1120px) {
  .co-body { flex-direction: column; }
  .co-cards { flex: none; width: 100%; max-height: 460px; }
  .co-pie { width: auto; }
  .co-pie :deep(.pie-wrap) { max-width: 420px; margin: 0 auto; }
}
/* 极窄容器：卡阵退化为单列，避免双格挤压 */
@container (max-width: 560px) {
  .co-cards { grid-template-columns: minmax(0, 1fr); }
}

/* 售后接待趋势（与编码排行同行等分）：节头间距 */
.qc-cs-trend { min-width: 0; }
.qc-cs-trend .qc-sec-head { margin-bottom: 8px; }

/* 趋势 + 编码排行同行等分；类型排行已移至总览下方全宽 */
.qc-cs-trendrow { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
.qc-cs-rank { min-width: 0; }
/* 趋势同行双列底色区分（2026-11-12 用户指令）：左趋势＝椭圆浅蓝渐变；右排行同语法浅红由角向内淡化（2026-11-13 用户反馈原整面红底太深）；行悬浮＝浅红token */
.qc-cs-trendrow .qc-cs-trend { background: radial-gradient(ellipse at top left, var(--color-primary-light-2) 0%, #fff 70%); border-radius: 12px; padding: 14px 16px 12px; }
.qc-cs-trendrow .qc-cs-rank { background: radial-gradient(ellipse at top right, var(--color-danger-light) 0%, #fff 70%); border-radius: 12px; padding: 14px 16px 12px; }
.qc-cs-trendrow .qc-cs-rank-row:hover, .qc-cs-trendrow .qc-cs-rank-sub:hover { background: var(--color-danger-light); }
.qc-cs-rank .qc-sec-head { margin-bottom: 8px; }
.qc-cs-rank-row { display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-bottom: 1px solid #f0f3f7; border-radius: 8px; cursor: pointer; }
.qc-cs-rank-row:last-of-type { border-bottom: none; }
.qc-cs-rank-row:hover { background: #f1f3f7; }
.qc-cs-rank-row .top-rank { width: 20px; height: 20px; border-radius: 6px; background: var(--fill-1); color: #5b6475; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.qc-cs-rank-row .top-rank.gold { background: #fff3d1; color: #b7791f; }
.qc-cs-rank-row .top-rank.silver { background: #eef1f6; color: #6b7686; }
.qc-cs-rank-row .top-rank.bronze { background: #f9e8db; color: #a85b22; }
.qc-cs-rank-row .top-info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.qc-cs-rank-row .top-info .n { font-size: 13px; font-weight: 600; color: #202532; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qc-cs-rank-row .top-info .m { font-size: 12px; color: #8b92a1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qc-cs-rank-bar { flex: 1; min-width: 0; height: 8px; border-radius: 4px; background: #f0f3f7; overflow: hidden; }
.qc-cs-rank-bar > i { display: block; height: 100%; border-radius: 4px; background: rgba(79, 124, 255, 0.55); }
/* 编码行右侧指标＝客服打标次数（标签＋粗体数值＋单位，右对齐贴行尾） */
.qc-cs-rank-metric { margin-left: auto; display: inline-flex; align-items: baseline; gap: 4px; flex-shrink: 0; }
.qc-cs-rank-metric b { font-size: 15px; font-weight: 700; color: #202532; line-height: 1; font-variant-numeric: tabular-nums; }
.qc-cs-rank-metric i { font-style: normal; font-size: 12px; color: #8b92a1; }
/* 编码行展开：caret 行首（展开旋转 90° 着主色）；子行＝缩进竖线＋白底描边类型标签＋平台堆叠条＋次数＋占比（图二小类行语言） */
.qc-cs-rank-caret { flex: none; width: 16px; height: 16px; padding: 0; border: none; background: none; display: inline-flex; align-items: center; justify-content: center; color: #8b92a1; cursor: pointer; transition: transform 0.15s, color 0.15s; }
.qc-cs-rank-caret svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.qc-cs-rank-caret:hover { color: var(--color-primary); }
.qc-cs-rank-caret.open { transform: rotate(90deg); color: var(--color-primary); }
.qc-cs-rank-subs { margin: 0 0 6px 24px; padding: 4px 0 2px 12px; border-left: 2px solid #eef1f6; }
.qc-cs-rank-sub { display: flex; align-items: center; gap: 10px; padding: 4px 8px 4px 0; border-radius: 6px; cursor: pointer; }
.qc-cs-rank-sub:hover { background: #f1f3f7; }
.qc-cs-rank-sub:hover .qc-cs-sub-tag { color: var(--color-primary); border-color: var(--color-primary); }
.qc-cs-sub-tag { flex: none; width: 112px; height: 24px; padding: 0 8px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid #dfe3ea; border-radius: 6px; background: #fff; font-size: 12px; color: #445066; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 子行条＝平台堆叠（段色 CS_PLAT_COLORS）：整条 flex 分段，首尾段保留条圆角，段悬浮提亮 */
.qc-cs-rank-bar.sub { display: flex; }
.qc-cs-rank-bar.sub > i { border-radius: 0; }
.qc-cs-rank-bar.sub > i:first-child { border-radius: 4px 0 0 4px; }
.qc-cs-rank-bar.sub > i:last-child { border-radius: 0 4px 4px 0; }
.qc-cs-rank-bar.sub > i:hover { filter: brightness(1.15); }
.qc-cs-rank-sub .top-val { display: inline-flex; align-items: baseline; gap: 3px; flex-shrink: 0; min-width: 56px; justify-content: flex-end; }
.qc-cs-rank-sub .top-val b { font-size: 13px; font-weight: 600; color: #445066; line-height: 1; font-variant-numeric: tabular-nums; }
.qc-cs-rank-sub .top-val i { font-style: normal; font-size: 12px; color: #8b92a1; }
.qc-cs-rank-pct { flex: none; min-width: 48px; text-align: right; font-size: 12px; color: #8b92a1; font-variant-numeric: tabular-nums; }
.qc-cs-rank-empty { padding: 24px 0; text-align: center; font-size: 13px; color: var(--color-text-3); }
/* 问题类型卡片栅格（总览下方全宽四列）：收紧间距与字号，空态通栏 */
.qc-cs-type-cards { gap: 10px; margin-bottom: 0; }
.qc-cs-type-cards .flat-card { padding: 12px 14px; }
.qc-cs-type-title { display: inline-flex; align-items: center; }
.qc-cs-type-cards .flat-card .k { font-size: 13px; }
.qc-cs-type-cards .flat-card .v { font-size: 20px; }
.qc-cs-type-cards .qc-cs-rank-empty { grid-column: 1 / -1; }
@media (max-width: 1280px) {
  .qc-cs-trendrow { grid-template-columns: minmax(0, 1fr); }
}
</style>
