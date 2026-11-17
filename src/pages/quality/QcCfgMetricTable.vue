<script setup lang="ts">
/* ---------- 维度分指标配置（统一表）：原「权重配置指标表」与「维度分指标配置」合一——
   指标＝配置项（数据类型/数据来源/维度内权重/满分线/零分线），取代写死指标；按平台独立存储。
   editable=true：指标配置页（新增/编辑/删除）；只读：权重与豁免原页 ---------- */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import MultiSelect from '../../components/MultiSelect.vue';
import { pushToast } from '../../components/toast';
import type { AuditPlat } from './qcAuditData';
import {
  CFG_DIMS, CFG_DIM_CN, CFG_DIM_COLOR, CFG_DTYPES, CFG_DTYPE_META, FIXED_REAL_TYPES,
  realMetricNames, realCaliberOf, HIT_SCOPES, HIT_SCOPE_LABEL, hitSelLabel,
  loadCfgMetrics, saveCfgMetrics,
  catNames, subsOfCat, metricNameOf, srcLabelsOf,
  type CfgDim, type CfgDType, type CfgMetric, type HitScope,
} from './qcMetricCfgData';
import '../knowledge/Knowledge.css';

const props = withDefaults(defineProps<{ plat: AuditPlat; editable?: boolean }>(), { editable: false });

/* 配置按平台独立持有：切换平台即整段换口径 */
const metrics = ref<CfgMetric[]>(loadCfgMetrics(props.plat));
/* 合计≠100% 的配置不落盘（同权重页保存校验口径）；调整回 100% 后随下次改动自动落盘 */
const persist = () => { if (CFG_DIMS.some((d) => indSum(d) !== 100)) return; saveCfgMetrics(props.plat, metrics.value); };
const now = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
watch(() => props.plat, (p) => { metrics.value = loadCfgMetrics(p); closeModal(); kw.value = ''; editingDims.value = {}; });

const kw = ref('');
const rowsOf = (d: CfgDim) => metrics.value.filter((m) =>
  m.dim === d && (!kw.value.trim() || metricNameOf(m).includes(kw.value.trim())));
const allOf = (d: CfgDim) => metrics.value.filter((m) => m.dim === d);
const indSum = (d: CfgDim) => allOf(d).reduce((a, b) => a + (b.weight || 0), 0);
/* 维度级查看/编辑态：编辑态才展示操作列、并支持新增该维度指标 */
const editingDims = ref<Partial<Record<CfgDim, boolean>>>({});
const isEditing = (d: CfgDim) => !!editingDims.value[d];
const setEditing = (d: CfgDim, v: boolean) => { editingDims.value = { ...editingDims.value, [d]: v }; };

/* 新增/编辑：右侧抽屉表单。归属维度不在表单内——从哪个维度模块点「新增指标」即归属该维度。
   字段序＝指标名称→数据类型→（真实:指标 / 命中:命中来源→问题小类跨大类合并）→维度内权重→满分线→零分线 */
const showModal = ref(false);
const editing = ref<CfgMetric | null>(null);
const SUB_ALL = '按大类口径（全部小类）';
interface Form { dim: CfgDim; dtype: CfgDType; name: string; metric: string; cats: string[]; subs: Record<string, string[]>; scope: HitScope; weight: number; fullLine: number; zeroLine: number; }
const form = ref<Form>({ dim: '商品', dtype: '差评率', name: '', metric: '差评率', cats: [], subs: {}, scope: '全部', weight: 0, fullLine: 0, zeroLine: 0 });
const CAT_OPTS = catNames();
/* 每个数据源全局只能配置一次：已被任一维度配置的真实指标（固定档以类型名为指标名） */
const usedReal = computed(() => new Set(metrics.value.filter((m) => m.dtype !== '命中问题' && m.id !== (editing.value?.id ?? null)).map((m) => m.metric)));
const isReal = computed(() => form.value.dtype !== '命中问题');
const isFixed = computed(() => FIXED_REAL_TYPES.includes(form.value.dtype));
/* 售后数据保留二级指标下拉（已用全局置灰）；固定档在数据类型下拉按类型名置灰。
   当前值不豁免：数据源全局唯一，编辑态切走即无法切回，与其它已用档一致置灰 */
