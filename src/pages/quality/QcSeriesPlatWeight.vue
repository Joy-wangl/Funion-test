<script setup lang="ts">
/* ---------- 系列编码分·平台权重层：高于维度权重一级，全局单份存档（不随平台 tab 切换）。
   不出分平台权重平均分配给其他出分平台，汇总口径见 aggregateSeriesScore 与计算说明。 ---------- */
import { computed, ref, watch } from 'vue';
import { AUDIT_PLATS, loadSeriesPlatWeights, saveSeriesPlatWeights, type AuditPlat } from './qcAuditData';
import { SHOP_LOGO } from './qcOnlineData';
import { pushToast } from '../../components/toast';

const weights = ref<Record<AuditPlat, number>>(loadSeriesPlatWeights());
const platSum = computed(() => AUDIT_PLATS.reduce((a, p) => a + (weights.value[p] ?? 0), 0));
const setW = (p: AuditPlat, v: number) => { weights.value[p] = Math.max(0, Math.min(100, Math.round(v) || 0)); };

const sumErr = ref(false);
watch(platSum, (s) => { if (s === 100) sumErr.value = false; });
const editing = ref(false);
let snapshot: Record<AuditPlat, number> | null = null;
const startEdit = () => { snapshot = { ...weights.value }; editing.value = true; };
const cancelEdit = () => {
  if (snapshot) weights.value = snapshot;
  snapshot = null;
  editing.value = false;
  sumErr.value = false;
};
const save = () => {
  if (platSum.value !== 100) { sumErr.value = true; return; }
  sumErr.value = false;
  saveSeriesPlatWeights(weights.value);
  editing.value = false;
  snapshot = null;
  pushToast('系列编码分平台权重已保存');
};
const blockPlatChange = () => editing.value && !window.confirm('正在编辑系列编码分「平台权重」，切换平台/配置维度将放弃未保存的修改，是否继续？');
defineExpose({ blockPlatChange });
</script>

<template>
  <div class="qc-au-sec">
    <div class="qc-au-sec-hd">
      <span class="qc-au-sec-t">平台权重配置</span>
      <div class="qc-au-headops">
        <template v-if="editing">
          <button type="button" class="sg-btn sm" @click="cancelEdit">取消</button>
          <button type="button" class="sg-btn primary sm" @click="save">保存配置</button>
        </template>
        <button v-else type="button" class="sg-btn primary sm" @click="startEdit">编辑</button>
      </div>
    </div>
    <div v-if="editing" class="qc-au-banner qc-au-editbar">
      <span class="qc-au-banner-ico">!</span>
      <span>正在编辑系列编码分「平台权重」：平台层高于维度权重一级，保存后对全部平台生效；不出分平台的权重平均分配给其他出分平台。</span>
    </div>
    <div class="qc-au-card">
      <div class="qc-au-card-hd">
        <span class="qc-au-card-t" title="系列总分 = Σ 平台权重 × 平台分；不出分平台权重平均分配给其他出分平台">平台权重分配</span>
        <span class="qc-au-sum" :class="platSum !== 100 ? 'bad' : ''">合计 {{ platSum }}%</span>
      </div>
      <div class="qc-au-dims cols5">
        <div v-for="p in AUDIT_PLATS" :key="p" class="qc-au-dim">
          <div class="qc-au-dim-name qc-spw-name"><img class="plat-logo" :src="SHOP_LOGO[p]" :alt="p">{{ p }}</div>
          <div v-if="editing" class="qc-au-valbox" :class="{ err: sumErr }">
            <input type="number" min="0" max="100" :value="weights[p]" @input="setW(p, Number(($event.target as HTMLInputElement).value))">
            <span class="qc-au-valbox-u">%</span>
          </div>
          <div v-else class="qc-au-dim-ctrl">
            <span class="qc-au-dimval">{{ weights[p] ?? 0 }}<i>%</i></span>
          </div>
          <div class="qc-au-dim-bar"><i :style="{ width: `${weights[p] ?? 0}%` }" /></div>
        </div>
      </div>
      <div v-if="sumErr" class="qc-au-sumerr">平台权重合计需为 100%（当前 {{ platSum }}%），请调整后再保存</div>
    </div>
  </div>
</template>

<style scoped>
.qc-au-dims.cols5 { grid-template-columns: repeat(5, 1fr); }
.qc-spw-name { display: flex; align-items: center; gap: 6px; }
.qc-spw-name .plat-logo { width: 16px; height: 16px; border-radius: 4px; object-fit: cover; flex: none; }
.qc-au-sumerr { margin-top: 12px; padding: 8px 12px; border: 1px solid var(--color-danger); border-radius: 8px; background: #fff5f5; color: var(--color-danger); font-size: var(--fs-aux); line-height: 20px; }
</style>