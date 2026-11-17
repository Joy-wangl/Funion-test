<script setup lang="ts">
/* 公司穿梭选择：一个控件承载公司三级（一级/二级/三级三列候选＋已选列），替代三个级联下拉；
   选中上级即覆盖其下级（下级行置灰不可点），匹配口径＝客服公司路径命中任一已选节点。 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import type { CSSProperties } from 'vue';
import { CS_C2_ALL, CS_C2_OF, CS_C3_ALL, CS_C3_OF, csCompanyLevel } from './qcCsData';
import { RC_COMPANIES } from '../reception/data';
import '../../components/BubbleSelect.css';
import '../../components/CascadeSelect.css';

const ALL_COMPANY = '全部公司';

const props = defineProps<{
  /** 已选公司节点（一级/二级/三级名称混排，按点选顺序） */
  value: string[];
  className?: string;
}>();
const emit = defineEmits<{ (e: 'change', value: string[]): void }>();

const open = ref(false);
const rootRef = ref<HTMLDivElement | null>(null);
const menuRef = ref<HTMLDivElement | null>(null);
/* 二/三列跟随的钻取路径：默认落到已选中最深节点，未选时铺开全量 */
const active1 = ref('');
const active2 = ref('');
const c2List = computed(() => (active1.value ? CS_C2_OF[active1.value] ?? [] : CS_C2_ALL));
const c3List = computed(() => {
  if (active2.value) return CS_C3_OF[active2.value] ?? [];
  if (active1.value) return (CS_C2_OF[active1.value] ?? []).flatMap((c) => CS_C3_OF[c] ?? []);
  return CS_C3_ALL;
});
const selected = computed(() => props.value);
const has = (n: string) => selected.value.includes(n);
/* 被已选上级覆盖：路径上任一祖先已选（选中一级→其二级/三级行置灰） */
const covered = (n: string): boolean => {
  const lv = csCompanyLevel(n);
  if (lv === 2) return selected.value.some((s) => csCompanyLevel(s) === 1 && (CS_C2_OF[s] ?? []).includes(n));
  if (lv === 3) {
    const p2 = Object.keys(CS_C3_OF).find((k) => (CS_C3_OF[k] ?? []).includes(n)) ?? '';
    const p1 = Object.keys(CS_C2_OF).find((k) => (CS_C2_OF[k] ?? []).includes(p2)) ?? '';
    return selected.value.some((s) => s === p2 || s === p1);
  }
  return false;
};
const triggerText = computed(() => (!selected.value.length ? '请选择公司' : selected.value.length === 1 ? selected.value[0] : `${selected.value[0]} +${selected.value.length - 1}`));

const pos = ref<{ top: number; left: number; up: boolean } | null>(null);
const updatePos = () => {
  const el = rootRef.value;
  if (!el) return;
  const r = el.getBoundingClientRect();
  const estW = 620;
  const vw = window.innerWidth;
  pos.value = {
    top: r.bottom + 6,
    left: vw > 0 ? Math.max(8, Math.min(r.left, vw - estW - 8)) : r.left,
    up: false,
  };
};
/* 渲染后按实测宽高二次钳制：下方空间不足则向上展开 */
const fit = () => {
  const el = rootRef.value;
  const m = menuRef.value;
  if (!el || !m || !pos.value) return;
  const r = el.getBoundingClientRect();
  const { width, height } = m.getBoundingClientRect();
  const vw = window.innerWidth;
  const up = window.innerHeight - r.bottom - 6 < height && r.top - 6 > window.innerHeight - r.bottom - 6;
  pos.value = {
    top: up ? r.top - 6 : r.bottom + 6,
    left: Math.max(8, Math.min(r.left, vw - width - 8)),
    up,
  };
};

watch(open, (v) => {
  if (!v) {
    pos.value = null;
    document.removeEventListener('mousedown', onDocDown);
    return;
  }
  const deepest = [...selected.value].reverse().find((s) => csCompanyLevel(s) === 3) ?? '';
  const mid = [...selected.value].reverse().find((s) => csCompanyLevel(s) === 2) ?? '';
  const top = selected.value.find((s) => csCompanyLevel(s) === 1) ?? '';
  active2.value = deepest ? (Object.keys(CS_C3_OF).find((k) => (CS_C3_OF[k] ?? []).includes(deepest)) ?? '') : mid;
  active1.value = active2.value
    ? (Object.keys(CS_C2_OF).find((k) => (CS_C2_OF[k] ?? []).includes(active2.value)) ?? '')
    : mid
      ? top
      : top;
  document.addEventListener('mousedown', onDocDown);
  requestAnimationFrame(() => { updatePos(); nextTick(fit); });
  window.addEventListener('resize', updatePos);
  window.addEventListener('scroll', updatePos, true);
}, { flush: 'post' });

onBeforeUnmount(() => {
  window.removeEventListener('resize', updatePos);
  window.removeEventListener('scroll', updatePos, true);
  document.removeEventListener('mousedown', onDocDown);
});

const onDocDown = (e: MouseEvent) => {
  const t = e.target as Node;
  if (rootRef.value?.contains(t) || menuRef.value?.contains(t)) return;
  open.value = false;
};