const metricOpts = computed(() => realMetricNames('售后数据').map((n) => ({ value: n, label: n, disabled: usedReal.value.has(n) })));
const dtypeOpts = computed(() => CFG_DTYPES.map((t) => ({
  value: t,
  label: t,
  disabled: FIXED_REAL_TYPES.includes(t)
    ? usedReal.value.has(t)
    : t === '售后数据' ? realMetricNames('售后数据').every((n) => usedReal.value.has(n)) : false,
})));
const firstMetricOf = (dtype: CfgDType): string => (FIXED_REAL_TYPES.includes(dtype) ? dtype : realMetricNames(dtype)[0] ?? '');
const blankOf = (dtype: CfgDType): Form => dtype === '命中问题'
  ? { dim: form.value.dim, dtype, name: form.value.name, metric: '', cats: CAT_OPTS[0] ? [CAT_OPTS[0]] : [], subs: {}, scope: form.value.scope, weight: form.value.weight, fullLine: form.value.fullLine, zeroLine: form.value.zeroLine }
  : { dim: form.value.dim, dtype, name: form.value.name, metric: firstMetricOf(dtype), cats: [], subs: {}, scope: form.value.scope, weight: form.value.weight, fullLine: form.value.fullLine, zeroLine: form.value.zeroLine };
/* 新增默认落在首个未占用的数据源（全占则回落命中问题），避免开档即撞全局唯一校验 */
const firstFreeReal = (): { dtype: CfgDType; metric: string } | null => {
  const free = FIXED_REAL_TYPES.find((t) => !usedReal.value.has(t));
  if (free) return { dtype: free, metric: free };
  const after = realMetricNames('售后数据').find((n) => !usedReal.value.has(n));
  return after ? { dtype: '售后数据', metric: after } : null;
};
const openAdd = (d?: CfgDim) => {
  editing.value = null;
  const free = firstFreeReal();
  form.value = {
    dim: d ?? '商品', dtype: free ? free.dtype : '命中问题', name: '', metric: free ? free.metric : '',
    cats: free ? [] : CAT_OPTS[0] ? [CAT_OPTS[0]] : [], subs: {}, scope: '全部', weight: 0, fullLine: 0, zeroLine: 0,
  };
  showModal.value = true;
};
const openEdit = (m: CfgMetric) => {
  editing.value = m;
  const hit = m.dtype === '命中问题';
  const cats = hit ? [...new Set(m.hits.map((h) => h.cat))] : [];
  const subs: Record<string, string[]> = {};
  for (const c of cats) subs[c] = m.hits.filter((h) => h.cat === c && h.sub).map((h) => h.sub);
  form.value = {
    dim: m.dim, dtype: m.dtype, name: m.name, metric: m.metric,
    cats, subs, scope: hit ? m.scope : '全部',
    weight: m.weight, fullLine: m.fullLine, zeroLine: m.zeroLine,
  };
  showModal.value = true;
};
const closeModal = () => { showModal.value = false; };
const pickDtype = (t: string) => { form.value = { ...blankOf(t as CfgDType), dim: form.value.dim, weight: form.value.weight, fullLine: form.value.fullLine, zeroLine: form.value.zeroLine }; };
const onCatsChange = (v: string[]) => {
  const next: Record<string, string[]> = {};
  for (const c of v) next[c] = form.value.subs[c] ?? [];
  form.value.cats = v;
  form.value.subs = next;
};
const removeCat = (c: string) => {
  form.value.cats = form.value.cats.filter((x) => x !== c);
  const next = { ...form.value.subs };
  delete next[c];
  form.value.subs = next;
};
/* 全部＝该大类全部小类口径（subs 空）；选全部时所有小类标签同显选中态，点单个标签即从全选中剔除（已被其它指标占用的小类自动排除）；
   勾满全部小类归一为空（回到全部态），取消到最后一条再取消也回到全部态 */
