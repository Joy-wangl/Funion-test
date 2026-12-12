<script setup lang="ts">
/* 通讯录钻取选人面板（V2 组织树）：添加成员向导步骤1 与转交组长共用同一套交互。
   noDeptPick = 仅可选人（组织行与全选不显示复选框，点组织行即钻取）；disabledIds = 禁选成员（灰显不可勾）。 */
import { computed, ref } from 'vue';
import { V2_ORG_ROOTS, V2_ORG_INDEX, V2_ORG_PARENT, v2OrgIdsOf, v2OrgDeptPath, type V2OrgNode } from './permV2Data';

const props = defineProps<{
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onBulk: (ids: string[], checked: boolean) => void;
  disabledIds?: Set<string>;
  noDeptPick?: boolean;
}>();

const q = ref('');
const path = ref<string[]>([]);

const current = computed<V2OrgNode>(() => (path.value.length
  ? V2_ORG_INDEX.get(path.value[path.value.length - 1])!
  : { id: '__all', name: '通讯录', kind: 'org', children: V2_ORG_ROOTS }));
const rootOf = (id: string): V2OrgNode | undefined => {
  let cur = V2_ORG_INDEX.get(id);
  while (cur) {
    const pid = V2_ORG_PARENT.get(cur.id);
    if (!pid) break;
    cur = V2_ORG_INDEX.get(pid);
  }
  return cur;
};
const crumb = computed(() => {
  const nodes = path.value.map((id) => V2_ORG_INDEX.get(id)!).filter(Boolean);
  const root = nodes.length ? rootOf(nodes[0].id) : (V2_ORG_ROOTS.length === 1 ? V2_ORG_ROOTS[0] : undefined);
  return root && !nodes.includes(root) ? [root, ...nodes] : nodes;
});
const rows = computed<V2OrgNode[]>(() => {
  const kw = q.value.trim();
  if (!kw) return current.value.children ?? [];
  const orgs: V2OrgNode[] = [];
  const mems: V2OrgNode[] = [];
  const walk = (n: V2OrgNode) => {
    if (n.kind === 'member') { if (n.name.includes(kw)) mems.push(n); }
    else { if (n.name.includes(kw)) orgs.push(n); n.children?.forEach(walk); }
  };
  V2_ORG_ROOTS.forEach(walk);
  return [...orgs, ...mems];
});
const stateOf = (ids: string[]) => {
  const hit = ids.filter((i) => props.selectedIds.has(i)).length;
  return hit === 0 ? 'off' : hit === ids.length ? 'on' : 'part';
};
const rowState = (n: V2OrgNode) => stateOf(pickable(v2OrgIdsOf(n)));
const allState = computed(() => stateOf(pickable(rows.value.flatMap(v2OrgIdsOf))));
const chainOf = (n: V2OrgNode) => {
  const chain: string[] = [];
  let cur: string | undefined = n.id;
  while (cur) { chain.unshift(cur); cur = V2_ORG_PARENT.get(cur); }
  return chain;
};
const crumbHome = () => { path.value = []; q.value = ''; };
const crumbToNode = (n: V2OrgNode) => {
  const chain = chainOf(n);
  path.value = chain.length === 1 && V2_ORG_ROOTS.length === 1 ? [] : chain;
  q.value = '';
};
const drill = (n: V2OrgNode) => { path.value = chainOf(n); q.value = ''; };
const isDisabled = (n: V2OrgNode) => n.kind === 'member' && (props.disabledIds?.has(n.id) ?? false);
const pickable = (ids: string[]) => ids.filter((id) => !props.disabledIds?.has(id));
const bulk = (ids: string[], checked: boolean) => props.onBulk(pickable(ids), checked);
const clickRow = (n: V2OrgNode) => {
  if (n.kind === 'member') { if (!isDisabled(n)) props.onToggle(n.id); return; }
  if (props.noDeptPick) { drill(n); return; }
  const ids = v2OrgIdsOf(n);
  bulk(ids, rowState(n) !== 'on');
};
</script>