const menuStyle = computed<CSSProperties>(() => pos.value
  ? {
    position: 'fixed',
    top: `${pos.value.top}px`,
    left: `${pos.value.left}px`,
    zIndex: 4100,
    transform: pos.value.up ? 'translateY(-100%)' : undefined,
  }
  : { position: 'fixed', visibility: 'hidden' });

const toggle = (n: string) => {
  if (covered(n)) return;
  emit('change', has(n) ? selected.value.filter((x) => x !== n) : [...selected.value, n]);
};
const pickC1 = (n: string) => { active1.value = n; active2.value = ''; toggle(n); };
const pickC2 = (n: string) => { active2.value = n; toggle(n); };
const pickAll = () => { emit('change', []); open.value = false; };
const clearAll = () => emit('change', []);
</script>

<template>
  <div ref="rootRef" class="bselect" :class="[{ open }, className]">
    <button type="button" class="bselect-trigger" @click="open = !open">
      <span class="bselect-text" :class="{ ph: !selected.length }">{{ triggerText }}</span>
      <svg class="bselect-arrow" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2.5 4.5 L6 8 L9.5 4.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <Teleport to="body">
      <div v-if="open" ref="menuRef" class="casc-menu qc-csh-menu" :style="menuStyle">
        <div class="casc-cols">
          <div class="casc-col">
            <div class="qc-csh-title">一级公司</div>
            <div class="casc-item" :class="{ selected: !selected.length }" @click="pickAll">
              <span class="casc-check">{{ !selected.length ? '✓' : '' }}</span>{{ ALL_COMPANY }}
            </div>
            <div
              v-for="c in RC_COMPANIES"
              :key="c"
              class="casc-item group"
              :class="{ active: active1 === c, checked: has(c) }"
              @mouseenter="active1 = c"
              @click="pickC1(c)"
            >
              <span class="casc-check">{{ has(c) ? '✓' : '' }}</span>
              <span class="casc-gname">{{ c }}</span><i class="casc-arrow">▸</i>
            </div>
          </div>
          <div class="casc-col">
            <div class="qc-csh-title">二级公司</div>
            <div
              v-for="c in c2List"
              :key="c"
              class="casc-item group"
              :class="{ active: active2 === c, checked: has(c), covered: covered(c) }"
              @mouseenter="active2 = c"
              @click="pickC2(c)"
            >
              <span class="casc-check" :class="{ partial: covered(c) }">{{ has(c) || covered(c) ? '✓' : '' }}</span>
              <span class="casc-gname">{{ c }}</span><i class="casc-arrow">▸</i>
            </div>
            <div v-if="!c2List.length" class="bselect-empty">暂无二级公司</div>
          </div>
          <div class="casc-col">
            <div class="qc-csh-title">三级公司</div>
            <div
              v-for="c in c3List"
              :key="c"
              class="casc-item"
              :class="{ checked: has(c), covered: covered(c) }"
              @click="toggle(c)"
            >
              <span class="casc-check" :class="{ partial: covered(c) }">{{ has(c) || covered(c) ? '✓' : '' }}</span>{{ c }}
            </div>
            <div v-if="!c3List.length" class="bselect-empty">暂无三级公司</div>
          </div>
          <div class="casc-col right qc-csh-picked">
            <div class="qc-csh-title">已选公司<span v-if="selected.length" class="qc-csh-clear" @click="clearAll">清空</span></div>
            <div v-for="c in selected" :key="c" class="casc-item qc-csh-row">
              <span class="qc-csh-lv">{{ csCompanyLevel(c) === 1 ? '一级' : csCompanyLevel(c) === 2 ? '二级' : '三级' }}</span>
              <span class="casc-gname">{{ c }}</span>
              <span class="qc-csh-x" title="移除" @click="toggle(c)">×</span>
            </div>
            <div v-if="!selected.length" class="bselect-empty">未选公司（全部口径）</div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* 四列穿梭：列头小字标题＋候选列限高内滚（藏滚动条），已选列贴右 */
.qc-csh-menu .casc-col { max-height: 288px; overflow-y: auto; scrollbar-width: none; }
.qc-csh-menu .casc-col::-webkit-scrollbar { display: none; }
.qc-csh-title { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px 4px; font-size: 12px; color: #8b92a1; }
.qc-csh-clear { cursor: pointer; color: #8b92a1; }
.qc-csh-clear:hover { color: #4f7cff; }
/* 被已选上级覆盖的行：禁用语义置灰、不可点 */
.casc-item.covered { color: #b6bdc9; cursor: default; }
.casc-item.covered:hover { background: none; }
/* 已选列行：级别小标 + 名称 + 移除 × */
.qc-csh-picked { min-width: 176px; }
.qc-csh-row { justify-content: flex-start; }
.qc-csh-lv { flex: none; padding: 0 6px; height: 18px; display: inline-flex; align-items: center; border-radius: 4px; background: #f0f2f5; color: #8c96a8; font-size: 11px; }
.qc-csh-x { flex: none; width: 16px; text-align: center; color: #b3bac6; cursor: pointer; }
.qc-csh-x:hover { color: #e5484d; }
</style>