const pickSub = (c: string, s: string) => {
  const all = subsOfCat(c);
  const cur = form.value.subs[c] ?? [];
  let next: string[];
  if (s === SUB_ALL) next = [];
  else if (!cur.length) next = all.filter((x) => x !== s && !subUsed(c, x));
  else next = cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
  if (next.length === all.length) next = [];
  form.value.subs = { ...form.value.subs, [c]: next };
};
const subOn = (c: string, s: string) => {
  const cur = form.value.subs[c] ?? [];
  return !cur.length || cur.includes(s);
};
/* 命中小类同样全局只能配置一次：其它行已配置的小类（含该大类全部小类档）置灰 */
const usedHits = computed(() => metrics.value.filter((m) => m.dtype === '命中问题' && m.id !== (editing.value?.id ?? null)).flatMap((m) => m.hits));
const subUsed = (c: string, s: string) => usedHits.value.some((h) => h.cat === c && (h.sub === s || h.sub === ''));
const allUsed = (c: string) => usedHits.value.some((h) => h.cat === c);
const num = (v: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n * 10) / 10)) : min;
};
/* 命中来源档样式键：两者都有 / 仅AI分析 / 仅客服打标 三档异色 */
const scopeCls = (m: CfgMetric) => (m.scope === '全部' ? 'both' : m.scope === 'AI分析' ? 'ai' : 'cs');
/* 命中小类标签单行展示：按实际换行测量，超出折叠 +N（首行留一位给 +N），悬浮气泡列剩余；
   气泡 Teleport 到 body 固定定位——表体 overflow:hidden 圆角裁切会截断格内绝对定位气泡 */
