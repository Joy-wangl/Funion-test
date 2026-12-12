<script setup lang="ts">
/* 热点风向：结构对齐运营中心·上品推荐（筛选面板＋chip 组＋看板＋富表格＋详情抽屉）。
   话题池 → 类目流量窗口 → 停投判定保护；启停即时联动投放数据页与投流推荐页。
   列表/卡片双视图；表头排序只改顺序；批量保护作用于勾选话题。 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import {
  beeState, toggleTopic, topicState, windowDaysOf, HOT_DRIVES, HOT_PLATS, CATEGORIES,
  fmtMoney, fmtRoi, roiGrossOf, type BeeTopic,
} from './beeV2Data';

const emit = defineEmits<{ (e: 'goto', key: 'data' | 'pick' | 'strategy' | 'hot'): void }>();

const platClass = (p: string) => (p === '微博' ? 'p-wb' : p === '抖音' ? 'p-dy' : p === '小红书' ? 'p-xhs' : p === '快手' ? 'p-ks' : 'p-sph');
const trendText = (t: BeeTopic) => (t.trend === 'up' ? '↑ 上升' : t.trend === 'down' ? '↓ 回落' : '→ 平稳');
const stateClass = (t: BeeTopic) => (topicState(t) === '窗口内' ? 'in' : topicState(t) === '未开始' ? 'pre' : 'end');
const sparkColor = (t: BeeTopic) => (t.trend === 'up' ? '#f53f3f' : t.trend === 'down' ? '#00b42a' : '#8b92a1');
const strengthText = (t: BeeTopic) => `${t.strength > 0 ? '+' : ''}${t.strength.toFixed(3)}`;
const strengthColor = (t: BeeTopic) => (t.strength > 0.05 ? '#f53f3f' : t.strength < -0.05 ? '#00b42a' : '#8b92a1');
const wowText = (n: number) => `${n > 0 ? '+' : ''}${n}%`;

const sparkPoints = (series: number[], w: number, h: number) => {
  const max = Math.max(...series);
  const min = Math.min(...series);
  const span = max - min || 1;
  return series.map((v, i) => `${(i / (series.length - 1)) * w},${h - ((v - min) / span) * (h - 4) - 2}`).join(' ');
};
const sparkLast = (series: number[], w: number, h: number) => {
  const pts = sparkPoints(series, w, h).split(' ');
  const [x, y] = pts[pts.length - 1].split(',');
  return { x: Number(x), y: Number(y) };
};

const matchedPlans = (t: BeeTopic) => beeState.plans.filter((p) => p.status === '投放中' && t.categories.includes(p.category));
const activeTopics = computed(() => beeState.topics.filter((t) => t.enabled && topicState(t) === '窗口内'));
const coveredCount = computed(() => {
  const ids = new Set<string>();
  activeTopics.value.forEach((t) => matchedPlans(t).forEach((p) => ids.add(p.id)));
  return ids.size;
});

/* ---------- 筛选（面板草稿/应用分离；chip 即点即查） ---------- */
interface HFilters { plat: string; cat: string; minHeat: number; minDays: number; q: string; win: string; phase: string; protect: string; drives: string[] }
const emptyFilters = (): HFilters => ({ plat: '全部平台', cat: '全部类目', minHeat: 0, minDays: 0, q: '', win: '全部', phase: '全部', protect: '全部', drives: [] });
const draft = reactive(emptyFilters());
const applied = ref(emptyFilters());
const collapsed = ref(false);
const view = ref<'list' | 'card'>('list');

const applyQuery = () => { applied.value = { ...draft, drives: [...draft.drives] }; page.value = 1; };
const resetQuery = () => { Object.assign(draft, emptyFilters()); draft.drives = []; applyQuery(); };
const pickChip = (k: 'win' | 'phase' | 'protect', v: string) => { draft[k] = v; applyQuery(); };
const toggleDrive = (d: string) => {
  draft.drives = draft.drives.includes(d) ? draft.drives.filter((x) => x !== d) : [...draft.drives, d];
  applyQuery();
};

