<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { DP_TREE, findDpNode, renameDpNode, rbacDeptMembers, nextRbacMemberId } from './data';
import type { DpTreeNode } from './data';
import Modal from '../../components/Modal.vue';
import SortTh from '../../components/SortTh.vue';
import { pushToast } from '../../components/toast';
import './style.css';
import { IconSearch, IconWarn } from './permIcons';
import DmTreeNode from './DmTreeNode.vue';
import DmDeptFormModal from './DmDeptFormModal.vue';
import RbacAddMemberModal from './RbacAddMemberModal.vue';
import { nowStamp } from './opsGroupData';

/* ---------- 成员权限·统一成员视图（成员管理＋部门管理合并）：
   左＝部门列表，右＝部门内的人；成员列表默认空，在部门内添加成员并选择岗位 ---------- */
type ConfirmMsg = { pre: string; bold?: string; post: string };
type ModalState =
  | { kind: 'deptForm'; title: string; value: string; onOk: (v: string) => void }
  | { kind: 'confirm'; title: string; msg: ConfirmMsg; okText: string; danger?: boolean; onOk: () => void }
  | { kind: 'addMember' };

/** 搜索过滤（保留命中节点及其祖先，命中节点保留原 children） */
function filterTree(nodes: DpTreeNode[], dq: string): DpTreeNode[] {
  if (!dq) return nodes;
  const hit = (s: string) => s.toLowerCase().includes(dq.toLowerCase());
  const res: DpTreeNode[] = [];
  nodes.forEach((n) => {
    const kids = n.children ? filterTree(n.children, dq) : [];
    if (hit(n.name) || kids.length) {
      res.push({ ...n, children: kids.length ? kids : (hit(n.name) ? (n.children || []) : []) });
    }
  });
  return res;
}

const tree = ref<DpTreeNode[]>(DP_TREE);
const curDeptId = ref('t1-1-1');
const expanded = ref<Set<string>>(new Set(['t1', 't1-1', 't1-1-1', 't1-1-1-1']));
const dq = ref('');
const ctx = ref<{ x: number; y: number; id: string; name: string } | null>(null);
const addCtx = ref<{ x: number; y: number } | null>(null);
const modal = ref<ModalState | null>(null);

/* 当前部门成员（全局空池按部门过滤） */
const members = computed(() => rbacDeptMembers.filter((m) => m.deptId === curDeptId.value));

/* 添加时间列头排序：单列点击循环 desc → asc → 取消 */
const sortDir = ref<'none' | 'asc' | 'desc'>('none');
const onSort = () => {
  if (sortDir.value === 'none') sortDir.value = 'desc';
  else if (sortDir.value === 'desc') sortDir.value = 'asc';
  else sortDir.value = 'none';
};
const sortState = () => sortDir.value;
const sortedMembers = computed(() => {
  if (sortDir.value === 'none') return members.value;
  const dir = sortDir.value === 'asc' ? 1 : -1;
  return [...members.value].sort((a, b) => a.at.localeCompare(b.at) * dir);
});

const curDept = computed(() => findDpNode(curDeptId.value, tree.value));

/* 菜单外点击关闭 */
const closeMenus = () => { ctx.value = null; addCtx.value = null; };
watch([ctx, addCtx], ([c, a]) => {
  if (!c && !a) document.removeEventListener('click', closeMenus);
  else document.addEventListener('click', closeMenus);
});
onBeforeUnmount(() => document.removeEventListener('click', closeMenus));

const toggleExpand = (id: string) => {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = next;
};

const showDeptCtx = (e: MouseEvent, node: DpTreeNode) => {
  e.stopPropagation();
  e.preventDefault();
  addCtx.value = null;
  ctx.value = { x: e.clientX, y: e.clientY, id: node.id, name: node.name };
};

const handleCtxAct = (act: string) => {
  if (!ctx.value) return;
  const { id, name } = ctx.value;
  ctx.value = null;
  if (act === 'edit') {
    modal.value = {
      kind: 'deptForm', title: '编辑部门', value: name,
      onOk: (v) => { tree.value = renameDpNode(tree.value, id, v); pushToast('已保存'); },
    };
  }
  if (act === 'addSub') {
    modal.value = {
      kind: 'deptForm', title: '添加部门', value: '',
      onOk: (v) => pushToast(`已在「${name}」下添加「${v}」`),
    };
  }
  if (act === 'del') {
    modal.value = {
      kind: 'confirm', title: '删除部门', danger: true, okText: '删除',
      msg: { pre: '确定删除部门「', bold: name, post: '」？成员将移至上级部门。' },
      onOk: () => pushToast('已删除'),
    };
  }
};

const openAddCtx = (e: MouseEvent) => {
  e.stopPropagation();
  ctx.value = null;
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  addCtx.value = { x: r.left, y: r.bottom + 6 };
};

const addCtxAct = () => {
  addCtx.value = null;
  modal.value = {
    kind: 'deptForm', title: '添加部门', value: '',
    onOk: (v) => pushToast(`已添加部门「${v}」`),
  };
};

