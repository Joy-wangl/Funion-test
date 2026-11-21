<script setup lang="ts">
/* ---------- 稽查模型配置 · 稽查规则段（原豁免机制）：稽查周期（取数时间窗）＋豁免规则。
   平台由合并页统一下发；豁免按 类型 → 条件 → 方式 逐条命中，命中后该商品当期豁免稽查评分 ---------- */
import { computed, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import {
  DEFAULT_EXEMPTS,
  EXEMPT_METRICS,
  EXEMPT_MODES,
  EXEMPT_OPS,
  EXEMPT_TYPES,
  METRIC_BY_KEY,
  defaultCondOf,
  defaultCondsOf,
  exemptCondText,
  exemptNameText,
  type AuditPlat,
  type AuditScope,
  type ExemptCond,
  type ExemptMode,
  type ExemptOp,
  type ExemptRule,
  type ExemptType,
} from './qcAuditData';
import { pushToast } from '../../components/toast';

/* 平台/配置维度由指标配置页统一下发，本段只展示/编辑当前平台×维度的豁免规则；scope 变化经 :key 重挂载换存档 */
const props = withDefaults(defineProps<{ plat: AuditPlat; scope?: AuditScope }>(), { scope: 'product' });

const keyOf = () => (props.scope === 'series' ? 'funion:auditExempts:series' : 'funion:auditExempts');
const load = (): ExemptRule[] => {
  let list: ExemptRule[] | null = null;
  try {
    const raw = localStorage.getItem(keyOf());
    if (raw) list = JSON.parse(raw) as ExemptRule[];
  } catch { /* 损坏回退默认 */ }
  const base = (list ?? structuredClone(DEFAULT_EXEMPTS)).filter((r) => (EXEMPT_TYPES as readonly string[]).includes(r.type));
  /* 旧数据缺新增类型（如新店豁免）：按默认清单一次性补齐，不影响已有类型 */
  const types = new Set(base.map((r) => r.type));
  const missing = DEFAULT_EXEMPTS.filter((d) => !types.has(d.type)).map((d) => structuredClone(d));
  /* 旧数据无配置条件：按类型回填默认配置并重生成名称/条件文案；旧数据无适用平台：商品/店铺维度回填淘宝 */
  return [...base, ...missing].map((r) => {
    const withPlat: ExemptRule = r.plat ? r : { ...r, plat: '淘宝' };
    if (withPlat.conds && withPlat.conds.length) return withPlat;
    const conds = defaultCondsOf(withPlat.type);
    return { ...withPlat, conds, name: exemptNameText(conds), cond: exemptCondText(conds) };
  });
};

const rules = ref<ExemptRule[]>(load());

/* 稽查周期＝稽查取数时间窗（近 N 天）：按平台×维度分键存储，缺省 30 天 */
const CYCLE_KEY = (p: AuditPlat, scope: AuditScope) => (scope === 'series' ? `funion:auditCycle:series:${p}` : `funion:auditCycle:${p}`);
const CYCLE_DEFAULT = 30;
const loadCycle = (p: AuditPlat, scope: AuditScope): number => {
  try {
    const raw = localStorage.getItem(CYCLE_KEY(p, scope));
    if (raw !== null) {
      const n = Number(JSON.parse(raw));
      if (Number.isFinite(n)) return Math.max(1, Math.min(365, Math.round(n)));
    }
  } catch { /* 损坏回退缺省 */ }
  return CYCLE_DEFAULT;
};
const cycleDays = ref(loadCycle(props.plat, props.scope));
watch(() => props.plat, (p) => { cycleDays.value = loadCycle(p, props.scope); });
/* 未保存守卫：规则/周期改动后切换平台/维度先确认 */
const snap = () => JSON.stringify([rules.value, cycleDays.value]);
let baseline = snap();
const blockPlatChange = () => snap() !== baseline && !window.confirm(`正在编辑「${props.plat}」稽查规则，切换平台/配置维度将放弃未保存的修改，是否继续？`);
defineExpose({ blockPlatChange });
const setCycle = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  cycleDays.value = d === '' ? 1 : Math.min(365, Number(d));
};
const showModal = ref(false);
const editing = ref<ExemptRule | null>(null);
const form = ref<ExemptRule>({
  id: '', type: '新品豁免', plat: '淘宝', name: '', cond: '', conds: defaultCondsOf('新品豁免'), mode: '免考核', value: 0, enabled: true, updatedAt: '',
});
const now = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

