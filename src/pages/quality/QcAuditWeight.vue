<script setup lang="ts">
/* ---------- 稽查模型配置 · 权重配置段：总分三维（四维）权重 + 出分门槛。
   维度内指标的权重/满分线/零分线已移入「维度分指标配置」统一表（QcCfgMetricTable），本段不再编辑指标。
   indicators 仍随存档读写，供店铺/系列/评价评分页 lineOf 回退取数（评分链路迁移为后续轮次）。 ---------- */
import { computed, ref, watch } from 'vue';
import { AUDIT_PLATS, PLATFORM_PRESETS, DIM_COLOR, dimsOfPlat, hasRetiredInd, syncIndMeta, type AuditDim, type AuditGate, type AuditPlat, type AuditWeights } from './qcAuditData';
import { pushToast } from '../../components/toast';

/* 平台维度由合并页（权重与豁免）统一持有，本段只消费当前平台。
   showGates=false 时隐藏「出分门槛」卡（指标配置页不展示，仅权重与豁免原页保留）。 */
const props = withDefaults(defineProps<{ plat: AuditPlat; showGates?: boolean }>(), { showGates: true });

const KEY = 'funion:auditWeights';
/* 旧版门槛为全局字段：读取时回填为三维同值，保持已存配置不丢 */
type LegacyWeights = Pick<AuditWeights, 'dims' | 'indicators'> & Partial<Record<'cycleDays' | 'minOrders' | 'minReviews' | 'minChats', number>> & { gates?: Partial<Record<AuditDim, AuditGate>> };
/* 存储按平台分键：funion:auditWeights:<平台>；无后缀旧键视为淘宝 */
const keyOf = (p: AuditPlat) => (p === '淘宝' ? KEY : `${KEY}:${p}`);
const ALL_DIMS: AuditDim[] = ['商品', '物流', '发货', '服务'];
const load = (p: AuditPlat): AuditWeights => {
  const presetW = PLATFORM_PRESETS[p];
  let parsed: LegacyWeights | null = null;
  try {
    const raw = localStorage.getItem(keyOf(p));
    if (raw) parsed = JSON.parse(raw) as LegacyWeights;
  } catch { /* 损坏回退预设 */ }
  if (!parsed) return structuredClone(presetW);
  /* 存档含已摘除指标（如咨询订单售后转化·质量）＝口径过期：整份回退预设，避免维度内合计出现缺口 */
  if (hasRetiredInd(parsed)) return structuredClone(presetW);
  /* 旧存档缺维度（如发货服务分后加）：权重/门槛/指标按预设回填 */
  const dims = { ...presetW.dims, ...parsed.dims } as Record<AuditDim, number>;
  const gates = {} as Record<AuditDim, AuditGate>;
  if (parsed.gates) {
    const g: AuditGate = { cycleDays: parsed.cycleDays ?? 30, minOrders: parsed.minOrders ?? 30, minReviews: parsed.minReviews ?? 30, minChats: parsed.minChats ?? 100 };
    for (const d of ALL_DIMS) gates[d] = { ...(parsed.gates[d] ?? g) };
  } else {
    const g: AuditGate = { cycleDays: parsed.cycleDays ?? 30, minOrders: parsed.minOrders ?? 30, minReviews: parsed.minReviews ?? 30, minChats: parsed.minChats ?? 100 };
    for (const d of ALL_DIMS) gates[d] = { ...g };
  }
  /* 只保留本平台现行指标（他平台专属项如拼多多发货四项不落进本平台），再按预设回补缺失项 */
  const indicators = parsed.indicators.filter((x) => presetW.indicators.some((k) => k.key === x.key));
  for (const ind of presetW.indicators) {
    if (!indicators.some((x) => x.key === ind.key)) indicators.push(structuredClone(ind));
  }
  /* 名称/口径/对标文案以代码为准回盖，旧存档不会残留拆分前的售后单率口径 */
  syncIndMeta(indicators, presetW.indicators);
  return { dims, indicators, gates };
};

