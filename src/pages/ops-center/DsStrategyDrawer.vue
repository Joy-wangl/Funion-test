<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { pushToast } from '../../components/toast';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { DS_COND_METRICS, DS_CUT_METRICS, DS_COND_OPS, DS_PERIODS, type DsCond, type DsStrategy } from './strategyData';

/** 动销策略（控价玩法）新建/详情抽屉：
 * 利润率设置 → 初始涨价（出单即涨） → 再涨价判断（观察后是否继续涨） → 降价判断（观察期内何时回退）
 * 业务闭环：发布商品 → 观察出单 → 小幅涨价 → 继续观察销量/动销天数 → 满足条件再涨，否则触发降价 → 循环直至退出。
 */
const props = defineProps<{ model: DsStrategy | null }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'save', d: Omit<DsStrategy, 'id' | 'creator' | 'createdAt' | 'status' | 'platforms'>): void }>();

const readonly = computed(() => !!props.model);

interface DsForm {
  name: string;
  floorRate: string;
  targetRate: string;
  stepRate: string;
  risePeriod: string;
  riseConds: DsCond[];
  cutPeriod: string;
  cutConds: DsCond[];
}
/* 再涨价判断默认：首行固定观察周期 + 销量涨幅(%) / 动销天数 */
const defaultConds = (): DsCond[] => [
  { conj: '且', metric: '销量涨幅', op: '≥', val: '10', unit: '%' },
  { conj: '且', metric: '动销天数', op: '≥', val: '2', unit: '天' },
];
/* 降价判断默认：销量降幅(%) / 无动销天数，任一触发即回退 */
const defaultCutConds = (): DsCond[] => [
  { conj: '且', metric: '销量降幅', op: '≥', val: '30', unit: '%' },
  { conj: '或', metric: '无动销天数', op: '≥', val: '2', unit: '天' },
];
const DEFAULTS: DsForm = {
  name: '',
  floorRate: '0',
  targetRate: '20',
  stepRate: '2',
  risePeriod: DS_PERIODS[0],
  riseConds: defaultConds(),
  cutPeriod: DS_PERIODS[0],
  cutConds: defaultCutConds(),
};
const form = ref<DsForm>({ ...DEFAULTS, riseConds: defaultConds(), cutConds: defaultCutConds() });
const errs = ref<Record<string, string | undefined>>({});
const pick = (m: DsStrategy): DsForm => ({
  name: m.name, floorRate: m.floorRate, targetRate: m.targetRate, stepRate: m.stepRate,
  risePeriod: m.risePeriod, riseConds: m.riseConds.map((c) => ({ ...c })),
  cutPeriod: m.cutPeriod, cutConds: m.cutConds.map((c) => ({ ...c })),
});
watch(() => props.model, (m) => {
  form.value = m ? pick(m) : { ...DEFAULTS, riseConds: defaultConds(), cutConds: defaultCutConds() };
  errs.value = {};
}, { immediate: true });
const REQ_NUM = ['floorRate', 'targetRate', 'stepRate'] as const;
const save = () => {
  const e: Record<string, string | undefined> = {};
  if (!form.value.name.trim()) e.name = '请输入策略名称';
  for (const k of REQ_NUM) {
    if (form.value[k].trim() === '' || Number.isNaN(Number(form.value[k]))) e[k] = '请输入数值';
  }
  errs.value = e;
  if (Object.keys(e).some((k) => e[k])) return;
  for (const [list, label] of [[form.value.riseConds, '再涨价判断'], [form.value.cutConds, '降价判断']] as [DsCond[], string][]) {
    if (list.length === 0) { pushToast(`${label}至少保留一条条件`, 'error'); return; }
    const seen = new Set<string>();
    for (const c of list) {
      if (c.metric.trim() === '' || c.val.trim() === '') { pushToast(`请完整填写${label}阈值`, 'error'); return; }
      const n = Number(c.val);
      if (Number.isNaN(n)) { pushToast(`${label}阈值必须为数字`, 'error'); return; }
      if (c.unit === '天' && n <= 0) { pushToast(`${label}中「${c.metric}」阈值不可为 0 或负数`, 'error'); return; }
      if (c.unit !== '天' && n < 0) { pushToast(`${label}中「${c.metric}」阈值不可为负数`, 'error'); return; }
      if (!Number.isInteger(n) && (c.unit === '天' || c.unit === '件')) { pushToast(`${label}中「${c.metric}」必须是整数`, 'error'); return; }
      if (seen.has(c.metric)) { pushToast(`${label}中「${c.metric}」只能配置一次`, 'error'); return; }
      seen.add(c.metric);
    }
  }
  pushToast('策略已保存');
  emit('save', { ...form.value, riseConds: form.value.riseConds.map((c) => ({ ...c })), cutConds: form.value.cutConds.map((c) => ({ ...c })) });
};

