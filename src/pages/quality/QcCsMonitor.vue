<script setup lang="ts">
/* ---------- 品控-线上 · 客服监控（侧栏一级分组，下挂两个二级路由） ----------
   接待看板（sub=board）：页标题行左标题＋右整排查询条件（公司穿梭框三级候选+已选列/客服/平台/接待类型）＋时间范围日历区间（最右）；看板4 KPI卡(已打标/未打标带关联客服数纯文字)
        ＋售后接待趋势单图+问题编码排行/客服标签数据（问题类型打标）双排行（编码行 caret 可展开看该编码下问题类型数量与占比，子行条=平台堆叠+悬浮出各平台指标）；
   接待明细（sub=list）：客服名称/组别/公司/售后会话数/打标统计六列（售后会话数列 SortTh 可切换升降序），
   操作列「关联售后单」代入该客服名称跳售后数据列表查询、「查看会话」开该客服接待会话的聊天记录全屏弹窗（同售后列表查看会话同源）。
   数据口径：qcCsData 单一数据源＝售后单池关联会话售后单实测聚合（证据窗，与售后列表钻取计数对账相等）；公司/组别/客服复用聚合接待名单。 ---------- */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import SortTh from '../../components/SortTh.vue';
import ProblemTrendChart from './ProblemTrendChart.vue';
import PlatLogo from './PlatLogo.vue';
import QcCompanyShuttle from './QcCompanyShuttle.vue';
import QcDateRangePicker from './QcDateRangePicker.vue';
import ChatFullModal from './ChatFullModal.vue';
import {
  CS_DAY_LABELS, CS_FILTER_ALL, CS_PLAT_OPTIONS, CS_RANGE_FULL, CS_RTYPE_OPTIONS,
  csAgentSessions, csCodeRank, csCodeTypeRank, csKpiOf, csPlatIsAll, csRecvTrend, csRowsOf, csTypeRank, csTypeSubRank,
  type CsAgentRow, type CsCodeTypeRow, type CsFilter,
} from './qcCsData';
import { PROBLEM_TYPE_COLOR, type DateRange } from './qcCenterData';
import { patchOnlineSession, type AfterJump } from './qcOnlineData';
import type { ChatHit, Platform } from './data';

const props = defineProps<{ sub: 'board' | 'list'; onPickAfter?: (seed: AfterJump) => void; onNav?: (s: 'board' | 'list') => void }>();

/* 两级＝客服监控下两个二级路由（接待看板/接待明细）：壳层传入 sub，页内切换经 onNav 回写（侧栏高亮跟随） */
const tier = computed(() => props.sub);
const f = ref<CsFilter>({ ...CS_FILTER_ALL, cos: [], range: { ...CS_RANGE_FULL } });

/* ---------- 看板 ---------- */
const rows = computed(() => csRowsOf(f.value));
const kpi = computed(() => csKpiOf(rows.value));
const recvTrend = computed(() => csRecvTrend(f.value));
/* 总览卡/类型卡/编码行点击：代入对应条件跳售后列表。看板与列表同一售后单池实测口径，
   会话卡带「非静默售后」（静默＝无会话，故非静默＝有会话，条件在列表可见可改）、打标卡带打标态、
   类型/编码卡带「客服标签」来源（+当前平台），列表计数与看板数值逐一对账相等 */
const jumpBase = () => (csPlatIsAll(f.value.plat) ? {} : { platform: f.value.plat });
const pickSessions = () => props.onPickAfter?.({ ...jumpBase(), silent: '非静默售后' });
const pickTagged = (tagged: string) => props.onPickAfter?.({ ...jumpBase(), tagged });

/* ---------- 打标排行看板：编码 TOP10 行式 / 问题类型卡片栅格；点击代入售后单查询条件跳转 ---------- */
const codeRank = computed(() => csCodeRank(f.value, 10));
const typeRank = computed(() => csTypeRank(f.value));
const typeColor = (t: string) => PROBLEM_TYPE_COLOR[t] ?? '#4f7cff';
const pickCode = (code: string) => props.onPickAfter?.({ ...jumpBase(), kw: code, src: '客服标签' });
const pickType = (type: string) => props.onPickAfter?.({ ...jumpBase(), ptype: type, src: '客服标签' });
const typeTotal = computed(() => typeRank.value.reduce((s, r) => s + r.count, 0));