/* 各平台配置独立持有：合并页切换页签即整段换口径 */
const byPlat = ref<Record<AuditPlat, AuditWeights>>(
  AUDIT_PLATS.reduce((acc, p) => ({ ...acc, [p]: load(p) }), {} as Record<AuditPlat, AuditWeights>),
);
const w = computed(() => byPlat.value[props.plat]);
/* 维度集合随平台：拼多多含发货服务分四维，其余三维 */
const DIMS = computed(() => dimsOfPlat(props.plat));
const CYCLE_OPTS = [30, 60, 90];
/* 出分门槛按维度逐行列出：每行即该维度的门槛配置 */
const gateOf = (d: AuditDim) => w.value.gates[d];
const dimSum = computed(() => DIMS.value.reduce((a, d) => a + (w.value.dims[d] ?? 0), 0));

const setDim = (d: AuditDim, v: number) => { w.value.dims[d] = Math.max(0, Math.min(100, Math.round(v) || 0)); };
const setGate = (d: AuditDim, k: keyof AuditGate, v: number) => { w.value.gates[d][k] = Math.max(0, Math.round(v) || 0); };

/* 保存校验：总分维度权重满分（合计）须为 100%；不满足则红框报错、不落盘 */
const sumErr = ref(false);
watch(dimSum, (s) => { if (s === 100) sumErr.value = false; });

const save = () => {
  if (dimSum.value !== 100) { sumErr.value = true; return; }
  sumErr.value = false;
  localStorage.setItem(keyOf(props.plat), JSON.stringify(w.value));
  editing.value = false;
  snapshot = null;
  pushToast(`「${props.plat}」权重配置已保存`);
};
const reset = () => {
  byPlat.value[props.plat] = structuredClone(PLATFORM_PRESETS[props.plat]);
  sumErr.value = false;
  pushToast(`已恢复「${props.plat}」默认权重配置`);
};

/* 默认只读态：编辑入口进入编辑，取消回滚快照，保存成功后回到只读 */
const editing = ref(false);
let snapshot: AuditWeights | null = null;
const startEdit = () => { snapshot = JSON.parse(JSON.stringify(w.value)) as AuditWeights; editing.value = true; };
const cancelEdit = () => {
  if (snapshot) byPlat.value[props.plat] = snapshot;
  snapshot = null;
  editing.value = false;
  sumErr.value = false;
};
/* 平台切换守卫：合并页切换平台前先询问本段；编辑中且用户取消则阻断切换 */
const blockPlatChange = () => editing.value && !window.confirm(`正在编辑「${props.plat}」权重配置，切换平台将放弃未保存的修改，是否继续？`);
/* 平台切换后：回滚未保存快照 */
watch(() => props.plat, (_, old) => {
  if (editing.value) {
    if (snapshot) byPlat.value[old] = snapshot;
    snapshot = null;
    editing.value = false;
  }
  sumErr.value = false;
});
defineExpose({ blockPlatChange });

const dimCn: Record<AuditDim, string> = { 商品: '商品分', 物流: '物流分', 发货: '发货服务分', 服务: '服务分' };
</script>