/* 条件行：换指标时单位重置为默认；销量涨幅/降幅支持 %/件 切换；同组指标去重 */
const condList = (which: 'rise' | 'cut') => (which === 'rise' ? form.value.riseConds : form.value.cutConds);
/* 首行固定周期：rise/cut 各自独立选择 */
const periodOf = (which: 'rise' | 'cut') => (which === 'rise' ? form.value.risePeriod : form.value.cutPeriod);
const setPeriod = (which: 'rise' | 'cut', v: string) => { if (which === 'rise') form.value.risePeriod = v; else form.value.cutPeriod = v; };
/* 输入即校验：天数不可为 0/负，涨幅降幅不可为负 */
const condErr = (c: DsCond): string | undefined => {
  const v = c.val.trim();
  if (v === '') return undefined;
  const n = Number(v);
  if (Number.isNaN(n)) return '阈值必须为数字';
  if (c.unit === '天' && n <= 0) return '天数不可为 0 或负数';
  if (c.unit !== '天' && n < 0) return '数值不可为负数';
  return undefined;
};
const metricWord = (which: 'rise' | 'cut') => (which === 'rise' ? DS_COND_METRICS : DS_CUT_METRICS);
const metricUnits = (c: DsCond, which: 'rise' | 'cut') =>
  metricWord(which).find((m) => m.name === c.metric)?.units ?? [c.unit];
const usedMetrics = (which: 'rise' | 'cut', exceptIndex?: number) =>
  new Set(condList(which).filter((_, i) => i !== exceptIndex).map((c) => c.metric));
const metricOptions = (c: DsCond, which: 'rise' | 'cut', idx: number) => {
  const used = usedMetrics(which, idx);
  return metricWord(which).filter((m) => m.name === c.metric || !used.has(m.name));
};
const canAddCond = (which: 'rise' | 'cut') => {
  const used = usedMetrics(which);
  return metricWord(which).some((m) => !used.has(m.name));
};
const setCondMetric = (c: DsCond, name: string, which: 'rise' | 'cut') => {
  c.metric = name;
  c.unit = metricWord(which).find((m) => m.name === name)?.units[0] ?? '天';
  if (!condOps(c).includes(c.op)) c.op = '≥';
};
/* 天数类指标非负：禁选 = / <，避免阈值落 0 无业务意义 */
const condOps = (c: DsCond) => (c.unit === '天' ? DS_COND_OPS.filter((o) => o !== '=' && o !== '<') : DS_COND_OPS);
const addCond = (which: 'rise' | 'cut') => {
  const ws = metricWord(which);
  const used = usedMetrics(which);
  const m = ws.find((x) => !used.has(x.name)) ?? ws[0];
  condList(which).push({ conj: '且', metric: m.name, op: '≥', val: '', unit: m.units[0] });
};
const removeCond = (which: 'rise' | 'cut', i: number) => condList(which).splice(i, 1);

/* 详情态与列表同口径：数值去尾零（5.00 → 5） */
const trimNum = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? v : String(parseFloat(v)));

/* 数值行定义：label / 单位 / 必填（顺序与参考稿一致）；涨价条件走条件行不走此表 */
type NumKey = 'floorRate' | 'targetRate' | 'stepRate';
interface NumRow { key: NumKey; label: string; unit: string; req?: boolean }
const LADDER: NumRow[] = [
  { key: 'floorRate', label: '最低利润', unit: '%', req: true },
  { key: 'targetRate', label: '最高利润率', unit: '%', req: true },
  { key: 'stepRate', label: '每档涨幅', unit: '%', req: true },
];
/* 四段分区：利润率 / 初始涨价说明 / 再涨价判断 / 降价判断；回退规则区块已移除 */
interface Sec { t: string; rows?: NumRow[]; conds?: 'rise' | 'cut'; desc?: string }
const SECS: Sec[] = [
  { t: '利润率设置', rows: LADDER },
  { t: '初始涨价', desc: '商品发布后，一旦产生订单即按「每档涨幅」提升一档售价。' },
  { t: '再涨价判断', conds: 'rise', desc: '每次调价后观察指定天数：销量继续上升且达到设定的动销天数，则再涨一档。' },
  { t: '降价判断', conds: 'cut', desc: '观察期内，若销量下滑或无动销天数达到阈值，则降价一档。' },
];
</script>

