<script setup lang="ts">
import { computed, ref } from 'vue';
import { PERMISSION_MENU, POSTS } from './data';
import type { Post } from './data';
import Modal from '../../components/Modal.vue';
import { pushToast } from '../../components/toast';
import './style.css';
import Checkbox from './Checkbox.vue';

/* ---------- 岗位管理（图二式）：新建岗位＋岗位列表（名称/描述/查看）；查看＝编辑岗位权限 ---------- */
type ModalState = { kind: 'create' } | { kind: 'perms'; post: Post } | null;
const modal = ref<ModalState>(null);

const pname = ref('');
const pdesc = ref('');
const draft = ref<Set<string>>(new Set());

const childKey = (top: string, child: string) => `${top}/${child}`;
const curPost = computed(() => (modal.value?.kind === 'perms' ? modal.value.post : null));

const openCreate = () => {
  pname.value = '';
  pdesc.value = '';
  modal.value = { kind: 'create' };
};
const createOk = () => {
  const n = pname.value.trim();
  if (!n) return;
  POSTS.push({ id: `pt${POSTS.length + 1}`, name: n, desc: pdesc.value.trim() || '其他岗位', perms: [] });
  pushToast(`已新建岗位「${n}」`);
  modal.value = null;
};

const openPerms = (p: Post) => {
  draft.value = new Set(p.perms);
  modal.value = { kind: 'perms', post: p };
};
const toggle = (key: string, on: boolean) => {
  if (on) draft.value.add(key);
  else draft.value.delete(key);
};
const savePerms = () => {
  if (!curPost.value) return;
  curPost.value.perms = [...draft.value];
  pushToast(`已保存岗位「${curPost.value.name}」的权限`);
  modal.value = null;
};
const closeModal = () => { modal.value = null; };
</script>

<template>
  <div class="workspace">
    <div class="content-panel">
      <div class="post-bar">
        <button class="btn primary" @click="openCreate">新建岗位</button>
      </div>
      <div class="content-body">
        <table class="pm-table post-table">
          <thead>
            <tr>
              <th class="th-name">岗位名称</th>
              <th>岗位描述</th>
              <th class="th-op">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in POSTS" :key="p.id">
              <td class="c-name">{{ p.name }}</td>
              <td>{{ p.desc }}</td>
              <td class="td-op">
                <div class="op"><a @click="openPerms(p)">查看</a></div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- 新建岗位 -->
  <Modal v-if="modal?.kind === 'create'" title="新建岗位" @close="closeModal">
    <div class="rbac-am-field">
      <span class="lb">岗位名称</span>
      <input v-model="pname" class="input" placeholder="请输入岗位名称" :maxlength="10" />
    </div>
    <div class="rbac-am-field stack">
      <span class="lb">岗位描述</span>
      <textarea v-model="pdesc" class="input" rows="3" placeholder="请输入岗位描述" :maxlength="60"></textarea>
    </div>
    <template #foot>
      <button class="btn" @click="closeModal">取消</button>
      <button class="btn primary" :disabled="!pname.trim()" @click="createOk">确定</button>
    </template>
  </Modal>

  <!-- 编辑岗位权限 -->
  <Modal v-else-if="curPost" title="编辑岗位权限" :sub="curPost.name" size="lg" @close="closeModal">
    <div class="pp-list">
      <template v-for="m in PERMISSION_MENU" :key="m.name">
        <div class="pp-row major">
          <Checkbox :checked="draft.has(m.name)" @change="(on: boolean) => toggle(m.name, on)" />
          <span>{{ m.name }}</span>
        </div>
        <div v-for="c in m.children" :key="childKey(m.name, c.name)" class="pp-row sub">
          <Checkbox :checked="draft.has(childKey(m.name, c.name))" @change="(on: boolean) => toggle(childKey(m.name, c.name), on)" />
          <span>{{ c.name }}</span>
        </div>
      </template>
    </div>
    <template #foot>
      <button class="btn" @click="closeModal">取消</button>
      <button class="btn primary" @click="savePerms">保存</button>
    </template>
  </Modal>
</template>