<template>
  <div class="qc-au-sec">
    <div class="qc-au-sec-hd">
      <span class="qc-au-sec-t">权重配置</span>
      <div class="qc-au-headops">
        <template v-if="editing">
          <button type="button" class="sg-btn sm" @click="reset">恢复默认</button>
          <button type="button" class="sg-btn sm" @click="cancelEdit">取消</button>
          <button type="button" class="sg-btn primary sm" @click="save">保存配置</button>
        </template>
        <button v-else type="button" class="sg-btn primary sm" @click="startEdit">编辑</button>
      </div>
    </div>
    <!-- 编辑态横幅：明示当前处于编辑中，动作统一收在段头右侧 -->
    <div v-if="editing" class="qc-au-banner qc-au-editbar">
      <span class="qc-au-banner-ico">!</span>
      <span>正在编辑「{{ plat }}」总分权重与出分门槛：修改仅在当前平台生效，保存后生效；取消或切换平台将放弃未保存的修改。各维度内指标的权重与档位线在下方「维度分指标配置」中维护。</span>
    </div>
    <!-- 总分权重 -->
    <div class="qc-au-card">
      <div class="qc-au-card-hd">
        <span class="qc-au-card-t">总分权重分配</span>
        <span class="qc-au-sum" :class="dimSum !== 100 ? 'bad' : ''">合计 {{ dimSum }}%</span>
      </div>
      <div class="qc-au-dims" :class="{ cols4: DIMS.length === 4 }">
        <div v-for="d in DIMS" :key="d" class="qc-au-dim">
          <div class="qc-au-dim-name">{{ dimCn[d] }}</div>
          <div v-if="editing" class="qc-au-dim-ctrl">
            <input class="qc-au-num" :class="{ err: sumErr }" type="number" min="0" max="100" :value="w.dims[d]" @input="setDim(d, Number(($event.target as HTMLInputElement).value))">
            <span class="qc-au-unit">%</span>
          </div>
          <div v-else class="qc-au-dim-ctrl">
            <span class="qc-au-dimval">{{ w.dims[d] ?? 0 }}<i>%</i></span>
          </div>
          <div class="qc-au-dim-bar"><i :style="{ width: `${w.dims[d] ?? 0}%` }" /></div>
        </div>
      </div>
      <!-- 保存校验失败：红框报错（合计须为 100%） -->
      <div v-if="sumErr" class="qc-au-sumerr">总分维度权重合计需为 100%（当前 {{ dimSum }}%），请调整后再保存</div>
    </div>

    <!-- 出分门槛：按维度逐行列出（仅权重与豁免原页展示；指标配置页 showGates=false 隐藏） -->
    <div v-if="showGates" class="qc-au-card">
      <div class="qc-au-card-hd">
        <span class="qc-au-card-t">出分门槛</span>
      </div>
      <div v-for="d in DIMS" :key="d" class="qc-au-gate-in">
        <div class="qc-au-gate-row">
          <span class="qc-au-gate-t"><i :style="{ background: DIM_COLOR[d] }"></i>{{ dimCn[d] }}</span>
          <span class="qc-au-lab">考核周期</span>
          <span v-if="editing" class="qc-au-pills">
            <button v-for="c in CYCLE_OPTS" :key="c" type="button" class="qc-au-pill" :class="gateOf(d).cycleDays === c ? 'on' : ''" @click="setGate(d, 'cycleDays', c)">{{ c }}天</button>
          </span>
          <span v-else class="qc-au-gval">{{ gateOf(d).cycleDays }}天</span>
          <span class="qc-au-lab">最小订单数</span>
          <input v-if="editing" class="qc-au-num" type="number" min="0" :value="gateOf(d).minOrders" @input="setGate(d, 'minOrders', Number(($event.target as HTMLInputElement).value))">
          <span v-else class="qc-au-gval">{{ gateOf(d).minOrders }}</span>
          <span class="qc-au-lab">评价样本数</span>
          <input v-if="editing" class="qc-au-num" type="number" min="0" :value="gateOf(d).minReviews" @input="setGate(d, 'minReviews', Number(($event.target as HTMLInputElement).value))">
          <span v-else class="qc-au-gval">{{ gateOf(d).minReviews }}</span>
          <span class="qc-au-lab">会话样本数</span>
          <input v-if="editing" class="qc-au-num" type="number" min="0" :value="gateOf(d).minChats" @input="setGate(d, 'minChats', Number(($event.target as HTMLInputElement).value))">
          <span v-else class="qc-au-gval">{{ gateOf(d).minChats }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 保存校验失败：权重输入红框＋红底报错条（合计须为 100%） */
.qc-au-dim-ctrl .qc-au-num.err { border-color: var(--color-danger); background: #fff5f5; }
.qc-au-sumerr { margin-top: 12px; padding: 8px 12px; border: 1px solid var(--color-danger); border-radius: 8px; background: #fff5f5; color: var(--color-danger); font-size: var(--fs-aux); line-height: 20px; }
</style>
