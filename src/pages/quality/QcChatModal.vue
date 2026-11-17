<script setup lang="ts">
/* ---------- 平台聊天记录弹窗（按平台 tab 切换） ---------- */
import { computed, ref } from 'vue';
import { AFTER_SALES_ORDERS, type ChatHit, type ChatSession, type Platform } from './data';
import { onlineAfterOrdersOf, onlineSeriesOfCode } from './qcOnlineData';
import type { QcCenterCode } from './qcCenterData';
import Modal from '../../components/Modal.vue';
import SessionCard from './SessionCard.vue';
import ChatFullModal from './ChatFullModal.vue';

const props = defineProps<{
  codes: QcCenterCode[];
  platforms: Platform[];
  initialPlatform: Platform;
  sessions: ChatSession[];
  /** 品控-线上壳：会话挂链线上售后单，客服打标（csTag）口径可用，头部出打标筛选 */
  online?: boolean;
  onUpdateHits: (id: string, hits: ChatHit[]) => void;
  onClose: () => void;
}>();

const plat = ref<Platform>(props.initialPlatform);
const fullId = ref<string | null>(null);
const sessions = computed(() => {
  const codeSet = new Set(props.codes.map((c) => c.code));
  return props.sessions.filter((s) => codeSet.has(s.code));
});
/* 客服打标筛选：全部/已打标/未打标（会话挂链售后单是否带客服标签 csTag，同售后列表口径） */
const TAG_OPTS = ['全部', '已打标', '未打标'] as const;
type TagSel = (typeof TAG_OPTS)[number];
const tagSel = ref<TagSel>('全部');
/* sessionId → 客服标签（同抽屉/售后面板口径）：筛选与卡片只读展示共用 */
const csTagMap = computed(() => {
  const map: Record<string, string> = {};
  if (!props.online) return map;
  const first = props.codes[0];
  const s = first ? onlineSeriesOfCode(first.code) : null;
  if (s) onlineAfterOrdersOf(s).forEach((o) => { if (o.sessionId && o.csTag) map[o.sessionId] = o.csTag; });
  return map;
});
const isTagged = (s: ChatSession) => Boolean(csTagMap.value[s.id]);
const tagCountOf = (o: TagSel) => sessions.value.filter((s) => o === '全部' || (o === '已打标') === isTagged(s)).length;
const filtered = computed(() => sessions.value.filter((s) => tagSel.value === '全部' || (tagSel.value === '已打标') === isTagged(s)));
const tabs = computed(() => props.platforms.map((p) => ({ platform: p, count: filtered.value.filter((s) => s.platform === p).length })));
const list = computed(() => filtered.value.filter((s) => s.platform === plat.value));
</script>

<template>
  <Modal
    title="聊天记录"
    :sub="`按平台查看 ${codes.length} 个商品编码的聊天会话`"
    size="lg"
    @close="props.onClose"
  >
    <template v-if="online" #extra>
      <div class="qc-d-seg" title="按会话挂链售后单的客服标签筛选">
        <button v-for="o in TAG_OPTS" :key="o" type="button" :class="{ active: tagSel === o }" @click="tagSel = o">
          {{ o }}<i>{{ tagCountOf(o) }}</i>
        </button>
      </div>
    </template>
    <div class="qc-range-toggle qc-code-tabs" style="margin: 0 0 14px">
      <button
        v-for="t in tabs"
        :key="t.platform"
        type="button"
        :class="plat === t.platform ? 'active' : ''"
        @click="plat = t.platform"
      >
        {{ t.platform }} {{ t.count }}
      </button>
    </div>
    <div v-if="list.length" class="drawer-sessions">
      <SessionCard
        v-for="s in list"
        :key="s.id"
        :s="s"
        :orders="AFTER_SALES_ORDERS.filter((o) => o.sessionId === s.id).map((o) => o.id)"
        :on-full-screen="() => (fullId = s.id)"
        :on-update-hits="props.onUpdateHits"
        :cs-tag-map="csTagMap"
      />
    </div>
    <div v-else style="color: var(--text-4); font-size: 12px">该平台暂无聊天记录</div>
    <ChatFullModal
      v-if="fullId"
      :sessions="list"
      :current-id="fullId"
      :on-nav="(id: string) => (fullId = id)"
      :on-close="() => (fullId = null)"
      :on-update-hits="props.onUpdateHits"
      :cs-tag-map="csTagMap"
    />
    <template #foot>
      <button class="btn" @click="props.onClose">关闭</button>
    </template>
  </Modal>
</template>