<template>
  <div class="ds-mask" @click.self="emit('close')">
    <div class="ds-drawer">
      <div class="ds-head">
        <span class="ds-head-t">{{ readonly ? '动销策略详情' : '新建动销策略' }}</span>
        <button type="button" class="ds-x" title="关闭" @click="emit('close')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
        </button>
      </div>

      <div class="ds-body">
        <div class="ds-sec">
          <div class="ds-sec-t">基本信息</div>
          <div class="ds-row">
            <label class="ds-lb"><span class="ds-req">*</span>策略名称</label>
            <div class="ds-ctl grow">
              <template v-if="readonly">{{ form.name }}</template>
              <div v-else class="ds-namewrap">
                <input v-model="form.name" class="ds-in name" maxlength="100" placeholder="如：新品低价起量" @input="errs.name = undefined" />
                <span class="ds-count">{{ form.name.length }} / 100</span>
              </div>
            </div>
          </div>
          <div v-if="errs.name" class="ds-err">{{ errs.name }}</div>
        </div>

        <div v-for="(sec, si) in SECS" :key="sec.t" class="ds-sec">
          <div class="ds-sec-t"><span v-if="sec.conds" class="ds-req">*</span>{{ sec.t }}</div>
          <!-- 再涨价/降价判断：首行固定「固定周期」，其后条件行（且/或 + 指标 + 运算符 + 阈值单位 + 删除）；详情态纯文本行 -->
          <template v-if="sec.conds">
            <template v-if="readonly">
              <div class="ds-cond-text">
                <span class="ds-cond-conj">当</span>
                <span>固定周期</span>
                <span class="ds-cond-op">{{ periodOf(sec.conds) }}</span>
              </div>
              <div v-for="(c, ci) in condList(sec.conds)" :key="ci" class="ds-cond-text">
                <span class="ds-cond-conj">{{ c.conj }}</span>
                <span>{{ c.metric }}</span>
                <span class="ds-cond-op">{{ c.op }}</span>
                <span>{{ trimNum(c.val) }}{{ c.unit }}</span>
              </div>
            </template>
            <div v-else class="mv-cond-rows">
              <div class="mv-cond-row">
                <span class="mv-cond-when">当</span>
                <span class="mv-period-label">固定周期</span>
                <BubbleSelect class-name="sg-select" :options="[...DS_PERIODS]" :value="periodOf(sec.conds)" class="mv-cond-period" @change="(v: string) => setPeriod(sec.conds, v)" />
              </div>
              <div v-for="(c, ci) in condList(sec.conds)" :key="ci" class="mv-cond-item">
                <div class="mv-cond-row">
                  <BubbleSelect class-name="sg-select" :options="['且', '或']" :value="c.conj" class="mv-cond-conj" @change="(v: string) => (c.conj = v as '且' | '或')" />
                  <BubbleSelect class-name="sg-select" :options="metricOptions(c, sec.conds!, ci).map((m) => m.name)" :value="c.metric" class="mv-cond-metric" @change="(v: string) => setCondMetric(c, v, sec.conds!)" />
                  <BubbleSelect class-name="sg-select" :options="condOps(c)" :value="c.op" class="mv-cond-op" @change="(v: string) => (c.op = v)" />
                  <div class="mv-cond-val" :class="{ err: !!condErr(c) }">
                    <input v-model="c.val" inputmode="decimal" placeholder="阈值" />
                    <!-- 双单位指标：无边框轻量切换，仅展示当前单位字符 -->
                    <button
                      v-if="metricUnits(c, sec.conds!).length > 1"
                      type="button"
                      class="mv-unit-toggle"
                      :title="`切换为${metricUnits(c, sec.conds!).find((u) => u !== c.unit) ?? c.unit}`"
                      @click="c.unit = metricUnits(c, sec.conds!).find((u) => u !== c.unit) ?? c.unit"
                    >{{ c.unit }}</button>
                    <span v-else class="mv-cond-unit">{{ c.unit }}</span>
                  </div>
                  <button type="button" class="mv-cond-del" aria-label="删除条件" @click="removeCond(sec.conds!, ci)">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6" /></svg>
                  </button>
                </div>
                <!-- 输入即校验：错误直接标在值框上，不等保存 -->
                <div v-if="condErr(c)" class="mv-cond-err">{{ condErr(c) }}</div>
              </div>
              <div v-if="canAddCond(sec.conds!)">
                <button type="button" class="mv-cond-add" @click="addCond(sec.conds!)">添加条件</button>
              </div>
            </div>
          </template>
          <template v-else-if="sec.rows">
            <div v-for="r in sec.rows" :key="r.key" class="ds-row">
              <label class="ds-lb"><span v-if="r.req" class="ds-req">*</span>{{ r.label }}</label>
              <div class="ds-ctl">
                <template v-if="readonly">{{ trimNum(form[r.key]) }} {{ r.unit }}</template>
                <template v-else>
                  <input v-model="form[r.key]" type="number" class="ds-in num" @input="errs[r.key] = undefined" />
                  <span class="ds-unit">{{ r.unit }}</span>
                </template>
              </div>
              <div v-if="errs[r.key]" class="ds-err">{{ errs[r.key] }}</div>
            </div>
            <div v-if="sec.desc" class="ds-desc">{{ sec.desc }}</div>
          </template>
          <template v-else-if="sec.desc">
            <div class="ds-desc">{{ sec.desc }}</div>
          </template>
          <span v-if="si === SECS.length - 1" class="ds-spacer"></span>
        </div>

      </div>

      <div class="ds-foot">
        <button type="button" class="ds-btn ghost" @click="emit('close')">{{ readonly ? '关闭' : '取消' }}</button>
        <button v-if="!readonly" type="button" class="ds-btn primary" @click="save">保存</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ds-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(15, 23, 42, 0.42);
}