const tagWraps = new Map<string, HTMLElement>();
const tagLimit = ref<Record<string, number>>({});
const setTagWrap = (id: string) => (el: Element | ComponentPublicInstance | null) => {
  if (el instanceof HTMLElement) tagWraps.set(id, el);
  else tagWraps.delete(id);
};
const shownHits = (m: CfgMetric) => { const l = tagLimit.value[m.id]; return l ? m.hits.slice(0, l) : m.hits; };
const restHits = (m: CfgMetric) => { const l = tagLimit.value[m.id]; return l ? m.hits.slice(l) : []; };
const measureTags = () => {
  const next: Record<string, number> = {};
  for (const [id, el] of tagWraps) {
    const chips = [...el.children] as HTMLElement[];
    if (!chips.length) continue;
    const tops = [...new Set(chips.map((c) => c.offsetTop))].sort((a, b) => a - b);
    if (tops.length > 1) next[id] = Math.max(chips.filter((c) => c.offsetTop <= tops[0]).length - 1, 1);
  }
  tagLimit.value = next;
};
/* 重测时机：首渲染/配置增删改/搜索过滤/查看编辑态（列数即列宽变化）/窗宽变化 */
const remeasureTags = () => { tagLimit.value = {}; nextTick(measureTags); };
onMounted(remeasureTags);
watch([metrics, kw, editingDims], remeasureTags, { deep: true });
window.addEventListener('resize', remeasureTags);
onBeforeUnmount(() => window.removeEventListener('resize', remeasureTags));
const bubble = ref<CfgMetric | null>(null);
const bubblePos = ref({ x: 0, y: 0 });
let bubbleTimer: number | undefined;
const openBubble = (m: CfgMetric, e: MouseEvent) => {
  window.clearTimeout(bubbleTimer);
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  bubblePos.value = { x: r.left, y: r.bottom + 6 };
  bubble.value = m;
};
const holdBubble = () => window.clearTimeout(bubbleTimer);
const closeBubble = () => { bubbleTimer = window.setTimeout(() => { bubble.value = null; }, 120); };
const bubbleRest = computed(() => (bubble.value ? restHits(bubble.value) : []));
const submit = () => {
  const f = form.value;
  const name = f.name.trim();
  if (!name) return pushToast('请填写指标名称');
  if (f.weight < 0 || f.weight > 100) return pushToast('维度内权重需在 0~100 之间');
  if (f.zeroLine <= f.fullLine) return pushToast('零分线需大于满分线');
  const afterSum = metrics.value.filter((m) => m.dim === f.dim && m.id !== (editing.value?.id ?? null)).reduce((a, b) => a + (b.weight || 0), 0) + f.weight;
  if (afterSum !== 100) return pushToast(`「${CFG_DIM_CN[f.dim]}」权重合计需为 100%（保存后为 ${afterSum}%），请调整后再保存`, 'error');
  const editId = editing.value?.id ?? null;
  if (metrics.value.some((m) => m.id !== editId && m.dim === f.dim && m.name === name)) {
    return pushToast(`「${CFG_DIM_CN[f.dim]}」已存在同名指标，请换一个名称区分`);
  }
  /* 命中问题：跨大类勾选的小类合并为同一指标统计（单行持有小类清单＋命中来源档） */
  if (f.dtype === '命中问题') {
    const hits: { cat: string; sub: string }[] = [];
    for (const c of f.cats) {
      const sel = f.subs[c] ?? [];
      if (!sel.length) hits.push({ cat: c, sub: '' });
      else for (const s of sel) hits.push({ cat: c, sub: s });
    }
    if (!hits.length) return pushToast('请选择命中问题大类');
    for (const h of hits) {
      const dup = metrics.value.find((m) => m.id !== editId && m.dtype === '命中问题' && m.hits.some((x) => x.cat === h.cat && (x.sub === h.sub || x.sub === '' || h.sub === '')));
      if (dup) return pushToast(`命中小类「${hitSelLabel(h)}」已在「${CFG_DIM_CN[dup.dim]}」配置，每个数据源只能选择一次`, 'error');
    }
    if (editing.value) {
      Object.assign(editing.value, { name, hits, scope: f.scope, weight: f.weight, fullLine: f.fullLine, zeroLine: f.zeroLine, updatedAt: now() });
      pushToast('指标配置已更新');
    } else {
      metrics.value.push({ id: `mc${Date.now()}`, dim: f.dim, dtype: '命中问题', metric: '', name, hits, scope: f.scope, weight: f.weight, fullLine: f.fullLine, zeroLine: f.zeroLine, demo: f.fullLine, updatedAt: now() });
      pushToast('指标已新增');
    }
    persist();
    showModal.value = false;
    return;
  }
  /* 真实数据：固定指标单行；数据源全局唯一 */
  if (!f.metric) return pushToast('请选择指标');
  const dupReal = metrics.value.find((m) => m.id !== editId && m.dtype !== '命中问题' && m.metric === f.metric);
  if (dupReal) return pushToast(`数据源「${f.metric}」已在「${CFG_DIM_CN[dupReal.dim]}」配置，每个数据源只能选择一次`, 'error');
  if (editing.value) {
    Object.assign(editing.value, { name, dtype: f.dtype, metric: f.metric, hits: [], weight: f.weight, fullLine: f.fullLine, zeroLine: f.zeroLine, updatedAt: now() });
    pushToast('指标配置已更新');
  } else {
    metrics.value.push({ id: `mc${Date.now()}`, dim: f.dim, dtype: f.dtype, metric: f.metric, name, hits: [], scope: '全部', weight: f.weight, fullLine: f.fullLine, zeroLine: f.zeroLine, demo: f.fullLine, updatedAt: now() });
    pushToast('指标已新增');
  }
  persist();
  showModal.value = false;
};
/* 列表编辑态行内改权重/满分线/零分线：夹紧取值即存 */
const setNum = (m: CfgMetric, k: 'weight' | 'fullLine' | 'zeroLine', v: number, min: number, max: number) => {
  m[k] = num(v, min, max);
  m.updatedAt = now();
  persist();
};
const remove = (m: CfgMetric) => {
  if (!window.confirm(`确认删除指标「${metricNameOf(m)}」？删除后该维度分将不再统计此指标。`)) return;
  metrics.value = metrics.value.filter((x) => x.id !== m.id);
  persist();
  pushToast('指标已删除');
};
/* 平台切换守卫：抽屉打开或存在未落盘修改时切平台先确认 */
const finishEdit = (d: CfgDim) => {
  if (indSum(d) !== 100) return pushToast(`「${CFG_DIM_CN[d]}」权重合计需为 100%（当前 ${indSum(d)}%），请调整后再保存`, 'error');
  setEditing(d, false);
};
const dirty = () => JSON.stringify(metrics.value) !== JSON.stringify(loadCfgMetrics(props.plat));
const blockPlatChange = () => (showModal.value || dirty()) && !window.confirm(`正在编辑「${props.plat}」指标配置，切换平台将放弃未保存的修改，是否继续？`);
defineExpose({ blockPlatChange });
</script>