const TYPE_META: Record<ExemptType, { bg: string; color: string }> = {
  新品豁免: { bg: '#eef4ff', color: '#4f7cff' },
  新店豁免: { bg: '#f4edff', color: '#7c3aed' },
  新链接豁免: { bg: '#e8f7ee', color: '#1f9d55' },
  低样本豁免: { bg: '#f6f7f9', color: '#8b92a1' },
};
const modeText = (r: ExemptRule) => (r.mode === '免考核' ? '免考核' : r.mode === '减权系数' ? `减权 ×${r.value.toFixed(1)}` : `延迟 ${r.value} 天考核`);

/* 列表序：仅当前平台规则，按类型（同 EXEMPT_TYPES 序）排列 */
const sortedRules = computed(() =>
  rules.value
    .filter((r) => r.plat === props.plat)
    .sort((a, b) => EXEMPT_TYPES.indexOf(a.type) - EXEMPT_TYPES.indexOf(b.type)),
);
/* 平台切换：关掉编辑中的抽屉，避免表单平台与页面平台错位 */
watch(() => props.plat, () => { showModal.value = false; });

const openAdd = () => {
  editing.value = null;
  form.value = { id: '', type: '新品豁免', plat: props.plat, name: '', cond: '', conds: defaultCondsOf('新品豁免'), mode: '免考核', value: 0, enabled: true, updatedAt: '' };
  showModal.value = true;
};
const openEdit = (r: ExemptRule) => {
  editing.value = r;
  form.value = { ...r, conds: (r.conds && r.conds.length ? r.conds : defaultCondsOf(r.type)).map((c) => ({ ...c })) };
  showModal.value = true;
};
const closeModal = () => { showModal.value = false; };

/* ---------- 配置式条件：指标下拉 + 比较符 + 阈值，多条件「或」连接 ---------- */
const metricOpts = computed(() => EXEMPT_METRICS[form.value.type].map((m) => ({ value: m.key, label: m.label })));
const opOpts: string[] = [...EXEMPT_OPS];
const typeOpts: string[] = [...EXEMPT_TYPES];
const modeOpts: string[] = [...EXEMPT_MODES];
const metricDef = (c: ExemptCond) => METRIC_BY_KEY[c.metric] ?? EXEMPT_METRICS[form.value.type][0];
const unusedMetrics = computed(() => EXEMPT_METRICS[form.value.type].filter((m) => !form.value.conds.some((c) => c.metric === m.key)));
const pickType = (t: ExemptType) => { form.value.type = t; form.value.conds = defaultCondsOf(t); };
const setCondMetric = (c: ExemptCond, key: string) => { Object.assign(c, defaultCondOf(METRIC_BY_KEY[key])); };
const addCond = () => { const m = unusedMetrics.value[0]; if (m) form.value.conds.push(defaultCondOf(m)); };
const removeCond = (i: number) => { if (form.value.conds.length > 1) form.value.conds.splice(i, 1); };
const genName = computed(() => exemptNameText(form.value.conds));
/* 方式切换带入合理初值：减权系数 50%、延迟 7 天，避免 0 值配置 */
const pickMode = (m: ExemptMode) => {
  form.value.mode = m;
  if (m === '减权系数' && (form.value.value <= 0 || form.value.value >= 1)) form.value.value = 0.5;
  if (m === '延迟考核' && form.value.value <= 0) form.value.value = 7;
};
/* 减权系数以百分比配置（10%~90%），存储仍为 0~1 系数 */
const pct = computed(() => Math.round(form.value.value * 100));
const setPct = (v: number) => { form.value.value = v / 100; };
/* 数值盒（阈值/系数/天数）纯文本输入：仅取数字并夹取区间，清空即回落最小值 */
const setNum = (raw: string, min: number, max: number, apply: (n: number) => void) => {
  const d = raw.replace(/\D/g, '');
  apply(d === '' ? min : Math.min(max, Number(d)));
};

