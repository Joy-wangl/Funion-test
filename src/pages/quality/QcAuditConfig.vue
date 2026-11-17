<script setup lang="ts">
/* ---------- 配置中心 · 权重与豁免：平台维度统一持有于页头，切换即整页换口径；权重段编辑中切平台先确认 ---------- */
import { ref } from 'vue';
import QcAuditWeight from './QcAuditWeight.vue';
import QcAuditExempt from './QcAuditExempt.vue';
import QcCfgMetricTable from './QcCfgMetricTable.vue';
import { AUDIT_PLATS, type AuditPlat } from './qcAuditData';
import { SHOP_LOGO } from './qcOnlineData';

const plat = ref<AuditPlat>('淘宝');
const weightRef = ref<InstanceType<typeof QcAuditWeight> | null>(null);
const setPlat = (p: AuditPlat) => {
  if (p === plat.value) return;
  if (weightRef.value?.blockPlatChange()) return;
  plat.value = p;
};
</script>

<template>
  <div class="qc-au-wrap qc-au-onewrap qc-au-cfgwrap">
    <div class="qc-head qc-au-head">
      <div class="qc-title">权重与豁免</div>
    </div>
    <!-- 页首平台切换：下划线 tab＋官方图标；权重与豁免共用当前平台，各平台配置独立 -->
    <div class="qc-au-platbar">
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
    </div>
    <QcAuditWeight ref="weightRef" :plat="plat" />
    <QcCfgMetricTable :plat="plat" />
    <QcAuditExempt :plat="plat" />
  </div>
</template>