const filtered = computed(() => filterTree(tree.value, dq.value.trim()));
const closeModal = () => { modal.value = null; };
const okConfirm = (m: Extract<ModalState, { kind: 'confirm' }>) => { m.onOk(); closeModal(); };
const onDeptFormOk = (v: string) => {
  if (modal.value?.kind === 'deptForm') modal.value.onOk(v);
};

/* 添加成员：写入全局成员池（归属当前部门），岗位在添加时选择 */
const onAddMember = (name: string, posts: string[]) => {
  rbacDeptMembers.push({ id: nextRbacMemberId(), deptId: curDeptId.value, name, posts, adder: '七妮妮', at: nowStamp() });
  pushToast(`已添加成员「${name}」到当前部门`);
};

const removeMember = (id: string) => {
  const i = rbacDeptMembers.findIndex((m) => m.id === id);
  if (i < 0) return;
  const [gone] = rbacDeptMembers.splice(i, 1);
  pushToast(`已移除「${gone.name}」`);
};

const pickNode = (id: string) => { curDeptId.value = id; };
</script>

<template>
  <div class="workspace">
    <!-- 左：部门列表 -->
    <div class="tree-panel">
      <div class="dept-search">
        <div class="input-icon">
          <span class="ic"><IconSearch /></span>
          <input v-model="dq" class="input" placeholder="搜索部门名称" />
        </div>
        <button class="icon-btn" title="添加部门" @click="openAddCtx">+</button>
      </div>
      <div class="tree-body">
        <template v-if="filtered.length">
          <DmTreeNode
            v-for="n in filtered"
            :key="n.id"
            :node="n"
            :depth="0"
            :dq="dq.trim()"
            :expanded="expanded"
            :cur-dept-id="curDeptId"
            @pick="pickNode"
            @toggle="toggleExpand"
            @ctx="showDeptCtx"
          />
        </template>
        <div v-else class="empty tight">无匹配部门</div>
      </div>
    </div>

    <!-- 右：部门内的人（默认空，部门内添加成员并选择岗位） -->
    <div class="content-panel">
      <div class="content-head">
        <span class="title">{{ curDept?.name || '' }}</span>
        <div class="actions">
          <button class="btn primary" @click="modal = { kind: 'addMember' }">添加成员</button>
        </div>
      </div>
      <div class="content-body">
        <table v-if="sortedMembers.length" class="table">
          <thead>
            <tr>
              <th>姓名</th>
              <th>岗位</th>
              <th>添加人</th>
              <SortTh label="添加时间" :state="sortState()" @sort="onSort" />
              <th class="th-op">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in sortedMembers" :key="m.id">
              <td class="col-name">{{ m.name }}</td>
              <td>
                <div v-if="m.posts.length" class="role-tags">
                  <span v-for="(p, pi) in m.posts.slice(0, 3)" :key="pi" class="tag">{{ p }}</span>
                  <span v-if="m.posts.length > 3" class="more">···</span>
                </div>
                <span v-else class="td-dim">-</span>
              </td>
              <td>{{ m.adder }}</td>
              <td class="td-time">{{ m.at }}</td>
              <td>
                <div class="op">
                  <a class="danger" @click="removeMember(m.id)">移除</a>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-else class="empty md">暂无成员</div>
      </div>
    </div>
  </div>

  <!-- 右键/更多菜单：部门 -->
  <div v-if="ctx" class="ctx-menu" :style="{ left: ctx.x + 'px', top: ctx.y + 'px' }">
    <div class="item" @click="handleCtxAct('edit')">编辑部门</div>
    <div class="item" @click="handleCtxAct('addSub')">添加下级部门</div>
    <div class="item danger" @click="handleCtxAct('del')">删除部门</div>
  </div>
  <!-- 「+」下拉：添加部门 -->
  <div v-if="addCtx" class="ctx-menu" :style="{ left: addCtx.x + 'px', top: addCtx.y + 'px' }">
    <div class="item" @click="addCtxAct">添加部门</div>
  </div>

  <!-- 弹窗 -->
  <DmDeptFormModal
    v-if="modal?.kind === 'deptForm'"
    :title="modal.title"
    :value="modal.value"
    @ok="onDeptFormOk"
    @close="closeModal"
  />
  <Modal v-else-if="modal?.kind === 'confirm'" :title="modal.title" @close="closeModal">
    <div class="modal-warn">
      <span class="modal-warn-ic" :class="{ danger: modal.danger }"><IconWarn /></span>
      <div class="modal-warn-txt">
        {{ modal.msg.pre }}<b>{{ modal.msg.bold }}</b>{{ modal.msg.post }}
      </div>
    </div>
    <template #foot>
      <button class="btn" @click="closeModal">取消</button>
      <button class="btn" :class="modal.danger ? 'danger' : 'primary'" @click="okConfirm(modal)">{{ modal.okText }}</button>
    </template>
  </Modal>
  <RbacAddMemberModal
    v-else-if="modal?.kind === 'addMember'"
    :dept-name="curDept?.name || ''"
    @close="closeModal"
    @confirm="onAddMember"
  />
</template>