const submit = () => {
  if (!form.value.conds.length) return pushToast('请配置豁免条件');
  /* 同类型每平台仅一条：阈值就地编辑，禁重复挂同平台规则 */
  const dup = rules.value.find((x) => x.id !== editing.value?.id && x.type === form.value.type && x.plat === form.value.plat);
  if (dup) return pushToast(`「${form.value.plat ?? '全平台'}」已有${form.value.type}规则，请直接编辑该条`);
  const conds = form.value.conds.map((c) => ({ ...c }));
  form.value.name = exemptNameText(conds);
  form.value.cond = exemptCondText(conds);
  if (editing.value) {
    Object.assign(editing.value, { ...form.value, conds, updatedAt: now() });
  } else {
    rules.value.push({ ...form.value, conds, id: `ex${Date.now()}`, updatedAt: now() });
  }
  showModal.value = false;
  pushToast(editing.value ? '豁免规则已更新' : '豁免规则已添加');
};
const remove = (r: ExemptRule) => {
  if (!window.confirm(`确认删除豁免规则「${r.name}」？删除后该类型不再豁免。`)) return;
  rules.value = rules.value.filter((x) => x.id !== r.id);
  pushToast('豁免规则已删除');
};
const toggle = (r: ExemptRule) => { r.enabled = !r.enabled; };

const save = () => {
  localStorage.setItem(keyOf(), JSON.stringify(rules.value));
  localStorage.setItem(CYCLE_KEY(props.plat, props.scope), JSON.stringify(cycleDays.value));
  baseline = snap();
  pushToast('稽查规则配置已保存');
};
const reset = () => {
  /* 仅恢复当前平台默认规则与周期，其它平台配置不受影响 */
  const defaults = structuredClone(DEFAULT_EXEMPTS).filter((d) => d.plat === props.plat);
  rules.value = [...rules.value.filter((r) => r.plat !== props.plat), ...defaults];
  cycleDays.value = CYCLE_DEFAULT;
  pushToast(`已恢复「${props.plat}」默认稽查规则`);
};
</script>

