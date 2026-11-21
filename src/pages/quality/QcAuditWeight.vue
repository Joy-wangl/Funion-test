<script setup lang="ts">
/* ---------- 稽查模型配置 · 权重配置段：总分三维（四维）权重。
   维度内指标的权重/满分线/零分线已移入「维度分指标配置」统一表（QcCfgMetricTable），本段不再编辑指标。
   indicators 仍随存档读写，供店铺/系列/评价评分页 lineOf 回退取数（评分链路迁移为后续轮次）。 ---------- */
import { computed, ref, watch } from 'vue';
import { AUDIT_PLATS, PLATFORM_PRESETS, auditWeightsKeyOf, dimsOfPlat, hasRetiredInd, loadAuditGate, syncIndMeta, type AuditDim, type AuditPlat, type AuditScope, type AuditWeights } from './qcAuditData';
import { pushToast } from '../../components/toast';

/* 平台/配置维度由指标配置页统一持有，本段只消费当前平台×维度；scope 变化经 :key 重挂载整段换存档 */
const props = withDefaults(defineProps<{ plat: AuditPlat; scope?: AuditScope }>(), { scope: 'product' });

/* 门槛旧档（按维 gates／全局字段）迁移归一统一走 loadAuditGate */
type LegacyWeights = Pick<AuditWeights, 'dims' | 'indicators'>;
const load = (p: AuditPlat): AuditWeights => {
  const presetW = PLATFORM_PRESETS[p];
  let parsed: LegacyWeights | null = null;
  try {
    const raw = localStorage.getItem(auditWeightsKeyOf(p, props.scope));
    if (raw) parsed = JSON.parse(raw) as LegacyWeights;
  } catch { /* 损坏回退预设 */ }
  if (!parsed) return structuredClone(presetW);
  /* 存档含已摘除指标（如咨询订单售后转化·质量）＝口径过期：整份回退预设，避免维度内合计出现缺口 */
  if (hasRetiredInd(parsed)) return structuredClone(presetW);
  /* 旧存档缺维度（如发货服务分后加）：权重/指标按预设回填 */
  const dims = { ...presetW.dims, ...parsed.dims } as Record<AuditDim, number>;
  /* 只保留本平台现行指标（他平台专属项如拼多多发货四项不落进本平台），再按预设回补缺失项 */
  const indicators = parsed.indicators.filter((x) => presetW.indicators.some((k) => k.key === x.key));
  for (const ind of presetW.indicators) {
    if (!indicators.some((x) => x.key === ind.key)) indicators.push(structuredClone(ind));
  }
  /* 名称/口径/对标文案以代码为准回盖，旧存档不会残留拆分前的售后单率口径 */
  syncIndMeta(indicators, presetW.indicators);
  return { dims, indicators, gate: loadAuditGate(p, props.scope) };
};

/* 各平台配置独立持有：合并页切换页签即整段换口径 */
const byPlat = ref<Record<AuditPlat, AuditWeights>>(
  AUDIT_PLATS.reduce((acc, p) => ({ ...acc, [p]: load(p) }), {} as Record<AuditPlat, AuditWeights>),
);
const w = computed(() => byPlat.value[props.plat]);
/* 维度集合随平台：拼多多含发货服务分四维，其余三维 */
const DIMS = computed(() => dimsOfPlat(props.plat));
const dimSum = computed(() => DIMS.value.reduce((a, d) => a + (w.value.dims[d] ?? 0), 0));

const setDim = (d: AuditDim, v: number) => { w.value.dims[d] = Math.max(0, Math.min(100, Math.round(v) || 0)); };

/* 保存校验：总分维度权重满分（合计）须为 100%；不满足则红框报错、不落盘 */
const sumErr = ref(false);
watch(dimSum, (s) => { if (s === 100) sumErr.value = false; });

const save = () => {
  if (dimSum.value !== 100) { sumErr.value = true; return; }
  sumErr.value = false;
  /* 门槛不在本段编辑：以存档最新值回盖，避免整份落盘覆盖门槛 */
  w.value.gate = loadAuditGate(props.plat, props.scope);
  localStorage.setItem(auditWeightsKeyOf(props.plat, props.scope), JSON.stringify(w.value));
  editing.value = false;
  snapshot = null;
  pushToast(`「${props.plat}」权重配置已保存`);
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
/* 平台/维度切换守卫：页头切换前先询问本段；编辑中且用户取消则阻断切换 */
const blockPlatChange = () => editing.value && !window.confirm(`正在编辑「${props.plat}」权重配置，切换平台/配置维度将放弃未保存的修改，是否继续？`);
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
          <button type="button" class="sg-btn sm" @click="cancelEdit">取消</button>
          <button type="button" class="sg-btn primary sm" @click="save">保存配置</button>
        </template>
        <button v-else type="button" class="sg-btn primary sm" @click="startEdit">编辑</button>
      </div>
    </div>
    <!-- 编辑态横幅：明示当前处于编辑中，动作统一收在段头右侧 -->
    <div v-if="editing" class="qc-au-banner qc-au-editbar">
      <span class="qc-au-banner-ico">!</span>
      <span>正在编辑「{{ plat }}」总分权重：修改仅在当前平台生效，保存后生效；取消或切换平台/配置维度将放弃未保存的修改。各维度内指标的权重与档位线在下方「维度分指标配置」中维护。</span>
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
  </div>
</template>

<style scoped>
/* 保存校验失败：权重输入红框＋红底报错条（合计须为 100%） */
.qc-au-dim-ctrl .qc-au-num.err { border-color: var(--color-danger); background: #fff5f5; }
.qc-au-sumerr { margin-top: 12px; padding: 8px 12px; border: 1px solid var(--color-danger); border-radius: 8px; background: #fff5f5; color: var(--color-danger); font-size: var(--fs-aux); line-height: 20px; }
</style>