const pool = computed(() => beeState.topics);
const winOpts = computed(() => [
  { k: '全部', label: '全部', n: pool.value.length },
  { k: '窗口内', label: '窗口内', n: pool.value.filter((t) => topicState(t) === '窗口内').length },
  { k: '未开始', label: '未开始', n: pool.value.filter((t) => topicState(t) === '未开始').length },
  { k: '已结束', label: '已结束', n: pool.value.filter((t) => topicState(t) === '已结束').length },
]);
const phaseOpts = computed(() => [
  { k: '全部', label: '全部', n: pool.value.length },
  { k: 'up', label: '上升', n: pool.value.filter((t) => t.trend === 'up').length },
  { k: 'flat', label: '平稳', n: pool.value.filter((t) => t.trend === 'flat').length },
  { k: 'down', label: '回落', n: pool.value.filter((t) => t.trend === 'down').length },
]);
const protectOpts = computed(() => [
  { k: '全部', label: '全部', n: pool.value.length },
  { k: 'on', label: '保护中', n: pool.value.filter((t) => t.enabled).length },
  { k: 'off', label: '已停用', n: pool.value.filter((t) => !t.enabled).length },
]);
const driveCount = (d: string) => pool.value.filter((t) => t.drive === d).length;

const filtered = computed(() => pool.value.filter((t) => {
  const f = applied.value;
  if (f.plat !== '全部平台' && t.platform !== f.plat) return false;
  if (f.cat !== '全部类目' && !t.categories.includes(f.cat)) return false;
  if (t.heat < f.minHeat) return false;
  if (windowDaysOf(t) < f.minDays) return false;
  if (f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    if (![t.name, t.tid].some((s) => s.toLowerCase().includes(q))) return false;
  }
  if (f.win !== '全部' && topicState(t) !== f.win) return false;
  if (f.phase !== '全部' && t.trend !== f.phase) return false;
  if (f.protect !== '全部' && (f.protect === 'on') !== t.enabled) return false;
  if (f.drives.length && !f.drives.includes(t.drive)) return false;
  return true;
}));

/* ---------- 排序（表头点击只改顺序） ---------- */
type SortKey = 'heat' | 'strength' | 'play' | 'lastYear';
const sortKey = ref<SortKey>('heat');
const sortDir = ref<'desc' | 'asc'>('desc');
const onSort = (k: SortKey) => {
  if (sortKey.value === k) sortDir.value = sortDir.value === 'desc' ? 'asc' : 'desc';
  else { sortKey.value = k; sortDir.value = 'desc'; }
};
const sortArrow = (k: SortKey) => (sortKey.value === k ? (sortDir.value === 'desc' ? '↓' : '↑') : '↕');
const sorted = computed(() => [...filtered.value].sort((a, b) => (a[sortKey.value] - b[sortKey.value]) * (sortDir.value === 'desc' ? -1 : 1)));

/* ---------- 分页（品控 ib-pagination 同构） ---------- */
const page = ref(1);
const pageSize = ref(10);
const pageCount = computed(() => Math.max(1, Math.ceil(sorted.value.length / pageSize.value)));
const paged = computed(() => sorted.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed(() => {
  const n = pageCount.value;
  const cur = Math.min(page.value, n);
  if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1);
  const keys = [...new Set([1, n, cur - 1, cur, cur + 1].filter((x) => x >= 1 && x <= n))].sort((a, b) => a - b);
  const out: (number | string)[] = [];
  keys.forEach((k, i) => {
    if (i && k - (keys[i - 1] as number) > 1) out.push('gap');
    out.push(k);
  });
  return out;
});
const onPageSize = (v: string) => { pageSize.value = parseInt(v, 10); page.value = 1; };
const jumpVal = ref('');
const onJump = () => {
  const n = parseInt(jumpVal.value, 10);
  if (n >= 1 && n <= pageCount.value) page.value = n;
  jumpVal.value = '';
};

