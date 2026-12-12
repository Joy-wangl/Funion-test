<script setup lang="ts">
/* ---------- 配置中心 · 指标配置：页内序＝配置维度切换（商品分/系列编码分）→（系列：平台权重层，高于维度权重一级）→ 平台 tab → 权重配置（总分维度权重）→ 维度分指标配置（统一表）。
   两维度结构同构、存档独立（series 前缀键）；计算说明 / 稽查规则（稽查周期＋豁免规则）＝平台级入口，与平台 tab 同排（右端），均为页内二级态（返回钮回主态），随当前平台×维度计算，不做独立路由。 ---------- */
import { ref } from 'vue';
import QcAuditWeight from './QcAuditWeight.vue';
import QcAuditExempt from './QcAuditExempt.vue';
import QcCfgMetricTable from './QcCfgMetricTable.vue';
import QcMetricCalc from './QcMetricCalc.vue';
import QcSeriesPlatWeight from './QcSeriesPlatWeight.vue';
import { AUDIT_PLATS, SCOPE_LABEL, type AuditPlat, type AuditScope } from './qcAuditData';
import { SHOP_LOGO } from './qcOnlineData';

/* 配置维度：商品分／系列编码分；切换即整页换存档（各段 :key 重挂载），编辑中先确认 */
const scope = ref<AuditScope>('product');
/* 页首平台切换：下划线 tab＋官方图标；权重/指标/豁免/计算说明共用当前平台，各平台配置独立 */
const plat = ref<AuditPlat>('淘宝');
/* 页内二级态：稽查规则 / 计算说明（互斥），点页头入口进入，返回钮回指标配置主态 */
const exemptOpen = ref(false);
const calcOpen = ref(false);
const weightRef = ref<InstanceType<typeof QcAuditWeight> | null>(null);
const tableRef = ref<InstanceType<typeof QcCfgMetricTable> | null>(null);
const exemptRef = ref<InstanceType<typeof QcAuditExempt> | null>(null);
const platWRef = ref<InstanceType<typeof QcSeriesPlatWeight> | null>(null);
const setPlat = (p: AuditPlat) => {
  if (p === plat.value) return;
  if (platWRef.value?.blockPlatChange()) return;
  if (weightRef.value?.blockPlatChange()) return;
  if (tableRef.value?.blockPlatChange()) return;
  plat.value = p;
};
const setScope = (s: AuditScope) => {
  if (s === scope.value) return;
  if (platWRef.value?.blockPlatChange()) return;
  if (weightRef.value?.blockPlatChange()) return;
  if (tableRef.value?.blockPlatChange()) return;
  if (exemptRef.value?.blockPlatChange()) return;
  scope.value = s;
};
const openExempt = () => { calcOpen.value = false; exemptOpen.value = true; };
const openCalc = () => { exemptOpen.value = false; calcOpen.value = true; };
const backMain = () => { exemptOpen.value = false; calcOpen.value = false; };
</script>

<template>
  <div class="qc-mc-wrap">
    <div class="qc-head qc-au-head">
      <div class="qc-mc-headl">
        <button v-if="exemptOpen || calcOpen" type="button" class="qc-detail-back" title="返回指标配置" @click="backMain">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div class="qc-title">{{ exemptOpen ? '稽查规则' : calcOpen ? '计算说明' : '指标配置' }}</div>
      </div>
    </div>
    <!-- 配置维度切换：一体化分段胶囊，置于平台行上方；两维度同构独立存档 -->
    <div class="qc-mc-scopebar">
      <div class="qc-mc-scope-seg">
        <button
          v-for="s in (['product', 'series'] as AuditScope[])"
          :key="s"
          type="button"
          :class="scope === s ? 'on' : ''"
          @click="setScope(s)"
        >{{ SCOPE_LABEL[s] }}</button>
      </div>
    </div>
    <!-- 页首平台切换：先区分平台，页内再配该平台权重与指标。
         计算说明/稽查规则＝平台级入口，与平台 tab 同排（右端），二者随当前平台计算 -->
    <div class="qc-au-platbar qc-mc-platbar">
      <div class="tc-typerow">
        <button
          v-for="p in AUDIT_PLATS"
          :key="p"
          type="button"
          class="tc-typeitem"
          :class="plat === p ? 'active' : ''"
          @click="setPlat(p)"
        >
          <img class="plat-logo" :src="SHOP_LOGO[p]" :alt="p">{{ p }}
        </button>
      </div>
      <div v-if="!exemptOpen && !calcOpen" class="qc-mc-headops">
        <button type="button" class="sg-btn sm" @click="openCalc">计算说明</button>
        <button type="button" class="sg-btn sm" @click="openExempt">稽查规则</button>
      </div>
    </div>

    <!-- 稽查规则 / 计算说明 页内二级态 -->
    <QcAuditExempt v-if="exemptOpen" ref="exemptRef" :key="`ex-${scope}`" :plat="plat" :scope="scope" />
    <QcMetricCalc v-else-if="calcOpen" :key="`calc-${scope}`" :plat="plat" :scope="scope" />
    <!-- 主态：系列先平台权重层（高于维度权重一级）→各维度总分权重→各维度指标与分值配置（统一表，可编辑） -->
    <template v-else>
      <QcSeriesPlatWeight v-if="scope === 'series'" ref="platWRef" key="pw-series" />
      <QcAuditWeight ref="weightRef" :key="`w-${scope}`" :plat="plat" :scope="scope" />
      <QcCfgMetricTable ref="tableRef" :key="`t-${scope}`" :plat="plat" :scope="scope" />
    </template>
  </div>
</template>

<style scoped>
/* 页头标题左组：返回钮（二级态）与标题内联 */
.qc-mc-headl { display: flex; align-items: center; gap: 8px; }
/* 配置维度切换：一体化分段胶囊（容器描边、选中段浅蓝底主色字，对标 .smg-bl-seg 语言） */
.qc-mc-scopebar { margin-bottom: 12px; }
.qc-mc-scope-seg { display: inline-flex; align-items: center; padding: 3px; border: 1px solid var(--color-border); border-radius: 10px; background: #fff; }
.qc-mc-scope-seg button { height: 30px; padding: 0 16px; border: 0; border-radius: 8px; background: none; font-size: var(--fs-base); color: var(--color-text-2); cursor: pointer; white-space: nowrap; }
.qc-mc-scope-seg button.on { background: var(--color-primary-light); color: var(--color-primary); font-weight: var(--fw-medium); }
/* 平台行：平台 tab 左、计算说明/稽查规则 平台级入口右，同排绑定当前平台 */
.qc-mc-platbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.qc-mc-headops { display: flex; align-items: center; gap: 8px; }
</style>