<template>
  <div class="qc-au-sec">
    <!-- 稽查周期：稽查取数时间窗，各平台独立配置 -->
    <div class="qc-au-sec-hd">
      <span class="qc-au-sec-t">稽查周期</span>
    </div>
    <div class="qc-au-card">
      <div class="qc-au-gate-in">
        <div class="qc-au-gate-row">
          <span class="qc-au-lab">取数时间窗</span>
          <input class="qc-au-num" type="number" min="1" max="365" :value="cycleDays" @input="setCycle(($event.target as HTMLInputElement).value)">
          <span class="qc-au-unit">天</span>
          <span class="qc-au-cycle-tip">稽查数据（差评 / 售后 / 会话 / 命中问题）均统计近 {{ cycleDays }} 天内的记录</span>
        </div>
      </div>
    </div>

    <div class="qc-au-sec-hd">
      <span class="qc-au-sec-t">豁免规则</span>
      <div class="qc-au-headops">
        <span class="qc-au-tip">共 {{ sortedRules.length }} 条 · 生效 {{ sortedRules.filter((r) => r.enabled).length }} 条</span>
        <button type="button" class="sg-btn primary sm" @click="openAdd">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 2.5v11M2.5 8h11" /></svg>
          新增豁免
        </button>
      </div>
    </div>
    <div class="qc-au-banner">
      <span class="qc-au-banner-ico">!</span>
      <span>豁免按「类型 → 条件 → 方式」逐条命中，仅对「{{ plat }}」平台生效：命中任一启用规则后，{{ scope === 'series' ? '该系列编码' : '该商品' }}当考核周期不参与稽查评分；减权系数按比例降低稽查权重，延迟考核顺延对应天数后再计入。</span>
    </div>

    <div class="qc-au-card">
      <table class="qc-au-tbl">
        <thead>
          <tr>
            <th style="width: 110px">豁免类型</th>
            <th>规则名称</th>
            <th>豁免条件</th>
            <th style="width: 130px">豁免方式</th>
            <th style="width: 170px">更新时间</th>
            <th style="width: 64px">生效</th>
            <th style="width: 110px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in sortedRules" :key="r.id" :class="r.enabled ? '' : 'off'">
            <td><span class="qc-au-tag" :style="{ background: TYPE_META[r.type].bg, color: TYPE_META[r.type].color }">{{ r.type }}</span></td>
            <td>{{ r.name }}</td>
            <td class="qc-au-plat">{{ r.cond }}</td>
            <td>{{ modeText(r) }}</td>
            <td>{{ r.updatedAt }}</td>
            <td>
              <button type="button" class="qc-au-switch" :class="r.enabled ? 'on' : ''" @click="toggle(r)"><i /></button>
            </td>
            <td>
              <div class="qc-au-ops">
                <a @click="openEdit(r)">编辑</a>
                <a class="danger" @click="remove(r)">删除</a>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="qc-au-foot">
      <button type="button" class="sg-btn" @click="reset">恢复默认</button>
      <button type="button" class="sg-btn primary" @click="save">保存配置</button>
    </div>

    <!-- 新增/编辑豁免规则：右侧抽屉表单（标签居上 + 红星必填 + 全宽下拉 + 行式条件组） -->
    <template v-if="showModal">
      <div class="drawer-mask" @click="closeModal" />
      <div class="drawer qc-au-dr">
        <div class="drawer-head">
          <div class="d-title">{{ editing ? '编辑豁免规则' : '新增豁免规则' }}</div>
          <span class="x" @click="closeModal">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        </div>
        <div class="drawer-body">
          <div class="sg-field">
            <label>豁免类型<span class="qc-au-req">*</span></label>
            <BubbleSelect class-name="sg-select" :options="typeOpts" :value="form.type" @change="(v: string) => pickType(v as ExemptType)" />
          </div>
          <div class="sg-field">
            <label>豁免条件<span class="qc-au-req">*</span></label>
            <div class="qc-au-rows">
              <div v-for="(c, i) in form.conds" :key="c.metric" class="qc-au-row">
                <span class="qc-au-when">{{ i ? '或' : '当' }}</span>
                <BubbleSelect class="qc-au-metric" class-name="sg-select" :options="metricOpts" :value="c.metric" @change="(v: string) => setCondMetric(c, v)" />
                <BubbleSelect class="qc-au-op" class-name="sg-select" :options="opOpts" :value="c.op" @change="(v: string) => (c.op = v as ExemptOp)" />
                <div class="qc-au-val">
                  <input :value="String(c.value)" inputmode="numeric" placeholder="阈值" @input="setNum(($event.target as HTMLInputElement).value, 1, 9999, (n) => (c.value = n))" />
                  <span class="qc-au-vunit">{{ metricDef(c).unit }}</span>
                </div>
                <button v-if="form.conds.length > 1" type="button" class="qc-au-del" title="删除条件" @click="removeCond(i)">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6" /></svg>
                </button>
              </div>
              <div v-if="unusedMetrics.length">
                <button type="button" class="qc-au-addcond" @click="addCond">添加条件</button>
              </div>
            </div>
          </div>
          <div class="sg-field">
            <label>规则名称</label>
            <input class="sg-input qc-au-readonly" :value="genName" readonly />
          </div>
          <div class="sg-field">
            <label>豁免方式<span class="qc-au-req">*</span></label>
            <BubbleSelect class-name="sg-select" :options="modeOpts" :value="form.mode" @change="(v: string) => pickMode(v as ExemptMode)" />
          </div>
          <div v-if="form.mode !== '免考核'" class="sg-field">
            <label>{{ form.mode === '减权系数' ? '减权系数' : '延迟考核' }}<span class="qc-au-req">*</span></label>
            <div class="qc-au-val qc-au-val-short">
              <input
                v-if="form.mode === '减权系数'"
                :value="String(pct)"
                inputmode="numeric"
                @input="setNum(($event.target as HTMLInputElement).value, 10, 90, setPct)"
              />
              <input v-else :value="String(form.value)" inputmode="numeric" @input="setNum(($event.target as HTMLInputElement).value, 1, 365, (n) => (form.value = n))" />
              <span class="qc-au-vunit">{{ form.mode === '减权系数' ? '%' : '天' }}</span>
            </div>
          </div>
          <div class="sg-field">
            <label>立即生效</label>
            <div class="qc-au-swrow">
              <button type="button" class="qc-au-switch" :class="form.enabled ? 'on' : ''" @click="form.enabled = !form.enabled"><i /></button>
              <span class="qc-au-swtext">{{ form.enabled ? '保存后即刻参与豁免判定' : '暂不生效' }}</span>
            </div>
          </div>
        </div>
        <div class="drawer-foot">
          <button type="button" class="btn" @click="closeModal">取消</button>
          <button type="button" class="btn primary" @click="submit">保存</button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 稽查周期行尾说明：次级色小字，跟随当前周期值 */
.qc-au-cycle-tip { font-size: var(--fs-aux); color: var(--color-text-3); }
</style>