.ds-drawer {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  width: 640px;
  max-width: 94vw;
  background: #fff;
  box-shadow: -8px 0 24px rgba(15, 23, 42, 0.08);
}

.ds-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  padding: 18px 24px;
}

.ds-head-t {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text, #202532);
}

.ds-x {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  border-radius: 6px;
  color: var(--color-text-2, #445066);
  cursor: pointer;
}

.ds-x:hover {
  background: var(--color-fill-1, #f7f8fa);
}

.ds-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
  padding: 8px 24px 24px;
}

.ds-body::-webkit-scrollbar {
  display: none;
}

.ds-sec {
  margin-bottom: 28px;
}

.ds-sec-t {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text, #202532);
  margin-bottom: 18px;
}

.ds-sec-t::before {
  content: '';
  width: 3px;
  height: 14px;
  background: var(--color-primary, #4f7cff);
  border-radius: 2px;
}

/* 行：标签定宽 140px 贴最长标签「两次调价最少间隔」(10字) + 左侧对齐（标题长度一致左对齐），禁溢出内容边距 + 控件列 */
.ds-row {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  grid-template-areas:
    'lb ctl'
    '. err';
  column-gap: 14px;
  align-items: center;
  margin-bottom: 16px;
}

.ds-row-top {
  align-items: start;
}

.ds-lb {
  grid-area: lb;
  font-size: 14px;
  color: var(--color-text, #202532);
  text-align: left;
}

.ds-req {
  color: #ef4444;
  margin-right: 2px;
}

.ds-ctl {
  grid-area: ctl;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  color: var(--color-text, #202532);
}

.ds-unit {
  flex: none;
  font-size: 14px;
  color: var(--color-text-2, #445066);
}

.ds-in {
  height: 36px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: var(--color-fill-1, #f7f8fa);
  font-size: 14px;
  color: var(--color-text, #202532);
  outline: none;
  transition: border-color 150ms, background 150ms;
}

.ds-in:focus {
  border-color: var(--color-primary, #4f7cff);
  background: #fff;
}

.ds-in.num {
  width: 150px;
}

.ds-in.name {
  width: 100%;
  padding-right: 74px;
}

.ds-namewrap {
  position: relative;
  flex: 1;
  min-width: 0;
}

.ds-count {
  position: absolute;
  top: 50%;
  right: 12px;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--color-text-3, #8b92a1);
  pointer-events: none;
}

.ds-err {
  grid-area: err;
  margin-top: 4px;
  font-size: 12px;
  color: #ef4444;
}

.ds-spacer {
  display: block;
  height: 4px;
}

/* 分区说明：灰字小号，解释当前阶段的业务含义 */
.ds-desc {
  margin-top: 2px;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--color-fill-1, #f7f8fa);
  font-size: 12px;
  line-height: 1.8;
  color: var(--color-text-2, #445066);
}

.ds-foot {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  flex: none;
  padding: 14px 24px;
  border-top: 1px solid transparent;
}

.ds-btn {
  min-width: 76px;
  height: 36px;
  padding: 0 20px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
  transition: background 150ms;
}

.ds-btn.ghost {
  background: var(--color-fill-1, #f7f8fa);
  color: var(--color-text-2, #445066);
}

.ds-btn.ghost:hover {
  background: #e9ecf1;
}

.ds-btn.primary {
  background: var(--color-primary, #4f7cff);
  color: #fff;
}

.ds-btn.primary:hover {
  background: #3a6be6;
}

/* 条件行：规格同 Move.css 条件组（此处自带副本，避免依赖搬家抽屉的 CSS 加载） */
.mv-cond-rows { display: flex; flex-direction: column; gap: 8px; }
.mv-cond-item { display: flex; flex-direction: column; }
.mv-cond-row { display: flex; align-items: center; gap: 8px; }
.mv-cond-err { margin-top: 4px; font-size: 12px; color: #ef4444; }
.mv-cond-val.err { border-color: #ef4444; }
.mv-cond-when { width: 56px; flex: none; text-align: center; font-size: 14px; color: #4a5468; }
.mv-period-label { flex: none; width: 132px; font-size: 14px; color: #1f2733; }
.mv-cond-row .mv-cond-period { width: 132px; flex: none; }
.mv-cond-row .mv-cond-conj { width: 56px; flex: none; }
.mv-cond-row .mv-cond-metric { width: 132px; flex: none; }
.mv-cond-row .mv-cond-op { width: 84px; flex: none; }
.mv-cond-row .sg-select {
  height: 40px;
  padding: 0 12px;
  border: 1px solid #e4e8ef;
  border-radius: 10px;
  font-size: 14px;
  color: #1f2733;
}
.mv-cond-val {
  flex: 1 1 0%;
  min-width: 0;
  display: flex;
  align-items: center;
  height: 40px;
  padding-left: 12px;
  border: 1px solid #e4e8ef;
  border-radius: 10px;
  background: #fbfcfe;
  transition: border-color 0.15s;
}
.mv-cond-val:focus-within { border-color: #a9bcff; }
.mv-cond-val input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  background: none;
  outline: none;
  font-size: 14px;
  color: #1f2733;
}
.mv-cond-unit {
  flex: none;
  margin-left: 6px;
  padding: 0 12px;
  align-self: center;
  height: 16px;
  line-height: 16px;
  border-left: 1px solid #e4e8ef;
  font-size: 14px;
  color: #8a94a4;
}
.mv-unit-toggle {
  flex: none;
  margin-left: 6px;
  padding: 0 12px;
  align-self: center;
  height: 16px;
  line-height: 16px;
  border: none;
  border-left: 1px solid #e4e8ef;
  background: none;
  font-size: 14px;
  color: #8a94a4;
  cursor: pointer;
  transition: color 0.15s;
}
.mv-unit-toggle:hover { color: var(--color-primary, #3d6df2); }
.mv-cond-del {
  width: 40px;
  height: 40px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 10px;
  background: none;
  color: #e6455c;
  cursor: pointer;
  opacity: 0.75;
}
.mv-cond-del:hover { opacity: 1; background: rgb(230 69 92 / 8%); }
.mv-cond-add {
  height: 40px;
  padding: 0 16px;
  border: 1px solid #e4e8ef;
  border-radius: 10px;
  background: #fff;
  color: #4a5468;
  font-size: 14px;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.mv-cond-add:hover { color: var(--color-primary, #3d6df2); border-color: var(--color-primary, #3d6df2); }

/* 详情态条件行：连接词定宽与编辑态「当/且或」列对齐 */
.ds-cond-text {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 14px;
  color: var(--color-text, #202532);
}

.ds-cond-conj {
  width: 56px;
  flex: none;
  text-align: center;
  color: #4a5468;
}

.ds-cond-op {
  color: #4a5468;
}
</style>