/* 大类/小类下钻（2026-11-13 用户指令恢复）：默认大类卡阵，点大类卡下钻其小类卡阵（标题＝返回钮+大类名）；
   大类态每卡右上悬浮「明细」纯文字钮代入该大类跳售后列表（卡片本身点击＝下钻，明细钮 @click.stop 阻止冒泡） */
const typeDetail = ref<string | null>(null);
const subRank = computed(() => (typeDetail.value ? csTypeSubRank(f.value, typeDetail.value) : []));
const subTotal = computed(() => subRank.value.reduce((s, r) => s + r.count, 0));
const pickSub = (sub: string) => {
  if (!typeDetail.value) return;
  props.onPickAfter?.({ ...jumpBase(), ptype: typeDetail.value, sub, src: '客服标签' });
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
const pickCodeType = (code: string, type: string) => props.onPickAfter?.({ ...jumpBase(), kw: code, ptype: type, src: '客服标签' });
watch(f, () => { codeOpen.value = []; typeDetail.value = null; }, { deep: true });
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

/* ---------- 二级列表：窗口累计口径；多重条件排序＝售后会话数列头直切＋打标统计列头指标气泡（已打标/未打标/打标率），三态循环同店铺列表 ---------- */
type CsSortKey = 'sessions' | 'tagged' | 'untagged' | 'rate';
const CS_TAG_SORT_METRICS: { key: CsSortKey; label: string }[] = [
  { key: 'tagged', label: '已打标' },
  { key: 'untagged', label: '未打标' },
  { key: 'rate', label: '打标率' },
];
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
/* 打标统计列当前排序指标：未排序或排序键不属于本列时为 null（列头灰双箭、气泡无选中项） */
const tagMetric = computed(() => (sortDim.value && CS_TAG_SORT_METRICS.some((m) => m.key === sortDim.value) ? sortDim.value : null));
const openPick = ref(false);
const onPickMetric = (k: CsSortKey) => { toggleSort(k); openPick.value = false; };
const onPickDir = (k: CsSortKey, desc: boolean) => {
  if (sortDim.value === k && sortDir.value === (desc ? 'desc' : 'asc')) clearSort();
  else setSort(k, desc);
  openPick.value = false;
};
const onPickDoc = (e: MouseEvent) => { if (openPick.value && !(e.target as Element).closest('.qc-pick-th')) openPick.value = false; };
onMounted(() => document.addEventListener('mousedown', onPickDoc));
onBeforeUnmount(() => document.removeEventListener('mousedown', onPickDoc));
const sortVal = (r: CsAgentRow, k: CsSortKey): number => (k === 'sessions' ? r.sessions : k === 'tagged' ? r.tagged : k === 'untagged' ? r.untagged : r.rate);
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
watch(f, () => { page.value = 1; jumpVal.value = '1'; }, { deep: true });
watch(page, (v) => { jumpVal.value = String(v); });

/* ---------- 操作列「关联售后单」：代入客服名称跳售后列表查询（不弹窗） ---------- */
const pickAgent = (row: CsAgentRow) => props.onPickAfter?.({ ...jumpBase(), agent: row.name, silent: '非静默售后' });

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
      <!-- 页标题行：左标题＋右整排查询条件（公司/客服/平台/接待类型）＋时间范围日历区间（2026-11-15 用户指令：查询条件整排置页头行右端，指针落点＝时间范围左侧） -->
      <div class="qc-cs-topbar">
        <div class="qc-cs-page-title">接待看板</div>
        <div class="qc-cs-topbar-right">
          <div class="qc-rv-ov-tools qc-cs-ov-tools">
            <QcCompanyShuttle class-name="sg-select qc-cs-cos-sel" :value="f.cos" @change="(v: string[]) => (f.cos = v)" />
            <span class="sg-inputwrap qc-cs-agent-sel">
              <input
                class="sg-input"
                placeholder="输入客服姓名搜索"
                :value="f.agent"
                @input="f.agent = ($event.target as HTMLInputElement).value"
              >
              <button v-if="f.agent" type="button" class="sg-clear" title="清除" @click="f.agent = ''">
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
              </button>
            </span>
            <BubbleSelect class-name="sg-select qc-cs-plat-sel" :value="f.plat" :options="CS_PLAT_OPTIONS" @change="(v: string) => (f.plat = v)" />
            <BubbleSelect class-name="sg-select qc-cs-rt-sel" :value="f.rtype" :options="CS_RTYPE_OPTIONS" @change="(v: string) => (f.rtype = v)" />
          </div>
          <QcDateRangePicker :custom="f.range" :on-change="(d: DateRange) => (f.range = d)" :min="CS_RANGE_FULL.start" :max="CS_RANGE_FULL.end" />
        </div>
      </div>
      <div class="qc-ov-panel">
        <div class="qc-sec-head">
          <div class="qc-sec-title">客服指标总览</div>
        </div>
        <div class="qc-flat-grid cols-4">
          <div class="flat-card clickable" title="当前筛选下客服接待的售后会话总数 · 点击查看对应售后单" @click="pickSessions">
            <div class="k">售后接待会话数</div>
            <div class="v">{{ kpi.sessions.toLocaleString() }}</div>
          </div>
          <div class="flat-card clickable" title="售后接待会话中客服已完成打标的会话数 · 点击查看对应售后单" @click="pickTagged('已打标')">
            <div class="k">已打标会话数</div>
            <div class="v qc-cs-kpi-v" style="color: var(--color-primary)">
              {{ kpi.tagged.toLocaleString() }}
              <span class="qc-cs-kpi-agents" title="当前筛选下有已打标会话的客服人数">关联客服<b>{{ kpi.taggedAgents }}</b>人</span>
            </div>
          </div>
          <div class="flat-card clickable" title="售后接待会话中尚未打标的会话数 · 点击查看对应售后单" @click="pickTagged('未打标')">
            <div class="k">未打标会话数</div>
            <div class="v qc-cs-kpi-v" style="color: #f0a02c">
              {{ kpi.untagged.toLocaleString() }}
              <span class="qc-cs-kpi-agents" title="当前筛选下有未打标会话的客服人数">关联客服<b>{{ kpi.untaggedAgents }}</b>人</span>
            </div>
          </div>
          <div class="flat-card clickable" title="已打标会话数 ÷ 售后接待会话数 · 点击查看对应售后单" @click="pickSessions">
            <div class="k">客服打标率</div>
            <div class="v">{{ kpi.rate.toFixed(1) }}<span class="dept-pct">%</span></div>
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
            </div>
            <ProblemTrendChart :labels="CS_DAY_LABELS" :series="recvTrend" :height="560" :area="false" fine />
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
            <QcCompanyShuttle class-name="sg-select" :value="f.cos" @change="(v: string[]) => (f.cos = v)" />
          </div>
          <div class="sg-field">
            <label>客服</label>
            <span class="sg-inputwrap">
              <input
                class="sg-input"
                placeholder="输入客服姓名搜索"
                :value="f.agent"
                @input="f.agent = ($event.target as HTMLInputElement).value"
              >
              <button v-if="f.agent" type="button" class="sg-clear" title="清除" @click="f.agent = ''">
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
              </button>
            </span>
          </div>
          <div class="sg-field">
            <label>平台</label>
            <BubbleSelect class-name="sg-select" :value="f.plat" :options="CS_PLAT_OPTIONS" @change="(v: string) => (f.plat = v)" />
          </div>
          <div class="sg-field">
            <label>接待类型</label>
            <BubbleSelect class-name="sg-select" :value="f.rtype" :options="CS_RTYPE_OPTIONS" @change="(v: string) => (f.rtype = v)" />
          </div>
        </div>
      </div>
      <table class="qc-rv-table qc-cs-table">
        <thead>
          <tr>
            <th>客服名称</th>
            <th>组别</th>
            <th>公司</th>
            <SortTh label="售后会话数" :state="sortState('sessions')" @sort="toggleSort('sessions')" />
            <SortTh class="qc-pick-th" label="打标统计" :state="sortState(tagMetric)" @sort="openPick = !openPick">
              <span v-if="openPick" class="qc-sort-pick-menu">
                <span
                  v-for="m in CS_TAG_SORT_METRICS" :key="m.key"
                  class="qc-sort-pick-opt" :class="{ active: m.key === tagMetric }"
                  @click.stop="onPickMetric(m.key)"
                >
                  {{ m.label }}
                  <span class="qc-sort-pick-dir">
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'asc' }" @click.stop="onPickDir(m.key, false)">升序</span>
                    <span class="qc-dir-txt" :class="{ on: sortState(m.key) === 'desc' }" @click.stop="onPickDir(m.key, true)">降序</span>
                  </span>
                </span>
                <span v-if="sortState(tagMetric) !== 'none'" class="qc-sort-pick-clear" @click.stop="clearSort(); openPick = false">清除排序</span>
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
            <td>
              <div class="qc-cs-name">{{ r.c2 }}</div>
              <div class="qc-cs-sub">{{ r.c3 }}</div>
            </td>
            <td class="qc-cs-cell">{{ r.sessions.toLocaleString() }}</td>
            <td class="qc-cs-info">
              <div><span class="lb">已打标</span>{{ r.tagged.toLocaleString() }}</div>
              <div><span class="lb">未打标</span>{{ r.untagged.toLocaleString() }}</div>
              <div><span class="lb">打标率</span>{{ r.rate.toFixed(1) }}%</div>
            </td>
            <td class="qc-rv-op">
              <div class="qc-op-col">
                <a @click="pickAgent(r)">关联售后单</a>
                <a @click="openCsSession(r)">查看会话</a>
              </div>
            </td>
          </tr>
          <tr v-if="!listRows.length">
            <td colspan="6">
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
/* 不挂标签后四条件等宽 170px：高 32px/白底/8 圆角/12px 字全同，与客服搜索盒完全一致 */
.qc-cs-ov-tools .sg-select.qc-cs-cos-sel,
.qc-cs-ov-tools .sg-select.qc-cs-plat-sel,
.qc-cs-ov-tools .sg-select.qc-cs-rt-sel { width: 170px; }
.qc-cs-ov-tools .sg-inputwrap.qc-cs-agent-sel { width: 170px; flex: none; }
.qc-cs-ov-tools .sg-input { height: 32px; border: 1px solid #e4e8ef; border-radius: 8px; background: #fff; font-size: 12px; color: #445066; }
.qc-cs-ov-tools .sg-input::placeholder { color: var(--color-placeholder); font-size: 12px; }
.qc-cs-page-title { font-size: 16px; font-weight: 700; color: #232b3a; }
/* 二级列表标题行：页标题（独立二级路由，无返回钮） */
.qc-cs-list-head { margin-bottom: 12px; }
/* 明细六列定宽栅格（fixed 布局列序恒定），复合列不被自动布局撑出空白 */
.qc-cs-table.qc-rv-table th:nth-child(1) { width: 18%; }
.qc-cs-table.qc-rv-table th:nth-child(2) { width: 12%; }
.qc-cs-table.qc-rv-table th:nth-child(3) { width: 20%; }
.qc-cs-table.qc-rv-table th:nth-child(4) { width: 12%; }
.qc-cs-table.qc-rv-table th:nth-child(5) { width: 24%; }
.qc-cs-table.qc-rv-table th:nth-child(6) { width: 14%; }
/* 列表单元格字号统一走规范 token（12px 表体，主文 medium/#445066，副行 #8891a2） */
.qc-cs-name { font-size: var(--fs-aux); font-weight: var(--fw-medium); color: var(--color-text-2); line-height: 20px; }
.qc-cs-sub { font-size: var(--fs-aux); color: #8891a2; line-height: 19px; }
.qc-cs-cell { font-size: var(--fs-aux); color: var(--color-text-2); line-height: 20px; }
/* 打标统计复合列：标签行独立、标签定宽贴最长标签（打标率），会话数已拆为独立列 */
.qc-cs-info > div { font-size: var(--fs-aux); color: var(--color-text-2); line-height: 20px; white-space: nowrap; }
.qc-cs-info .lb { display: inline-block; width: 48px; color: #8891a2; }

/* 售后接待趋势（与编码排行同行等分）：节头间距 */
.qc-cs-trend { min-width: 0; }
.qc-cs-trend .qc-sec-head { margin-bottom: 8px; }

/* 已打标/未打标卡：值右侧关联客服数胶囊（有已打标/未打标会话的客服人数） */
.qc-cs-kpi-v { display: flex; align-items: center; gap: 10px; }
.qc-cs-kpi-agents { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 500; color: var(--color-text-3); cursor: default; }
.qc-cs-kpi-agents b { font-size: 13px; font-weight: 600; color: var(--color-text-1); font-variant-numeric: tabular-nums; }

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