/* ---------- 勾选与批量保护 ---------- */
const selection = ref<string[]>([]);
const toggleSel = (id: string) => {
  selection.value = selection.value.includes(id) ? selection.value.filter((x) => x !== id) : [...selection.value, id];
};
const allChecked = computed(() => paged.value.length > 0 && paged.value.every((t) => selection.value.includes(t.id)));
const toggleAll = () => {
  selection.value = allChecked.value
    ? selection.value.filter((id) => !paged.value.some((t) => t.id === id))
    : [...new Set([...selection.value, ...paged.value.map((t) => t.id)])];
};
const bulkPop = ref(false);
const closePop = () => { bulkPop.value = false; };
onMounted(() => document.addEventListener('click', closePop));
onBeforeUnmount(() => document.removeEventListener('click', closePop));
const bulkSet = (on: boolean) => {
  bulkPop.value = false;
  if (!selection.value.length) { pushToast('请先勾选话题，再执行批量保护', 'info'); return; }
  const n = selection.value.length;
  selection.value.forEach((id) => {
    const t = beeState.topics.find((x) => x.id === id);
    if (t && t.enabled !== on) toggleTopic(id);
  });
  selection.value = [];
  pushToast(`已批量${on ? '启用' : '停用'} ${n} 个话题的窗口保护，智能建议已重算`, 'info');
};

/* ---------- 看板 ---------- */
const board = computed(() => {
  const list = filtered.value;
  const inN = list.filter((t) => topicState(t) === '窗口内').length;
  return {
    matched: list.length,
    pool: pool.value.length,
    avg: list.length ? (list.reduce((s, t) => s + t.heat, 0) / list.length).toFixed(1) : '—',
    inPct: list.length ? Math.round((inN / list.length) * 100) : 0,
    covered: coveredCount.value,
  };
});

