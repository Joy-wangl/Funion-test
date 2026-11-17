<script setup lang="ts">
import { ref } from 'vue';
import Modal from '../../components/Modal.vue';
import MultiSelect from '../../components/MultiSelect.vue';
import { POSTS } from './data';
import './style.css';

/* ---------- 添加成员：姓名＋选择岗位（岗位取代旧角色概念，未填完整确定置灰） ---------- */
defineProps<{ deptName: string }>();
const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'confirm', name: string, posts: string[]): void;
}>();

const POST_OPTIONS = POSTS.map((p) => p.name);
const name = ref('');
const posts = ref<string[]>([]);
const canOk = () => !!name.value.trim() && posts.value.length > 0;
const ok = () => {
  if (!canOk()) return;
  emit('confirm', name.value.trim(), [...posts.value]);
  emit('close');
};
</script>

<template>
  <Modal title="添加成员" :sub="`添加到部门「${deptName}」`" @close="emit('close')">
    <div class="rbac-am-field">
      <span class="lb">姓名</span>
      <input v-model="name" class="input" placeholder="请输入成员姓名" :maxlength="10" />
    </div>
    <div class="rbac-am-field">
      <span class="lb">岗位</span>
      <MultiSelect
        class-name="input"
        :options="POST_OPTIONS"
        :value="posts"
        placeholder="请选择岗位"
        @change="(v: string[]) => (posts = v)"
      />
    </div>
    <template #foot>
      <button class="btn" @click="emit('close')">取消</button>
      <button class="btn primary" :disabled="!canOk()" @click="ok">确定</button>
    </template>
  </Modal>
</template>
