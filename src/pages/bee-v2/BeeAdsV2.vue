<script setup lang="ts">
/* 蜜蜂投流v2 壳：左导航（投放数据 / 投流推荐 / 素材数据 / 计划包 / 投放记录 / 财务日报 / 停投策略 / 热点风向）＋右内容；
   导航角标实时联动：推荐投流数、待支付记录数、止损建议数、生效热点窗口数 */
import { computed, ref, watch } from 'vue';
import { beeState, judge, topicState, TODAY } from './beeV2Data';
import { pickRows } from './beeV2PickData';
import BeeV2Data from './BeeV2Data.vue';
import BeeV2Pick from './BeeV2Pick.vue';
import BeeV2Material from './BeeV2Material.vue';
import BeeV2Package from './BeeV2Package.vue';
import BeeV2Record from './BeeV2Record.vue';
import BeeV2Finance from './BeeV2Finance.vue';
import BeeV2Strategy from './BeeV2Strategy.vue';
import BeeV2Hot from './BeeV2Hot.vue';
import './beeV2.css';

type PageKey = 'data' | 'pick' | 'material' | 'package' | 'record' | 'finance' | 'strategy' | 'hot';
const page = ref<PageKey>('data');
const mainRef = ref<HTMLElement | null>(null);
/* 子页切换回到顶部：滚动容器共用，避免新页落在上一页的滚动位置 */
watch(page, () => mainRef.value?.scrollTo({ top: 0 }));

const stopCount = computed(() => beeState.plans.filter((p) => judge(p, beeState.strategy, beeState.topics).kind === 'stop').length);
const hotCount = computed(() => beeState.topics.filter((t) => t.enabled && topicState(t) === '窗口内').length);
const pickCount = computed(() => pickRows.value.filter((r) => r.score.tier === 'go').length);
const unpaidCount = computed(() => beeState.records.filter((r) => r.payStatus === '待支付').length);

const navs = computed(() => [
  { key: 'data' as PageKey, label: '投放数据', count: beeState.plans.length },
  { key: 'pick' as PageKey, label: '投流推荐', count: pickCount.value },
  { key: 'material' as PageKey, label: '素材数据', count: beeState.materials.length },
  { key: 'package' as PageKey, label: '计划包', count: beeState.packages.length },
  { key: 'record' as PageKey, label: '投放记录', count: unpaidCount.value },
  { key: 'finance' as PageKey, label: '财务日报', count: undefined as number | undefined },
  { key: 'strategy' as PageKey, label: '停投策略', count: stopCount.value },
  { key: 'hot' as PageKey, label: '热点风向', count: hotCount.value },
]);
</script>

<template>
  <div class="b2-page">
    <aside class="b2-sider">
      <div class="b2-brand">
        <img src="/bee-ads-assets/logo2.png" alt="蜜蜂投流">
        <div class="bt"><b>蜜蜂投流 v2</b><span>毛利口径 · 智能停投</span></div>
      </div>
      <nav class="b2-nav">
        <button
          v-for="n in navs"
          :key="n.key"
          type="button"
          class="b2-nav-item"
          :class="{ active: page === n.key }"
          @click="page = n.key"
        >
          <svg v-if="n.key === 'data'" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 13V7M8 13V3M13 13V9" /></svg>
          <svg v-else-if="n.key === 'pick'" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="5.5" /><circle cx="8" cy="8" r="2" /><path d="M8 .8v1.7M8 13.5v1.7M.8 8h1.7M13.5 8h1.7" /></svg>
          <svg v-else-if="n.key === 'material'" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="1.5" y="3" width="13" height="10" rx="1.5" /><path d="M6.5 6l4 2-4 2z" /></svg>
          <svg v-else-if="n.key === 'package'" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8 1.5l6 3v7l-6 3-6-3v-7z" /><path d="M2 4.5l6 3 6-3M8 7.5v7" /></svg>
          <svg v-else-if="n.key === 'record'" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 1.5h8a1 1 0 0 1 1 1v12l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3v-11.7a1 1 0 0 1 1-1z" /><path d="M5.5 5h5M5.5 8h5" /></svg>
          <svg v-else-if="n.key === 'finance'" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="6.5" /><path d="M5.5 6l2.5 2.5L10.5 6M8 8.5V12M5.8 9.5h4.4" /></svg>
          <svg v-else-if="n.key === 'strategy'" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8 1.5l5.5 2v4c0 3.5-2.5 6-5.5 7-3-1-5.5-3.5-5.5-7v-4z" /><path d="M5.8 8l1.6 1.6 2.8-3" stroke-linecap="round" /></svg>
          <svg v-else width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8 1.5c1 2.5 4.5 3.5 4.5 7a4.5 4.5 0 0 1-9 0c0-2 1-3.5 2-4.5 0 1.5.5 2.5 1.5 3 0-2 .5-4 1-5.5z" /></svg>
          <span class="b2-nav-label">{{ n.label }}</span>
          <span v-if="n.count !== undefined" class="b2-nav-count" :class="{ warn: n.key === 'record' && n.count > 0 }">{{ n.count }}</span>
        </button>
      </nav>
      <div class="b2-sider-foot">数据截至 {{ TODAY }}<br>毛利 = (成交 − 退款) × 毛利率</div>
    </aside>
    <main ref="mainRef" class="b2-main">
      <BeeV2Data v-if="page === 'data'" @goto="(k: PageKey) => (page = k)" />
      <BeeV2Pick v-else-if="page === 'pick'" @goto="(k: PageKey) => (page = k)" />
      <BeeV2Material v-else-if="page === 'material'" />
      <BeeV2Package v-else-if="page === 'package'" />
      <BeeV2Record v-else-if="page === 'record'" @goto="(k: PageKey) => (page = k)" />
      <BeeV2Finance v-else-if="page === 'finance'" />
      <BeeV2Strategy v-else-if="page === 'strategy'" />
      <BeeV2Hot v-else @goto="(k: PageKey) => (page = k)" />
    </main>
  </div>
</template>