<template>
  <div class="qc-au-sec">
    <div class="qc-au-sec-hd">
      <span class="qc-au-sec-t">维度分指标配置</span>
      <div class="qc-au-headops">
        <span class="sg-inputwrap qc-cfg-search">
          <input class="sg-input" placeholder="搜索指标名称" :value="kw" @input="kw = ($event.target as HTMLInputElement).value" />
          <button v-if="kw" type="button" class="sg-clear" title="清除" @click="kw = ''">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" /></svg>
          </button>
        </span>
      </div>
    </div>

    <!-- 每个维度独立成卡：卡头＝维度+合计+计数+查看/编辑动作（计数/新增统一下沉到维度）；
         查看态只读，编辑态才展示操作列、并支持新增该维度指标 -->
    <div v-for="d in CFG_DIMS" :key="d" class="qc-au-card qc-cfg-dimcard">
      <div class="qc-cfg-dimhd">
        <span class="qc-au-dimchip"><i :style="{ background: CFG_DIM_COLOR[d] }"></i>{{ CFG_DIM_CN[d] }}</span>
        <span class="qc-au-dimsum" :class="indSum(d) !== 100 ? 'bad' : ''">合计 {{ indSum(d) }}%</span>
        <span class="qc-cfg-count">共 {{ allOf(d).length }} 条</span>
        <div class="qc-cfg-dimops">
          <template v-if="editable">
            <template v-if="isEditing(d)">
              <button type="button" class="sg-btn primary sm" @click="openAdd(d)">
                <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 2.5v11M2.5 8h11" /></svg>
                新增指标
              </button>
              <button type="button" class="sg-btn sm" @click="finishEdit(d)">完成</button>
            </template>
            <button v-else type="button" class="sg-btn primary sm" @click="setEditing(d, true)">编辑</button>
          </template>
        </div>
      </div>
      <div v-if="indSum(d) !== 100" class="qc-cfg-sumerr">维度内权重合计需为 100%（当前 {{ indSum(d) }}%），调整回 100% 后自动保存</div>
      <table class="qc-au-tbl qc-cfg-tbl">
        <thead>
          <!-- 列宽：指标名称列吃余宽（名称+标签行需要空间），其余列按内容收敛定宽 -->
          <tr>
            <th>指标名称</th>
            <th style="width: 120px">数据类型</th>
            <th style="width: 170px">数据来源</th>
            <th class="qc-au-c" style="width: 100px">权重(%)</th>
            <th class="qc-au-c" style="width: 90px">满分线</th>
            <th class="qc-au-c" style="width: 90px">零分线</th>
            <th v-if="editable && isEditing(d)" style="width: 120px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in rowsOf(d)" :key="m.id">
            <td>
              <span class="qc-cfg-name">{{ m.name }}</span>
              <em v-if="m.dtype !== '命中问题'" class="qc-cfg-realtag">真实数据</em>
              <span v-else :ref="setTagWrap(m.id)" class="qc-cfg-hittags">
                <em v-for="h in shownHits(m)" :key="`${h.cat}-${h.sub}`" class="qc-cfg-hittag" :title="`${h.cat} · ${h.sub || '全部小类'}`">{{ hitSelLabel(h) }}</em>
                <em v-if="restHits(m).length" class="qc-cfg-hittag qc-cfg-hitmore" @mouseenter="openBubble(m, $event)" @mouseleave="closeBubble">+{{ restHits(m).length }}</em>
              </span>
            </td>
            <td><span class="qc-cfg-dtype" :style="{ background: CFG_DTYPE_META[m.dtype].bg, color: CFG_DTYPE_META[m.dtype].color }">{{ m.dtype }}</span></td>
            <td>
              <span v-if="m.dtype === '命中问题'" class="qc-cfg-scope" :class="scopeCls(m)">{{ HIT_SCOPE_LABEL[m.scope] }}</span>
              <span v-else class="qc-au-src">{{ srcLabelsOf(m)[0] }}</span>
            </td>
            <td class="qc-au-c qc-au-mono">
              <input v-if="editable && isEditing(d)" class="qc-au-num sm" :class="indSum(d) !== 100 ? 'err' : ''" type="number" min="0" max="100" :value="m.weight" @input="setNum(m, 'weight', Number(($event.target as HTMLInputElement).value), 0, 100)">
              <template v-else>{{ m.weight }}</template>
            </td>
            <td class="qc-au-c qc-au-mono">
              <input v-if="editable && isEditing(d)" class="qc-au-num sm" type="number" min="0" step="0.1" :value="m.fullLine" @input="setNum(m, 'fullLine', Number(($event.target as HTMLInputElement).value), 0, 9999)">
              <template v-else>{{ m.fullLine }}</template>
            </td>
            <td class="qc-au-c qc-au-mono">
              <input v-if="editable && isEditing(d)" class="qc-au-num sm" type="number" min="0" step="0.1" :value="m.zeroLine" @input="setNum(m, 'zeroLine', Number(($event.target as HTMLInputElement).value), 0, 9999)">
              <template v-else>{{ m.zeroLine }}</template>
            </td>
            <td v-if="editable && isEditing(d)">
              <div class="qc-au-ops">
                <a @click="openEdit(m)">编辑</a>
                <a class="danger" @click="remove(m)">删除</a>
              </div>
            </td>
          </tr>
          <tr v-if="!rowsOf(d).length">
            <td :colspan="editable && isEditing(d) ? 7 : 6" class="qc-cfg-empty">{{ allOf(d).length ? '暂无匹配指标' : `暂无「${CFG_DIM_CN[d]}」指标${editable ? '，点「新增指标」添加' : ''}` }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 新增/编辑指标：右侧抽屉 -->
    <template v-if="showModal">
      <div class="drawer-mask" @click="closeModal" />
      <div class="drawer qc-au-dr">
        <div class="drawer-head">
          <div class="d-title">{{ editing ? '编辑指标' : '新增指标' }}</div>
          <span class="x" @click="closeModal">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        </div>
        <div class="drawer-body">
          <div class="sg-field">
            <label>指标名称<span class="qc-au-req">*</span></label>
            <input class="sg-input" placeholder="如：商品差评率专项" :value="form.name" @input="form.name = ($event.target as HTMLInputElement).value">
            <span class="qc-cfg-calhint">自定义名称，用于同维度多指标区分</span>
          </div>
          <div class="sg-field">
            <label>数据类型<span class="qc-au-req">*</span></label>
            <BubbleSelect class-name="sg-select" :options="dtypeOpts" :value="form.dtype" @change="pickDtype" />
            <span v-if="isFixed" class="qc-cfg-calhint">{{ realCaliberOf(form.dtype, form.dtype) }}</span>
          </div>

          <!-- 真实数据类型：售后数据按归因固定指标选一（已用全局置灰）；固定档数据类型即指标，无二级下拉 -->
          <div v-if="isReal && !isFixed" class="sg-field">
            <label>指标<span class="qc-au-req">*</span></label>
            <BubbleSelect class-name="sg-select" :options="metricOpts" :value="form.metric" @change="(v: string) => (form.metric = v)" />
            <span v-if="form.metric" class="qc-cfg-calhint">{{ realCaliberOf(form.dtype, form.metric) }}</span>
          </div>

          <!-- 命中问题类：命中来源三档 → 问题小类（跨大类勾选合并统计）。固定档真实类型无二级配置，两段均不渲染 -->
          <template v-if="!isReal">
            <div class="sg-field">
              <label>命中来源<span class="qc-au-req">*</span></label>
              <div class="qc-cfg-seg">
                <button v-for="s in HIT_SCOPES" :key="s" type="button" :class="{ on: form.scope === s }" @click="form.scope = s">{{ s }}</button>
              </div>
              <span class="qc-cfg-calhint">问题原因的两类数据来源：AI 自动分析、客服人工打标；选「全部」即两源合并统计</span>
            </div>
            <div class="sg-field">
              <label>问题小类<span class="qc-au-req">*</span></label>
              <MultiSelect class-name="sg-select" :value="form.cats" :options="CAT_OPTS" placeholder="请选择命中问题大类（可多选）" @change="onCatsChange" />
              <div v-if="form.cats.length" class="qc-cfg-catblks">
                <div v-for="c in form.cats" :key="c" class="qc-cfg-catblk">
                  <div class="qc-cfg-cathd">
                    <span class="qc-cfg-catname">{{ c }}</span>
                    <button type="button" class="qc-cfg-catx" title="移除" @click="removeCat(c)">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                    </button>
                  </div>
                  <div class="qc-cfg-subtags">
                    <button type="button" class="kb-scene-tag" :class="{ on: !(form.subs[c] || []).length }" :disabled="allUsed(c)" :title="allUsed(c) ? '该大类已在其它指标配置' : '按大类口径（全部小类）'" @click="pickSub(c, SUB_ALL)">全部</button>
                    <button v-for="s in subsOfCat(c)" :key="s" type="button" class="kb-scene-tag" :class="{ on: subOn(c, s) }" :disabled="subUsed(c, s)" :title="subUsed(c, s) ? '已在其它指标配置' : ''" @click="pickSub(c, s)">{{ s }}</button>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- 评分口径：维度内权重 + 满分线 + 零分线 -->
          <div class="sg-field">
            <label>维度内权重<span class="qc-au-req">*</span></label>
            <div class="qc-cfg-numrow">
              <input class="qc-au-num" type="number" min="0" max="100" :value="form.weight" @input="form.weight = num(Number(($event.target as HTMLInputElement).value), 0, 100)">
              <span class="qc-au-unit">%</span>
              <span class="qc-cfg-numhint">同维度合计建议 100%（当前 {{ indSum(form.dim) }}%）</span>
            </div>
          </div>
          <div class="sg-field">
            <label>满分线<span class="qc-au-req">*</span></label>
            <div class="qc-cfg-numrow">
              <input class="qc-au-num" type="number" min="0" :step="form.dtype === '命中问题' ? 1 : 0.1" :value="form.fullLine" @input="form.fullLine = num(Number(($event.target as HTMLInputElement).value), 0, 9999)">
              <span class="qc-au-unit">{{ form.dtype === '命中问题' ? '次' : '%' }}</span>
              <span class="qc-cfg-numhint">实际值 ≤ 满分线按 100 分</span>
            </div>
          </div>
          <div class="sg-field">
            <label>零分线<span class="qc-au-req">*</span></label>
            <div class="qc-cfg-numrow">
              <input class="qc-au-num" type="number" min="0" :step="form.dtype === '命中问题' ? 1 : 0.1" :value="form.zeroLine" @input="form.zeroLine = num(Number(($event.target as HTMLInputElement).value), 0, 9999)">
              <span class="qc-au-unit">{{ form.dtype === '命中问题' ? '次' : '%' }}</span>
              <span class="qc-cfg-numhint">实际值 ≥ 零分线按 0 分</span>
            </div>
          </div>
        </div>
        <div class="drawer-foot">
          <button type="button" class="btn" @click="closeModal">取消</button>
          <button type="button" class="btn primary" @click="submit">保存</button>
        </div>
      </div>
    </template>

    <!-- +N 悬浮气泡：固定定位挂 body，避开表体圆角裁切 -->
    <Teleport to="body">
      <span v-if="bubble" class="qc-cfg-hitbubble" :style="{ left: `${bubblePos.x}px`, top: `${bubblePos.y}px` }" @mouseenter="holdBubble" @mouseleave="closeBubble">
        <em v-for="h in bubbleRest" :key="`${h.cat}-${h.sub}`" class="qc-cfg-hittag">{{ hitSelLabel(h) }}</em>
      </span>
    </Teleport>
  </div>
</template>

<style scoped>
/* 维度卡头：维度+合计+计数左组，查看/编辑动作右组 */
.qc-cfg-dimhd { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.qc-cfg-dimhd .qc-au-dimsum { display: inline; margin-top: 0; }
.qc-cfg-count { font-size: 12px; color: #8b92a1; }
.qc-cfg-dimops { margin-left: auto; display: flex; align-items: center; gap: 8px; }
/* 合计≠100% 红底报错条＋权重输入红框（同权重页 .qc-au-sumerr / .err 规格） */
.qc-cfg-sumerr { margin: 0 0 12px; padding: 8px 12px; border: 1px solid var(--color-danger); border-radius: 8px; background: #fff5f5; color: var(--color-danger); font-size: var(--fs-aux); line-height: 20px; }
.qc-cfg-tbl .qc-au-num.err { border-color: var(--color-danger); background: #fff5f5; }
.qc-cfg-search { width: 220px; flex: none; }
.qc-cfg-tbl { table-layout: fixed; }
.qc-cfg-dtype { display: inline-block; font-size: 12px; border-radius: 6px; padding: 2px 8px; white-space: nowrap; }
/* 指标名称列：名称独行，真实数据标/命中小类标签各占其下一行（不挂描述性口径文案） */
.qc-cfg-name { display: block; }
.qc-cfg-realtag { display: inline-block; font-style: normal; font-size: 11px; color: #1f9d55; background: #e8f7ee; border-radius: 5px; padding: 1px 6px; margin-top: 4px; }
/* 命中来源：一体化分段胶囊（三档互斥） */
.qc-cfg-seg { display: inline-flex; align-items: center; background: #f2f3f7; border-radius: 10px; padding: 3px; gap: 2px; }
.qc-cfg-seg button { border: 0; background: none; border-radius: 8px; padding: 5px 14px; font-size: var(--fs-base); color: var(--color-text-2); cursor: pointer; }
.qc-cfg-seg button.on { background: #fff; color: var(--color-text-1); font-weight: var(--fw-medium); box-shadow: 0 1px 3px rgba(31, 35, 41, .12); }
/* 指标列：命中问题小类标签流 */
.qc-cfg-hittags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.qc-cfg-hittag { font-style: normal; font-size: 12px; color: #7c3aed; background: #f4edff; border-radius: 6px; padding: 2px 8px; }
/* 小类标签超出直展数折叠 +N：灰芯片；气泡 Teleport body 固定定位（盒规格同 .prob-bubble） */
.qc-cfg-hitmore { cursor: default; color: #8b92a1; background: #f2f3f7; }
.qc-cfg-hitbubble { position: fixed; z-index: 4300; display: flex; flex-wrap: wrap; gap: 6px; width: max-content; max-width: 260px; padding: 8px; background: #fff; border: 1px solid #e8ebf1; border-radius: 10px; box-shadow: 0 10px 30px rgba(26, 34, 56, .12); }
/* 数据来源列：命中来源三档异色（两者都有/仅AI分析/仅客服打标） */
.qc-cfg-scope { display: inline-block; font-size: 12px; border-radius: 6px; padding: 2px 8px; white-space: nowrap; }
.qc-cfg-scope.both { color: #7c3aed; background: #f4edff; }
.qc-cfg-scope.ai { color: #4f7cff; background: #eef4ff; }
.qc-cfg-scope.cs { color: #ff7d00; background: #fff7e8; }
.qc-cfg-empty { padding: 28px 0; text-align: center; color: #8b92a1; font-size: 13px; }
.qc-cfg-calhint { display: block; font-size: 12px; color: #8b92a1; margin-top: 6px; }
.qc-cfg-numrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.qc-cfg-numhint { font-size: 12px; color: #8b92a1; }
.qc-cfg-catblks { margin-top: 12px; display: flex; flex-direction: column; gap: 16px; }
.qc-cfg-catblk { padding-top: 12px; border-top: 1px solid var(--color-border-2, #eef0f4); }
.qc-cfg-catblk:first-child { padding-top: 0; border-top: 0; }
.qc-cfg-cathd { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
/* 抽屉字号两级收敛：字段标签=正文 14（原 12 偏小），大类组头=辅助 12（原 14 偏大），提示/标签恒 12 */
.qc-au-dr .sg-field > label { font-size: var(--fs-base); color: var(--color-text-2); }
.qc-cfg-catname { font-size: var(--fs-aux); font-weight: var(--fw-medium); color: var(--color-text-2); }
.qc-cfg-catx { display: flex; padding: 2px; border: 0; background: none; color: var(--color-text-3); cursor: pointer; }
.qc-cfg-catx:hover { color: var(--color-text-1); }
.qc-cfg-subtags { display: flex; flex-wrap: wrap; gap: 8px; }
/* .pm-page button 的 inherit 优先级高于 .kb-scene-tag，抽屉内标签须显式取回辅助字号；已配置数据源置灰不可点 */
.qc-cfg-subtags .kb-scene-tag { font-size: var(--fs-aux); }
.qc-cfg-subtags .kb-scene-tag:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