<template>
  <div class="member-transfer-left org-pick">
    <div class="mtr-head">
      <div class="mtr-search">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input v-model="q" placeholder="搜索部门 / 成员" />
      </div>
    </div>
    <div class="mtr-breadcrumb">
      <a class="seg" @click="crumbHome">通讯录</a>
      <template v-for="(n, i) in crumb" :key="n.id">
        <span class="sep">/</span>
        <a class="seg" :class="{ cur: i === crumb.length - 1 && !q.trim() }" @click="crumbToNode(n)">{{ n.name }}</a>
      </template>
    </div>
    <div v-if="!noDeptPick" class="mtr-selectall" @click="bulk(rows.flatMap(v2OrgIdsOf), allState !== 'on')">
      <span class="checkbox" :class="allState"><span class="box"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5" /></svg></span></span>
      全选
    </div>
    <div class="mtr-listwrap">
      <div class="mtr-member-list">
        <div
          v-for="n in rows"
          :key="n.id"
          class="mtr-row"
          :class="{ on: rowState(n) === 'on', org: n.kind === 'org', disabled: isDisabled(n) }"
          @click="clickRow(n)"
        >
          <span v-if="!noDeptPick" class="checkbox" :class="rowState(n)"><span class="box"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5" /></svg></span></span>
          <span v-if="n.kind === 'org'" class="mtr-dept-ic">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 7h2M9 11h2M9 15h2M13 7h2M13 11h2M13 15h2" /></svg>
          </span>
          <span v-else class="mtr-avatar">{{ n.name.charAt(0) }}</span>
          <span class="mtr-m-info">
            <span class="nm">{{ n.name }}</span>
            <span class="dp" :title="n.kind === 'member' ? v2OrgDeptPath(n) : ''">{{ n.kind === 'org' ? v2OrgIdsOf(n).length + '人' : v2OrgDeptPath(n) }}</span>
          </span>
          <a v-if="n.kind === 'org' && n.children?.length" class="mtr-drill" @click.stop="drill(n)">下级</a>
        </div>
        <div v-if="!rows.length" class="mtr-none">无匹配部门或成员</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.org-pick { flex: 1.2; min-width: 0; display: flex; flex-direction: column; border-right: 1px solid #e8ebf1; }
.mtr-head { padding: 10px 14px; }
.mtr-search { position: relative; }
.mtr-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: #8b92a1; pointer-events: none; }
.mtr-search input { box-sizing: border-box; width: 100%; height: 40px; padding: 0 10px 0 30px; border: 1px solid #e5e9f0; border-radius: 10px; background: #fbfcfe; color: #465064; font-size: 14px; outline: none; }
.mtr-search input:focus { border-color: #4f7cff; }
.mtr-search input::placeholder { color: #c9cdd4; }
.mtr-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; padding: 8px 14px; font-size: 12px; color: #8b92a1; }
.mtr-breadcrumb .seg { cursor: pointer; }
.mtr-breadcrumb .seg:hover { color: #4f7cff; }
.mtr-breadcrumb .seg.cur { color: #202532; font-weight: 600; }
.mtr-breadcrumb .sep { color: #c9cdd4; }
.mtr-selectall { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-top: 1px solid #f0f3f7; border-bottom: 1px solid #f0f3f7; font-size: 14px; color: #202532; cursor: pointer; }
.mtr-selectall:hover { background: #fafbff; }
.checkbox { width: 16px; height: 16px; flex: none; display: flex; }
.checkbox .box { width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; border: 1px solid #d5dae3; border-radius: 4px; background: #fff; color: #fff; }
.checkbox .box svg { opacity: 0; }
.checkbox.on .box, .checkbox.part .box { background: #4f7cff; border-color: #4f7cff; }
.checkbox.on .box svg { opacity: 1; }
.checkbox.part .box::after { content: ''; width: 8px; height: 2px; border-radius: 1px; background: #fff; }
.mtr-listwrap { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.mtr-member-list { flex: 1; min-height: 0; overflow-y: auto; padding: 8px; scrollbar-width: none; }
.mtr-member-list::-webkit-scrollbar { width: 0; }
.mtr-row { display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 8px; cursor: pointer; }
.mtr-row + .mtr-row { margin-top: 2px; }
.mtr-row:hover { background: #f5f8ff; }
.mtr-row.on:not(.org) { background: #eef4ff; }
.mtr-row.disabled { opacity: 0.45; cursor: not-allowed; }
.mtr-row.disabled:hover { background: transparent; }
.mtr-dept-ic { display: flex; flex: none; color: #4f7cff; }
.mtr-avatar { width: 28px; height: 28px; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #eef4ff; color: #4f7cff; font-size: 12px; font-weight: 600; }
.mtr-m-info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.mtr-m-info .nm { font-size: 14px; color: #202532; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mtr-m-info .dp { margin-top: 3px; font-size: 12px; color: #8b92a1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mtr-drill { flex: none; font-size: 12px; color: #4f7cff; cursor: pointer; }
.mtr-none { padding: 32px 0; text-align: center; color: #8b92a1; font-size: 12px; }
</style>