/* ---------- 详情抽屉 ---------- */
const drawerId = ref<string | null>(null);
const drawerTopic = computed(() => beeState.topics.find((t) => t.id === drawerId.value) ?? null);
const drawerPlans = computed(() => (drawerTopic.value ? matchedPlans(drawerTopic.value) : []));
const chartOf = (t: BeeTopic) => {
  const w = 320;
  const h = 110;
  const all = [...t.spark30, ...t.sparkLY];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const span = max - min || 1;
  const pts = (series: number[]) => series.map((v, i) => `${(i / (series.length - 1)) * w},${h - ((v - min) / span) * (h - 10) - 5}`).join(' ');
  const cur = pts(t.spark30);
  return { w, h, cur, ly: pts(t.sparkLY), area: `0,${h} ${cur} ${w},${h}`, max };
};
const copyTid = async (t: BeeTopic) => {
  try {
    await navigator.clipboard.writeText(t.tid);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = t.tid;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  pushToast(`话题ID ${t.tid} 已复制`, 'info');
};

const onToggle = (t: BeeTopic) => {
  toggleTopic(t.id);
  pushToast(`热点「${t.name}」窗口保护已${t.enabled ? '启用' : '停用'}，智能建议已重算`, 'info');
};
const openDrawer = (id: string) => {
  drawerId.value = id;
  document.getSelection()?.removeAllRanges();
};
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">热点风向</span>
      <div class="b2-headacts">
        <span class="b2-hview">
          <button type="button" :class="{ on: view === 'list' }" title="列表视图" @click="view = 'list'">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <button type="button" :class="{ on: view === 'card' }" title="卡片视图" @click="view = 'card'">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
          </button>
        </span>
      </div>
    </div>

    <!-- 筛选面板 + 看板（结构对齐运营中心·上品推荐） -->
    <div class="b2-hfilter">
      <div class="b2-hf-row">
        <div class="b2-field"><label>话题平台</label>
          <BubbleSelect class-name="sg-select" :value="draft.plat" :options="['全部平台', ...HOT_PLATS]" @change="(v: string) => (draft.plat = v)" />
        </div>
        <div class="b2-field"><label>话题类目</label>
          <BubbleSelect class-name="sg-select" :value="draft.cat" :options="['全部类目', ...CATEGORIES]" @change="(v: string) => (draft.cat = v)" />
        </div>
        <div class="b2-field"><label>最低热度指数</label>
          <div class="b2-hslider">
            <input type="range" min="0" max="100" step="1" v-model.number="draft.minHeat" title="热度指数下限，查询后生效">
            <span class="v">{{ draft.minHeat }}</span>
          </div>
        </div>
        <div class="b2-field"><label>最小窗口天数</label>
          <input class="b2-input" type="number" min="0" v-model.number="draft.minDays" title="窗口跨度下限（天）">
        </div>
        <div class="b2-field"><label>搜索话题</label>
          <input class="b2-input" v-model="draft.q" placeholder="话题名 / 话题ID" @keyup.enter="applyQuery">
        </div>
        <div class="b2-actions">
          <button type="button" class="b2-btn" @click="collapsed = !collapsed">
            {{ collapsed ? '展开' : '收起' }}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path :d="collapsed ? 'm6 14 6-6 6 6' : 'm6 10 6 6 6-6'" /></svg>
          </button>
          <button type="button" class="b2-btn" @click="resetQuery">重置</button>
          <button type="button" class="b2-btn primary" @click="applyQuery">查询</button>
        </div>
      </div>
      <div v-show="!collapsed" class="b2-hf-body">
        <div class="b2-hchips">
          <div class="row"><span class="l">窗口视图</span>
            <button v-for="o in winOpts" :key="o.k" type="button" class="b2-hchip" :class="{ on: draft.win === o.k }" @click="pickChip('win', o.k)">{{ o.label }} <b>{{ o.n }}</b></button>
          </div>
          <div class="row"><span class="l">热度阶段</span>
            <button v-for="o in phaseOpts" :key="o.k" type="button" class="b2-hchip" :class="{ on: draft.phase === o.k }" @click="pickChip('phase', o.k)">{{ o.label }} <b>{{ o.n }}</b></button>
          </div>
          <div class="row"><span class="l">保护状态</span>
            <button v-for="o in protectOpts" :key="o.k" type="button" class="b2-hchip" :class="{ on: draft.protect === o.k }" @click="pickChip('protect', o.k)">{{ o.label }} <b>{{ o.n }}</b></button>
          </div>
          <div class="row"><span class="l">热度驱动</span>
            <button v-for="d in HOT_DRIVES" :key="d" type="button" class="b2-hchip" :class="{ on: draft.drives.includes(d) }" :title="`池内 ${driveCount(d)} 个话题`" @click="toggleDrive(d)">{{ d }}</button>
          </div>
        </div>
        <div class="b2-hboard">
          <div class="t">热点风向看板<span class="asof">数据截至 2026-11-24 · 热度更新 2026-11-24 08:00</span></div>
          <div class="cells">
            <div class="c" title="当前筛选命中的话题数"><div class="v">{{ board.matched }}</div><div class="l">符合筛选</div></div>
            <div class="c" title="热点池话题总量"><div class="v">{{ board.pool }}</div><div class="l">话题池总量</div></div>
            <div class="c" title="符合筛选话题的热度指数均值"><div class="v">{{ board.avg }}</div><div class="l">平均热度指数</div></div>
            <div class="c" title="符合筛选中窗口内话题占比"><div class="v">{{ board.inPct }}%</div><div class="l">窗口内占比</div></div>
            <div class="c" title="生效窗口覆盖的投放中计划去重数"><div class="v">{{ board.covered }}</div><div class="l">覆盖投放中计划</div></div>
          </div>
          <div class="note">热度指数综合播放、讨论与搜索动能评分；启用保护前请核对窗口与类目适配。</div>
        </div>
      </div>
    </div>

    <div class="b2-hintrow">
      <span>双击行或点击「详情」查看热度依据</span>
      <span class="b2-hpop">
        <button type="button" class="b2-btn" @click.stop="bulkPop = !bulkPop">批量保护 ▾</button>
        <span v-if="bulkPop" class="pop" @click.stop>
          <button type="button" @click="bulkSet(true)">启用所选保护</button>
          <button type="button" @click="bulkSet(false)">停用所选保护</button>
        </span>
      </span>
    </div>

    <div v-if="selection.length" class="b2-bulkbar">
      <span>已选 <b>{{ selection.length }}</b> 个话题</span>
      <button type="button" class="b2-btn" @click="bulkSet(true)">启用保护</button>
      <button type="button" class="b2-btn" @click="bulkSet(false)">停用保护</button>
      <button type="button" class="b2-lnk" @click="selection = []">取消选择</button>
    </div>

    <!-- 列表视图 -->
    <div v-if="view === 'list'" class="b2-tablecard">
      <div class="b2-tblwrap">
        <table class="b2-table b2-hot-table">
          <colgroup>
            <col style="width:44px"><col style="width:176px"><col style="width:84px"><col style="width:84px">
            <col style="width:112px"><col style="width:96px"><col style="width:84px"><col style="width:72px">
            <col style="width:72px"><col style="width:84px"><col style="width:72px"><col style="width:108px"><col style="width:60px">
          </colgroup>
          <thead>
            <tr>
              <th><input type="checkbox" :checked="allChecked" title="全选本页" @change="toggleAll"></th>
              <th>话题信息</th>
              <th class="num sortable" title="播放/讨论/搜索综合评分，点击排序" @click="onSort('heat')">热度指数 <span class="b2-sort" :class="{ on: sortKey === 'heat' }">{{ sortArrow('heat') }}</span></th>
              <th class="num sortable" title="热度周环比变化率，点击排序" @click="onSort('strength')">趋势强度 <span class="b2-sort" :class="{ on: sortKey === 'strength' }">{{ sortArrow('strength') }}</span></th>
              <th title="窗口相对今日的状态与起止日期">窗口状态</th>
              <th class="num sortable" title="窗口期话题播放量（亿），点击排序" @click="onSort('play')">窗口播放量 <span class="b2-sort" :class="{ on: sortKey === 'play' }">{{ sortArrow('play') }}</span></th>
              <th class="num sortable" title="去年同期热度指数，点击排序" @click="onSort('lastYear')">去年同期 <span class="b2-sort" :class="{ on: sortKey === 'lastYear' }">{{ sortArrow('lastYear') }}</span></th>
              <th title="近30天热度曲线，颜色随趋势">近30天</th>
              <th title="去年同期前后30天热度曲线">去年曲线</th>
              <th title="近12个月季节性热度曲线">近12月</th>
              <th class="num" title="类目命中的投放中计划数">覆盖计划</th>
              <th title="窗口保护启停，即时联动智能停投">保护状态</th>
              <th class="col-act">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in paged" :key="t.id" @dblclick.prevent="openDrawer(t.id)">
              <td><input type="checkbox" :checked="selection.includes(t.id)" @click.stop @change="toggleSel(t.id)"></td>
              <td>
                <div class="b2-ht-prod">
                  <span class="b2-plat" :class="platClass(t.platform)">{{ t.platform }}</span>
                  <div class="b2-name">
                    <div class="nm" :title="t.name">{{ t.name }}</div>
                    <div class="tm" :title="`${t.tid} · ${t.source}`">{{ t.tid }}
                      <button type="button" class="b2-ht-copy" title="复制话题ID" @click.stop="copyTid(t)">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
                      </button>
                    </div>
                  </div>
                </div>
              </td>
              <td class="num"><span class="b2-ht-heat" :style="{ color: sparkColor(t) }">{{ t.heat.toFixed(1) }}</span></td>
              <td class="num"><span :style="{ color: strengthColor(t) }">{{ strengthText(t) }}</span></td>
              <td>
                <span class="b2-wstate" :class="stateClass(t)">{{ topicState(t) }}</span>
                <div class="b2-pk-sub" :title="`${t.windowStart} → ${t.windowEnd}`">{{ t.windowStart.slice(5) }} → {{ t.windowEnd.slice(5) }}</div>
              </td>
              <td class="num">{{ t.play.toFixed(1) }}亿</td>
              <td class="num">{{ t.lastYear.toFixed(1) }}</td>
              <td>
                <svg width="48" height="28" viewBox="0 0 48 28" aria-hidden="true">
                  <polyline :points="sparkPoints(t.spark30, 48, 28)" fill="none" :stroke="sparkColor(t)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                  <circle :cx="sparkLast(t.spark30, 48, 28).x" :cy="sparkLast(t.spark30, 48, 28).y" r="2.2" :fill="sparkColor(t)" />
                </svg>
              </td>
              <td>
                <svg width="48" height="28" viewBox="0 0 48 28" aria-hidden="true">
                  <polyline :points="sparkPoints(t.sparkLY, 48, 28)" fill="none" stroke="#c9cdd4" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </td>
              <td>
                <svg width="60" height="28" viewBox="0 0 60 28" aria-hidden="true">
                  <polyline :points="sparkPoints(t.spark12, 60, 28)" fill="none" stroke="#00b42a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </td>
              <td class="num">
                <span class="b2-lnk" :title="matchedPlans(t).map((p) => p.name).join('、') || '无投放中计划'" @click.stop="drawerId = t.id">{{ matchedPlans(t).length }} 个</span>
              </td>
              <td>
                <span class="b2-ht-sw">{{ t.enabled ? '保护中' : '已停用' }}
                  <button type="button" class="b2-switch" :class="{ on: t.enabled }" :title="t.enabled ? '停用窗口保护' : '启用窗口保护'" @click.stop="onToggle(t)"><i /></button>
                </span>
              </td>
              <td class="col-act"><span class="b2-lnk" @click.stop="drawerId = t.id">详情</span></td>
            </tr>
            <tr v-if="!paged.length"><td colspan="13"><div class="b2-empty">暂无符合条件的话题</div></td></tr>
          </tbody>
        </table>
      </div>
      <div class="ib-pagination">
        <div class="ib-pageinfo">共 {{ sorted.length }} 条</div>
        <BubbleSelect class-name="ib-page-size" :value="`${pageSize}条/页`" :options="['10条/页', '20条/页', '50条/页']" @change="onPageSize" />
        <div class="ib-pages">
          <button class="ib-pagebtn nav" :disabled="page <= 1" @click="page--">‹</button>
          <template v-for="(p, i) in pageList" :key="i">
            <span v-if="p === 'gap'" class="ib-pagedots">…</span>
            <button v-else class="ib-pagebtn" :class="p === page ? 'active' : ''" @click="page = p as number">{{ p }}</button>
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

    <!-- 卡片视图 -->
    <div v-else class="b2-hotgrid">
      <div v-for="t in sorted" :key="t.id" class="b2-topic" :class="{ off: !t.enabled }" @dblclick.prevent="openDrawer(t.id)">
        <div class="b2-topic-h">
          <span class="b2-plat" :class="platClass(t.platform)">{{ t.platform }}</span>
          <span class="b2-topic-name" :title="t.name">{{ t.name }}</span>
          <span class="b2-trend" :class="t.trend">{{ trendText(t) }}</span>
        </div>
        <div class="b2-heat">
          <div>
            <div class="hv" :style="{ color: sparkColor(t) }">{{ t.heat.toFixed(1) }}</div>
            <div class="hl">热度指数</div>
          </div>
          <div class="b2-spark">
            <svg width="120" height="30" viewBox="0 0 120 30">
              <polyline :points="sparkPoints(t.spark, 120, 30)" fill="none" :stroke="sparkColor(t)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              <circle :cx="sparkLast(t.spark, 120, 30).x" :cy="sparkLast(t.spark, 120, 30).y" r="3" :fill="sparkColor(t)" />
            </svg>
          </div>
        </div>
        <div class="b2-topic-stats">
          <div class="c"><div class="v" :style="{ color: strengthColor(t) }">{{ strengthText(t) }}</div><div class="l">趋势强度</div></div>
          <div class="c"><div class="v">{{ t.play.toFixed(1) }}亿</div><div class="l">窗口播放量</div></div>
          <div class="c"><div class="v">{{ t.lastYear.toFixed(1) }}</div><div class="l">去年同期</div></div>
        </div>
        <div class="b2-window">
          <span class="b2-wstate" :class="stateClass(t)">{{ topicState(t) }}</span>
          <span>{{ t.windowStart }} → {{ t.windowEnd }}</span>
        </div>
        <div class="b2-cats"><span class="b2-cat drive">{{ t.drive }}</span><span v-for="c in t.categories" :key="c" class="b2-cat">{{ c }}</span></div>
        <div class="b2-topic-desc">{{ t.desc }}</div>
        <div class="b2-topic-foot">
          <span class="aff" :title="matchedPlans(t).map((p) => p.name).join('、') || '无投放中计划'">覆盖 <b>{{ matchedPlans(t).length }}</b> 个投放中计划</span>
          <span class="sw">
            {{ t.enabled ? '保护中' : '已停用' }}
            <button type="button" class="b2-switch" :class="{ on: t.enabled }" :title="t.enabled ? '停用窗口保护' : '启用窗口保护'" @click="onToggle(t)"><i /></button>
          </span>
        </div>
      </div>
      <div v-if="!sorted.length" class="b2-empty">暂无符合条件的话题</div>
    </div>

    <!-- 热度详情抽屉 -->
    <template v-if="drawerTopic">
      <div class="b2-mask" @click="drawerId = null" />
      <div class="b2-drawer">
        <div class="hd"><span class="tt">热点风向 · {{ drawerTopic.name }}</span><button type="button" class="x" @click="drawerId = null">×</button></div>
        <div class="bd">
          <div class="b2-sec">
            <div class="b2-sec-t">热度概览</div>
            <div class="b2-ht-hero">
              <span class="b2-plat lg" :class="platClass(drawerTopic.platform)">{{ drawerTopic.platform }}</span>
              <div class="info">
                <div class="nm">{{ drawerTopic.name }}</div>
                <div class="meta"><span class="b2-pk-point lg">{{ drawerTopic.drive }}</span><span class="b2-pk-point lg">{{ trendText(drawerTopic) }}</span><span class="b2-wstate" :class="stateClass(drawerTopic)">{{ topicState(drawerTopic) }}</span></div>
              </div>
            </div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">话题ID</span><span class="b2-fv">{{ drawerTopic.tid }}</span></div>
              <div class="b2-frow"><span class="b2-fl">来源渠道</span><span class="b2-fv">{{ drawerTopic.source }}</span></div>
              <div class="b2-frow"><span class="b2-fl">流量窗口</span><span class="b2-fv">{{ drawerTopic.windowStart }} → {{ drawerTopic.windowEnd }}</span></div>
              <div class="b2-frow"><span class="b2-fl">窗口天数</span><span class="b2-fv">{{ windowDaysOf(drawerTopic) }} 天</span></div>
              <div class="b2-frow"><span class="b2-fl">话题类目</span><span class="b2-fv b2-cats"><span v-for="c in drawerTopic.categories" :key="c" class="b2-cat">{{ c }}</span></span></div>
            </div>
            <div class="b2-pk-descfull">{{ drawerTopic.desc }}</div>
          </div>
          <div class="b2-sec">
            <div class="b2-sec-t">热度曲线</div>
            <div class="b2-ht-chart">
              <svg :viewBox="`0 0 ${chartOf(drawerTopic).w} ${chartOf(drawerTopic).h}`" width="100%" height="110" aria-hidden="true">
                <defs>
                  <linearGradient id="htg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" :stop-color="sparkColor(drawerTopic)" stop-opacity="0.22" />
                    <stop offset="100%" :stop-color="sparkColor(drawerTopic)" stop-opacity="0.02" />
                  </linearGradient>
                </defs>
                <polygon :points="chartOf(drawerTopic).area" fill="url(#htg)" />
                <polyline :points="chartOf(drawerTopic).ly" fill="none" stroke="#c9cdd4" stroke-width="1.5" stroke-dasharray="4 3" />
                <polyline :points="chartOf(drawerTopic).cur" fill="none" :stroke="sparkColor(drawerTopic)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div class="lg"><span><i :style="{ background: sparkColor(drawerTopic) }" />近30天热度</span><span><i style="background:#c9cdd4" />去年同期</span><span class="pk">区间峰值 {{ chartOf(drawerTopic).max.toFixed(1) }}</span></div>
            </div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">窗口播放量</span><span class="b2-fv">{{ drawerTopic.play.toFixed(1) }} 亿</span></div>
              <div class="b2-frow"><span class="b2-fl">讨论量</span><span class="b2-fv">{{ drawerTopic.discuss }} 万</span></div>
              <div class="b2-frow"><span class="b2-fl">搜索周环比</span><span class="b2-fv" :style="{ color: drawerTopic.searchWow >= 0 ? '#f53f3f' : '#00b42a' }">{{ wowText(drawerTopic.searchWow) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">去年同期热度</span><span class="b2-fv">{{ drawerTopic.lastYear.toFixed(1) }}</span></div>
            </div>
          </div>
          <div class="b2-sec">
            <div class="b2-sec-t">热度依据</div>
            <div class="b2-ht-ev">
              <div class="e"><span class="b2-pk-point lg">{{ drawerTopic.drive }}</span><span class="ds">话题播放 {{ drawerTopic.play.toFixed(1) }} 亿 · 讨论 {{ drawerTopic.discuss }} 万，内容动能{{ drawerTopic.trend === 'up' ? '持续走高' : drawerTopic.trend === 'down' ? '收尾回落' : '保持平稳' }}</span></div>
              <div class="e"><span class="b2-pk-point lg">搜索动能</span><span class="ds">搜索周环比 {{ wowText(drawerTopic.searchWow) }}，去年同期热度 {{ drawerTopic.lastYear.toFixed(1) }}，今年{{ drawerTopic.heat >= drawerTopic.lastYear ? '高于' : '低于' }}去年</span></div>
              <div class="e"><span class="b2-pk-point lg">窗口适配</span><span class="ds">窗口 {{ drawerTopic.windowStart }} → {{ drawerTopic.windowEnd }}（{{ topicState(drawerTopic) }}），{{ topicState(drawerTopic) === '窗口内' ? '当前具备保护生效条件' : '当前不产生保护' }}</span></div>
            </div>
          </div>
          <div class="b2-sec">
            <div class="b2-sec-t">覆盖投放中计划</div>
            <div v-if="drawerPlans.length" class="b2-ht-plans">
              <div v-for="p in drawerPlans" :key="p.id" class="p">
                <span class="nm" :title="p.name">{{ p.name }}</span>
                <span class="v">消耗 {{ fmtMoney(p.spend) }}</span>
                <span class="v">毛利ROI {{ fmtRoi(roiGrossOf(p)) }}</span>
              </div>
            </div>
            <div v-else class="b2-empty">该类目当前无投放中计划</div>
            <div class="b2-tip">启用保护后，窗口内命中类目的计划 ROI 止损降级为观察；无消耗/预算撞线等硬止损不受保护。</div>
          </div>
          <div class="b2-sec">
            <div class="b2-sec-t">窗口保护</div>
            <div class="b2-ht-project">
              <button type="button" class="b2-switch" :class="{ on: drawerTopic.enabled }" @click="onToggle(drawerTopic)"><i /></button>
              <span class="tx">{{ drawerTopic.enabled ? '保护中：命中类目计划在窗口内享受止损降级观察' : '已停用：命中类目计划按毛利口径正常判定' }}</span>
              <button type="button" class="b2-btn" @click="emit('goto', 'strategy')">前往停投策略</button>
            </div>
          </div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="drawerId = null">关闭</button>
          <button type="button" class="b2-btn" :class="drawerTopic.enabled ? '' : 'primary'" @click="onToggle(drawerTopic)">{{ drawerTopic.enabled ? '停用保护' : '启用保护' }}</button>
        </div>
      </div>
    </template>
  </div>
</template>