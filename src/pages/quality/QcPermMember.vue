<script setup lang="ts">
/* ---------- 权限管理 · 成员管理：左部门树（钉钉组织架构）＋右成员表（筛选/批量/多岗位）。
   账号来自钉钉组织架构，无独立账号管理；成员操作：添加成员 / 冻结·解冻 / 删除 / 更改岗位 / 变更部门 / 批量操作。
   一级部门固定为 运营/仓库/快递/快递/品质/客服 五个职能部门，名称内置不可重命名、不可删除（节点菜单「重命名」「删除部门」置灰）；
   成员部门可经「变更部门」在五部门间移动，右表部门列与添加成员下拉同源。 ---------- */
import { computed, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import Ellipsis from '../../components/Ellipsis.vue';
import Modal from '../../components/Modal.vue';
import MultiSelect from '../../components/MultiSelect.vue';
import { pushToast } from '../../components/toast';
import '../knowledge/Knowledge.css';
import {
  depts, deptPath, members, posts, postName, postOf, postAvailableIn, postsOfDept, TYPE_COLOR,
  type PermDept, type PermMember, type PostType,
} from './qcPermData';

/* ---------- 部门树（扁平化带层级，支持按部门收起/展开） ---------- */
interface FlatDept { d: PermDept; depth: number; }
const collapsed = ref<Set<string>>(new Set());
const hasKids = (id: string) => depts.some((x) => x.parentId === id);
const toggleFold = (id: string) => {
  const s = collapsed.value;
  if (s.has(id)) s.delete(id); else s.add(id);
};
const flatDepts = computed<FlatDept[]>(() => {
  const out: FlatDept[] = [];
  const walk = (pid: string | null, depth: number) => {
    for (const d of depts.filter((x) => x.parentId === pid)) {
      out.push({ d, depth });
      if (!collapsed.value.has(d.id)) walk(d.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
});
const descIds = (id: string): string[] => {
  const kids = depts.filter((d) => d.parentId === id).flatMap((c) => descIds(c.id));
  return [id, ...kids];
};
const selDept = ref<string>('all');
const countOf = (id: string) => members.filter((m) => descIds(id).includes(m.deptId)).length;

/* ---------- 编辑部门：顶部新建顶级部门；节点「···」菜单＝添加下级/重命名/删除 ----------
   新建/重命名统一单字段弹窗（sg-field＋红星），不用系统 prompt ---------- */
const deptModal = ref<{ mode: 'root' | 'sub' | 'rename'; target: PermDept | null; name: string } | null>(null);
const deptModalTitle = computed(() => {
  const m = deptModal.value;
  if (!m) return '';
  return m.mode === 'root' ? '新建部门' : m.mode === 'sub' ? `添加下级部门 · ${m.target?.name ?? ''}` : '重命名部门';
});
const openAddRoot = () => { deptModal.value = { mode: 'root', target: null, name: '' }; };
const openAddSub = (d: PermDept) => { deptModal.value = { mode: 'sub', target: d, name: '' }; };
const openRename = (d: PermDept) => {
  if (d.parentId === null) return pushToast('一级部门名称不可修改');
  deptModal.value = { mode: 'rename', target: d, name: d.name };
};
const submitDeptModal = () => {
  const m = deptModal.value;
  if (!m) return;
  const name = m.name.trim();
  if (!name) return pushToast('请填写部门名称');
  if (m.mode === 'rename' && m.target) {
    m.target.name = name;
    pushToast('部门已重命名');
  } else {
    depts.push({ id: `d${Date.now()}`, name, parentId: m.mode === 'sub' ? m.target?.id ?? null : null });
    pushToast('部门已添加');
  }
  deptModal.value = null;
};
const menuDept = ref<PermDept | null>(null);
const menuPos = ref({ top: 0, left: 0 });
const openMenu = (d: PermDept, ev: MouseEvent) => {
  const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
  menuPos.value = { top: r.top - 6, left: r.right + 6 };
  menuDept.value = d;
};
const closeMenu = () => { menuDept.value = null; };
const menuAddSub = () => {
  const d = menuDept.value;
  closeMenu();
  if (d) openAddSub(d);
};
const menuRename = () => {
  const d = menuDept.value;
  closeMenu();
  if (d) openRename(d);
};
const menuRemove = () => {
  const d = menuDept.value;
  closeMenu();
  if (!d) return;
  if (d.builtin) return pushToast('默认部门不可删除');
  const ids = descIds(d.id);
  if (members.some((m) => ids.includes(m.deptId))) return pushToast('该部门下仍有成员，请先变更成员部门');
  if (posts.some((p) => p.deptIds.some((id) => ids.includes(id)))) return pushToast('该部门下仍定有岗位，请先调整岗位适用部门');
  if (ids.length > 1 && !window.confirm('该部门含子部门，将一并删除，是否继续？')) return;
  for (const id of ids) { const i = depts.findIndex((x) => x.id === id); if (i >= 0) depts.splice(i, 1); }
  if (ids.includes(selDept.value)) selDept.value = 'all';
  pushToast('部门已删除');
};

/* ---------- 筛选 ---------- */
const STATUS_OPTS = ['全部', '正常', '冻结'];
const selStatus = ref('');
const kwInput = ref('');
const kw = ref('');
const search = () => { kw.value = kwInput.value.trim(); };
const clearKw = () => { kwInput.value = ''; kw.value = ''; };
const clearFilter = () => { selStatus.value = ''; kwInput.value = ''; kw.value = ''; };

/* 成员列表：部门（含子部门）＋状态＋姓名 */
const rows = computed<PermMember[]>(() => {
  let list = selDept.value === 'all' ? [...members] : members.filter((m) => descIds(selDept.value).includes(m.deptId));
  if (selStatus.value && selStatus.value !== '全部') list = list.filter((m) => m.status === selStatus.value);
  if (kw.value) list = list.filter((m) => m.name.includes(kw.value));
  return list;
});

/* ---------- 勾选 / 批量 ---------- */
const checked = ref<string[]>([]);
watch(rows, (list) => { const ids = new Set(list.map((m) => m.id)); checked.value = checked.value.filter((id) => ids.has(id)); });
const allChecked = computed(() => rows.value.length > 0 && checked.value.length === rows.value.length);
const toggleAll = () => { checked.value = allChecked.value ? [] : rows.value.map((m) => m.id); };
const toggleOne = (id: string) => {
  const i = checked.value.indexOf(id);
  if (i >= 0) checked.value.splice(i, 1); else checked.value.push(id);
};
const bulkOpen = ref(false);
const picked = () => members.filter((m) => checked.value.includes(m.id));
const bulkFreeze = (target: '冻结' | '正常') => {
  const list = picked().filter((m) => m.status !== target);
  if (!list.length) return pushToast(target === '冻结' ? '所选成员均已冻结' : '所选成员均正常');
  for (const m of list) m.status = target;
  bulkOpen.value = false;
  pushToast(`已批量${target === '冻结' ? '冻结' : '解冻'} ${list.length} 人`);
};
const bulkDelete = () => {
  const list = picked();
  if (!list.length) return;
  if (!window.confirm(`确认删除所选 ${list.length} 名成员？`)) return;
  for (const m of list) { const i = members.findIndex((x) => x.id === m.id); if (i >= 0) members.splice(i, 1); }
  checked.value = [];
  pushToast('成员已删除');
};

/* ---------- 成员操作 ---------- */
const now = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
const POST_TYPES = Object.keys(TYPE_COLOR) as PostType[];

/* 添加成员 */
const addOpen = ref(false);
const addForm = ref<{ name: string; dept: string; posts: string[] }>({ name: '', dept: '', posts: [] });
const DEPT_OPTS = computed(() => depts.map((d) => deptPath(d.id)));
const deptIdOfPath = (path: string) => depts.find((d) => deptPath(d.id) === path)?.id ?? '';
const postIdsOfNames = (names: string[]) => names.map((n) => posts.find((p) => p.name === n)?.id ?? '').filter(Boolean);
/* 岗位定在部门下：抽屉只列所选部门（含子部门继承）＋全局岗位；未选部门时岗位禁用；换部门清理不在新部门岗位集内的已选 */
const addPostOpts = computed(() => {
  const id = deptIdOfPath(addForm.value.dept);
  return id ? postsOfDept(id).map((p) => p.name) : [];
});
const onAddDeptChange = (v: string) => {
  addForm.value.dept = v;
  const opts = addPostOpts.value;
  addForm.value.posts = addForm.value.posts.filter((n) => opts.includes(n));
};
const openAdd = () => {
  addForm.value = { name: '', dept: selDept.value === 'all' ? '' : deptPath(selDept.value), posts: [] };
  addOpen.value = true;
};
const submitAdd = () => {
  const f = addForm.value;
  if (!f.name.trim()) return pushToast('请填写成员姓名');
  if (!f.dept) return pushToast('请选择所属部门');
  if (!f.posts.length) return pushToast('请至少选择一个岗位');
  members.push({ id: `m${Date.now()}`, name: f.name.trim(), status: '正常', deptId: deptIdOfPath(f.dept), posts: postIdsOfNames(f.posts), addedAt: now() });
  addOpen.value = false;
  pushToast('成员已添加');
};

/* 更改岗位：居中弹窗，岗位类型→岗位两级级联多选 */
const editTarget = ref<PermMember | null>(null);
const editMode = ref<'posts' | 'dept' | null>(null);
const editPostIds = ref<string[]>([]);
const activeType = ref<PostType>('运营');
const typePosts = computed(() => posts.filter((p) => p.type === activeType.value && editTarget.value && postAvailableIn(p, editTarget.value.deptId)));
const selCountOfType = (t: PostType) => editPostIds.value.filter((id) => postOf(id)?.type === t).length;
const togglePost = (id: string) => {
  const i = editPostIds.value.indexOf(id);
  if (i >= 0) editPostIds.value.splice(i, 1); else editPostIds.value.push(id);
};
const openEditPosts = (m: PermMember) => {
  editTarget.value = m;
  editMode.value = 'posts';
  editPostIds.value = [...m.posts];
  activeType.value = postOf(m.posts[0])?.type ?? '运营';
};
const closeEditPosts = () => { editMode.value = null; editTarget.value = null; };
const submitEdit = () => {
  const m = editTarget.value;
  if (!m) return;
  if (!editPostIds.value.length) return pushToast('请至少选择一个岗位');
  m.posts = [...editPostIds.value];
  pushToast(`「${m.name}」岗位已更新`);
  closeEditPosts();
};

/* 变更部门：居中弹窗（参考「分配成员」结构）＝左栏搜索/面包屑/部门行(下级钻取)＋右栏已选择 */
const deptPicker = ref<{ drill: string[]; kw: string; selId: string } | null>(null);
const openEditDept = (m: PermMember) => {
  editTarget.value = m;
  deptPicker.value = { drill: [], kw: '', selId: m.deptId };
};
const closeDeptPicker = () => { deptPicker.value = null; editTarget.value = null; };
const chainOf = (id: string): PermDept[] => {
  const out: PermDept[] = [];
  let cur = depts.find((d) => d.id === id);
  while (cur) { out.unshift(cur); cur = depts.find((d) => d.id === cur!.parentId); }
  return out;
};
const dpDrillId = computed(() => deptPicker.value?.drill.at(-1) ?? null);
const dpChain = computed<PermDept[]>(() => (dpDrillId.value ? chainOf(dpDrillId.value) : []));
const dpList = computed<PermDept[]>(() => {
  const p = deptPicker.value;
  if (!p) return [];
  const k = p.kw.trim();
  if (k) return depts.filter((d) => d.name.includes(k));
  return depts.filter((d) => d.parentId === dpDrillId.value);
});
const dpSel = computed<PermDept | null>(() => depts.find((d) => d.id === deptPicker.value?.selId) ?? null);
const submitDeptPicker = () => {
  const m = editTarget.value;
  const p = deptPicker.value;
  if (!m || !p) return;
  if (!p.selId) return pushToast('请选择部门');
  const keep = m.posts.filter((pid) => { const pp = postOf(pid); return !!pp && postAvailableIn(pp, p.selId); });
  if (!keep.length) return pushToast('目标部门下无该成员可用岗位，请先更改岗位');
  const dropped = m.posts.length - keep.length;
  m.deptId = p.selId;
  m.posts = keep;
  pushToast(`「${m.name}」部门已变更${dropped ? `，同步移除 ${dropped} 个新部门未定岗位` : ''}`);
  closeDeptPicker();
};

/* 冻结 / 删除 */
const toggleFreeze = (m: PermMember) => {
  m.status = m.status === '正常' ? '冻结' : '正常';
  pushToast(m.status === '冻结' ? `「${m.name}」已冻结，权限暂停` : `「${m.name}」已解冻`);
};
const removeMember = (m: PermMember) => {
  if (!window.confirm(`确认删除成员「${m.name}」？删除后该成员将从部门移除。`)) return;
  const i = members.findIndex((x) => x.id === m.id);
  if (i >= 0) members.splice(i, 1);
  pushToast('成员已删除');
};
</script>

<template>
  <div class="qc-perm-memlayout">
    <!-- 左：部门树（钉钉组织架构） -->
    <aside class="qc-perm-dtree">
      <button type="button" class="qc-perm-dadd" @click="openAddRoot">＋新建部门</button>
      <button type="button" class="qc-perm-dall" :class="{ on: selDept === 'all' }" @click="selDept = 'all'">
        全部成员<span class="qc-perm-dcount">{{ members.length }}</span>
      </button>
      <div class="qc-perm-dscroll">
        <div
          v-for="{ d, depth } in flatDepts" :key="d.id"
          class="qc-perm-dnode" :class="{ on: selDept === d.id, root: depth === 0 }"
          :style="{ paddingLeft: `${12 + depth * 16}px` }"
        >
          <button
            v-if="hasKids(d.id)" type="button" class="qc-perm-dcaret" :class="{ closed: collapsed.has(d.id) }"
            @click.stop="toggleFold(d.id)"
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <span v-else class="qc-perm-dcaretph" />
          <button type="button" class="qc-perm-dnodebtn" @click="selDept = d.id">
            <Ellipsis :text="d.name" class-name="qc-perm-dname" />
            <span class="qc-perm-dcount">{{ countOf(d.id) }}</span>
          </button>
          <button type="button" class="qc-perm-dmore" @click.stop="openMenu(d, $event)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
          </button>
        </div>
      </div>
    </aside>

    <!-- 部门节点操作菜单 -->
    <Teleport to="body">
      <template v-if="menuDept">
        <div class="qc-perm-dmenumask" @click="closeMenu" />
        <div class="qc-perm-dmenu" :style="{ top: `${menuPos.top}px`, left: `${menuPos.left}px` }">
          <a @click="menuAddSub">添加下级部门</a>
          <a v-if="menuDept && menuDept.parentId !== null" @click="menuRename">重命名</a>
          <a v-else class="disabled" title="一级部门名称不可修改">重命名</a>
          <a v-if="menuDept && !menuDept.builtin" class="danger" @click="menuRemove">删除部门</a>
          <a v-else class="disabled" title="默认部门不可删除">删除部门</a>
        </div>
      </template>
    </Teleport>

    <!-- 右：成员表 -->
    <section class="qc-perm-memmain">
      <!-- 筛选＋动作单行：左筛选、右动作 -->
      <div class="qc-perm-filter">
        <BubbleSelect class-name="sg-select qc-perm-fstatus" :options="STATUS_OPTS" :value="selStatus || '账号状态'" @change="(v: string) => (selStatus = v)" />
        <div class="qc-perm-fkw">
          <input v-model="kwInput" class="sg-input" placeholder="成员姓名" @keyup.enter="search">
          <button v-if="kwInput" type="button" class="kb-clear" @click="clearKw">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <button type="button" class="sg-btn" @click="search">搜索</button>
        <button type="button" class="qc-perm-fclear" @click="clearFilter">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
          清除条件
        </button>
        <div class="qc-perm-acts">
          <button type="button" class="sg-btn primary" @click="openAdd">添加成员</button>
          <button type="button" class="sg-btn" :disabled="!checked.length" @click="bulkDelete">删除成员</button>
          <div class="qc-perm-bulkwrap">
            <button type="button" class="sg-btn" @click="bulkOpen = !bulkOpen">
              批量操作
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <template v-if="bulkOpen">
              <div class="qc-perm-bulkmask" @click="bulkOpen = false" />
              <div class="qc-perm-bulkmenu">
                <a @click="bulkFreeze('冻结')">批量冻结</a>
                <a @click="bulkFreeze('正常')">批量解冻</a>
              </div>
            </template>
          </div>
        </div>
      </div>

      <!-- 表格独立滚动区（与左侧部门树分开滚，页面整体不滚） -->
      <div class="qc-perm-tblwrap">
        <table class="qc-au-tbl qc-perm-memtbl">
          <thead>
            <tr>
              <th style="width: 40px"><input type="checkbox" :checked="allChecked" @change="toggleAll"></th>
              <th>成员</th>
              <th>部门</th>
              <th>岗位</th>
              <th>账号状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in rows" :key="m.id">
              <td><input type="checkbox" :checked="checked.includes(m.id)" @change="toggleOne(m.id)"></td>
              <td>
                <div class="qc-perm-mname">{{ m.name }}</div>
                <div class="qc-perm-msub">添加于 {{ m.addedAt }}</div>
              </td>
              <td class="qc-perm-deptcell">
                {{ deptPath(m.deptId) }}
                <span class="qc-perm-pencil" @click="openEditDept(m)">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" /></svg>
                </span>
              </td>
              <td>
                <span class="qc-perm-posttags">
                  <span v-for="pid in m.posts" :key="pid" class="qc-perm-posttag">{{ postName(pid) }}</span>
                </span>
              </td>
              <td>
                <span class="qc-perm-status" :class="m.status === '正常' ? 'ok' : 'fz'"><i />{{ m.status }}</span>
              </td>
              <td>
                <div class="qc-perm-rops">
                  <a @click="openEditPosts(m)">更改岗位</a>
                  <a @click="openEditDept(m)">变更部门</a>
                  <a @click="toggleFreeze(m)">{{ m.status === '正常' ? '冻结' : '解冻' }}</a>
                  <a class="danger" @click="removeMember(m)">删除</a>
                </div>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="6" class="qc-perm-empty">暂无匹配成员，可调整筛选条件或点「添加成员」加入</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="qc-perm-foot">共 {{ rows.length }} 人</div>
    </section>

    <!-- 添加成员 -->
    <template v-if="addOpen">
      <div class="drawer-mask" @click="addOpen = false" />
      <div class="drawer qc-au-dr">
        <div class="drawer-head">
          <div class="d-title">添加成员</div>
          <span class="x" @click="addOpen = false">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        </div>
        <div class="drawer-body">
          <div class="sg-field">
            <label>姓名<span class="qc-au-req">*</span></label>
            <input v-model="addForm.name" class="sg-input" placeholder="请输入成员姓名">
          </div>
          <div class="sg-field">
            <label>所属部门<span class="qc-au-req">*</span></label>
            <BubbleSelect class-name="sg-select" :options="DEPT_OPTS" :value="addForm.dept || '请选择部门'" @change="onAddDeptChange" />
          </div>
          <div class="sg-field">
            <label>岗位（可多选）<span class="qc-au-req">*</span></label>
            <MultiSelect class-name="sg-select" :value="addForm.posts" :options="addPostOpts" :disabled="!addForm.dept" :placeholder="addForm.dept ? '请选择岗位（可多选）' : '请先选择所属部门'" @change="(v: string[]) => (addForm.posts = v)" />
            <span class="qc-perm-hint">账号来自钉钉组织架构，一个成员可同时拥有多个岗位，权限取并集；岗位仅列所选部门下定的岗位（子部门继承上级）与全局岗位</span>
          </div>
        </div>
        <div class="drawer-foot">
          <button type="button" class="btn" @click="addOpen = false">取消</button>
          <button type="button" class="btn primary" @click="submitAdd">保存</button>
        </div>
      </div>
    </template>

    <!-- 更改岗位：居中弹窗，类型→岗位两级级联多选 -->
    <Modal
      v-if="editMode === 'posts' && editTarget" size="lg"
      :title="`更改岗位 · ${editTarget.name}`" sub="岗位仅列成员所在部门下定的岗位（含继承）与全局岗位，可跨类型多选"
      @close="closeEditPosts"
    >
      <div class="qc-perm-ppick">
        <div class="qc-perm-ptype">
          <div
            v-for="t in POST_TYPES" :key="t"
            class="qc-perm-ptyperow" :class="{ on: activeType === t }" @click="activeType = t"
          >
            <span class="qc-perm-tdot" :style="{ background: TYPE_COLOR[t] }" />
            <span class="qc-perm-tname">{{ t }}</span>
            <span v-if="selCountOfType(t)" class="qc-perm-tbadge">{{ selCountOfType(t) }}</span>
          </div>
        </div>
        <div class="qc-perm-plist">
          <label v-for="p in typePosts" :key="p.id" class="qc-perm-prow" :class="{ on: editPostIds.includes(p.id) }">
            <input type="checkbox" :checked="editPostIds.includes(p.id)" @change="togglePost(p.id)">
            <span class="qc-perm-pname">{{ p.name }}</span>
            <span v-if="p.level" class="qc-perm-plevel">{{ p.level }}</span>
            <span v-if="p.builtin" class="qc-perm-plevel">内置</span>
          </label>
          <div v-if="!typePosts.length" class="qc-perm-pempty">当前部门下无该类型岗位</div>
        </div>
      </div>
      <div class="qc-perm-psel">
        <span class="qc-perm-psellabel">已选择</span>
        <span v-if="editPostIds.length" class="qc-perm-pselchips">
          <span v-for="id in editPostIds" :key="id" class="qc-perm-posttag">
            {{ postName(id) }}
            <span class="qc-perm-tagx" @click="togglePost(id)">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </span>
          </span>
        </span>
        <span v-else class="qc-perm-pselnone">暂未选择岗位</span>
      </div>
      <template #foot>
        <button type="button" class="btn" @click="closeEditPosts">取消</button>
        <button type="button" class="btn primary" @click="submitEdit">保存</button>
      </template>
    </Modal>

    <!-- 变更部门：居中弹窗（左＝搜索/面包屑/部门列表钻取，右＝已选择） -->
    <Modal
      v-if="deptPicker && editTarget" size="lg"
      :title="`变更部门 · ${editTarget.name}`" sub="从组织架构中选择该成员的新所属部门"
      @close="closeDeptPicker"
    >
      <div class="qc-perm-dpicker">
        <div class="qc-perm-dpleft">
          <div class="qc-perm-dpsearch">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input v-model="deptPicker.kw" class="sg-input" placeholder="搜索部门">
            <button v-if="deptPicker.kw" type="button" class="kb-clear" @click="deptPicker.kw = ''">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>
          <div class="qc-perm-dpcrumb">
            <a @click="deptPicker.drill = []">通讯录</a>
            <template v-for="(c, i) in dpChain" :key="c.id">
              <span class="sep">&gt;</span>
              <a :class="{ cur: i === dpChain.length - 1 }" @click="deptPicker.drill = deptPicker.drill.slice(0, i + 1)">{{ c.name }}</a>
            </template>
          </div>
          <div class="qc-perm-dplist">
            <div
              v-for="d in dpList" :key="d.id"
              class="qc-perm-dprow" :class="{ on: deptPicker.selId === d.id }"
              @click="deptPicker.selId = d.id"
            >
              <span class="qc-perm-dpicon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 7h2M9 11h2M9 15h2M13 7h2M13 11h2M13 15h2" /></svg>
              </span>
              <span class="qc-perm-dpname">{{ d.name }}</span>
              <span v-if="deptPicker.kw.trim()" class="qc-perm-dppath">{{ deptPath(d.parentId) }}</span>
              <span class="qc-perm-dpcount">{{ countOf(d.id) }}人</span>
              <a
                v-if="hasKids(d.id)" class="qc-perm-dpdrill"
                @click.stop="deptPicker.kw = ''; deptPicker.drill = [...chainOf(d.id).map((x) => x.id)]"
              >下级</a>
            </div>
            <div v-if="!dpList.length" class="qc-perm-dpempty">{{ deptPicker.kw.trim() ? '未找到匹配部门' : '该部门下暂无下级部门' }}</div>
          </div>
        </div>
        <div class="qc-perm-dpright">
          <div class="qc-perm-dpselhead">已选择（{{ dpSel ? 1 : 0 }}/1）</div>
          <div v-if="dpSel" class="qc-perm-dpselcard">
            <span class="qc-perm-dpicon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 7h2M9 11h2M9 15h2M13 7h2M13 11h2M13 15h2" /></svg>
            </span>
            <span class="qc-perm-dpselname">{{ dpSel.name }}</span>
            <span class="qc-perm-dpselpath">{{ deptPath(dpSel.id) }}</span>
            <span class="qc-perm-dpselx" @click="deptPicker.selId = ''">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </span>
          </div>
          <div v-else class="qc-perm-dpselnone">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 7h18v13H3zM8 7V4h8v3" /></svg>
            <span>暂未选择部门</span>
          </div>
        </div>
      </div>
      <template #foot>
        <button type="button" class="btn" @click="closeDeptPicker">取消</button>
        <button type="button" class="btn primary" @click="submitDeptPicker">保存</button>
      </template>
    </Modal>

    <!-- 部门新建/重命名：单字段弹窗（sg-field＋红星，回车即存） -->
    <Modal v-if="deptModal" :title="deptModalTitle" @close="deptModal = null">
      <div class="sg-field">
        <label>部门名称<span class="qc-au-req">*</span></label>
        <input v-model="deptModal.name" class="sg-input" placeholder="请输入部门名称" @keyup.enter="submitDeptModal">
      </div>
      <template #foot>
        <button type="button" class="btn" @click="deptModal = null">取消</button>
        <button type="button" class="btn primary" @click="submitDeptModal">保存</button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
/* 定高：左右两栏各自内部滚动，页面整体不滚（100px = 顶栏60 + qc-main 上下 padding 40） */
.qc-perm-memlayout { display: flex; gap: 16px; align-items: stretch; flex: 1 1 auto; height: calc(100vh - 100px); min-height: 0; }

/* 左：部门树（拉到底部与右栏等高） */
.qc-perm-dtree { flex: none; width: 240px; padding: 12px; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; display: flex; flex-direction: column; }
.qc-perm-dadd { width: 100%; padding: 8px 12px; border: 0; border-radius: 8px; background: none; cursor: pointer; text-align: left; font-size: 13px; font-weight: 500; color: var(--color-primary); }
.qc-perm-dadd:hover { background: #eef4ff; }
.qc-perm-dall { margin-top: 12px; display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; border: 0; border-radius: 8px; background: none; cursor: pointer; text-align: left; font-size: 13px; color: var(--color-text-1); }
.qc-perm-dall:hover { background: #f5f7fa; }
.qc-perm-dall.on { background: #eef4ff; color: var(--color-primary); font-weight: 500; }
.qc-perm-dscroll { margin-top: 8px; flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; }
.qc-perm-dscroll::-webkit-scrollbar { display: none; }
.qc-perm-dnode { display: flex; align-items: center; gap: 2px; margin-bottom: 4px; padding-right: 8px; border-radius: 8px; }
/* 一级部门之间留出分组间距（首个除外），同级分支不再连成一片 */
.qc-perm-dnode.root { margin-top: 12px; }
.qc-perm-dscroll > .qc-perm-dnode.root:first-child { margin-top: 0; }
.qc-perm-dnode:hover { background: #f5f7fa; }
.qc-perm-dnode.on { background: #eef4ff; }
.qc-perm-dnodebtn { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; border: 0; background: none; padding: 9px 0; cursor: pointer; text-align: left; font-size: 13px; color: var(--color-text-1); }
.qc-perm-dnode.on .qc-perm-dnodebtn { color: var(--color-primary); font-weight: 500; }
.qc-perm-dname { flex: 1; min-width: 0; }
.qc-perm-dcount { flex: none; font-size: 12px; color: #8b92a1; }
.qc-perm-dmore { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border: 0; border-radius: 6px; background: none; padding: 0; color: #8b92a1; cursor: pointer; opacity: 0; }
.qc-perm-dnode:hover .qc-perm-dmore { opacity: 1; }
/* 收起/展开：无边框纯 icon，悬浮仅着灰；叶子节点用等宽占位保持名称对齐 */
.qc-perm-dcaret { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 0; border-radius: 4px; background: none; padding: 0; color: #8b92a1; cursor: pointer; }
.qc-perm-dcaret:hover { color: var(--color-text-2); background: #e8ebf1; }
.qc-perm-dcaret svg { transition: transform 0.15s; }
.qc-perm-dcaret.closed svg { transform: rotate(-90deg); }
.qc-perm-dcaretph { flex: none; width: 18px; }
.qc-perm-dmore:hover { color: var(--color-primary); background: #e8eefc; }
.qc-perm-dmenumask { position: fixed; inset: 0; z-index: 290; }
.qc-perm-dmenu { position: fixed; z-index: 291; min-width: 132px; padding: 6px; background: #fff; border: 1px solid #e8ebf1; border-radius: 10px; box-shadow: 0 10px 30px rgba(26, 34, 56, 0.12); }
.qc-perm-dmenu a { display: block; padding: 7px 10px; border-radius: 6px; font-size: 13px; color: var(--color-text-1); cursor: pointer; white-space: nowrap; }
.qc-perm-dmenu a:hover { background: #f5f7fa; }
.qc-perm-dmenu a.danger { color: #e5484d; }
.qc-perm-dmenu a.disabled { color: #b6bcc9; cursor: not-allowed; }
.qc-perm-dmenu a.disabled:hover { background: none; }

/* 右：成员主区 */
.qc-perm-memmain { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 14px 16px 16px; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; }
/* 表格独立滚动区（隐藏滚动条，保留滚动交互） */
.qc-perm-tblwrap { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; }
.qc-perm-tblwrap::-webkit-scrollbar { display: none; }
/* 内滚时表头吸顶，滚动中仍可见列名（全局 .qc-au-tbl 的 overflow:hidden 会吃掉 sticky，须放开） */
.qc-perm-tblwrap .qc-perm-memtbl { overflow: visible; }
.qc-perm-tblwrap thead th { position: sticky; top: 0; z-index: 1; }
.qc-perm-memtbl thead th:first-child { border-top-left-radius: 9px; }
.qc-perm-memtbl thead th:last-child { border-top-right-radius: 9px; }
.qc-perm-filter { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
.qc-perm-filter :deep(.qc-perm-fstatus) { width: 150px; }
.qc-perm-fkw { position: relative; width: 200px; }
.qc-perm-fkw .sg-input { width: 100%; padding-right: 30px; }
.qc-perm-fclear { display: inline-flex; align-items: center; gap: 5px; padding: 0 10px; height: 32px; border: 0; border-radius: 8px; background: none; cursor: pointer; font-size: 13px; color: var(--color-text-2); }
.qc-perm-fclear:hover { color: var(--color-primary); background: #f5f7fa; }
.qc-perm-acts { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.qc-perm-foot { margin-top: 10px; padding-top: 10px; border-top: 1px solid #f2f4f8; font-size: 12px; color: #8b92a1; }

.qc-perm-bulkwrap { position: relative; }
.qc-perm-bulkwrap .sg-btn { display: inline-flex; align-items: center; gap: 5px; }
.qc-perm-bulkmask { position: fixed; inset: 0; z-index: 40; }
.qc-perm-bulkmenu { position: absolute; top: calc(100% + 6px); right: 0; z-index: 41; min-width: 120px; padding: 6px; background: #fff; border: 1px solid #e8ebf1; border-radius: 10px; box-shadow: 0 10px 30px rgba(26, 34, 56, 0.12); }
.qc-perm-bulkmenu a { display: block; padding: 7px 10px; border-radius: 6px; font-size: 13px; color: var(--color-text-1); cursor: pointer; }
.qc-perm-bulkmenu a:hover { background: #f5f7fa; color: var(--color-primary); }

.qc-perm-memtbl { table-layout: fixed; }
/* 列表一律顶部对齐（红线）：多行成员/竖排操作与首行齐顶 */
.qc-perm-memtbl.qc-au-tbl td { vertical-align: top; }
.qc-perm-memtbl input[type="checkbox"] { width: 15px; height: 15px; accent-color: var(--color-primary); cursor: pointer; vertical-align: middle; }
.qc-perm-mname { font-size: 13px; font-weight: 500; color: var(--color-text-1); }
.qc-perm-msub { margin-top: 3px; font-size: 12px; color: #8b92a1; }
.qc-perm-deptcell { color: var(--color-text-2); }
.qc-perm-pencil { display: inline-flex; margin-left: 6px; color: #b6bcc9; cursor: pointer; vertical-align: middle; }
.qc-perm-pencil:hover { color: var(--color-primary); }
.qc-perm-posttags { display: flex; flex-wrap: wrap; gap: 6px; }
.qc-perm-posttag { font-size: 12px; font-weight: 500; color: var(--color-primary); background: #eef4ff; border-radius: 6px; padding: 2px 8px; }
.qc-perm-status { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
.qc-perm-status i { width: 7px; height: 7px; border-radius: 50%; }
.qc-perm-status.ok i { background: #1f9d55; }
.qc-perm-status.fz i { background: #e5484d; }
.qc-perm-rops { display: flex; flex-direction: column; gap: 4px; }
.qc-perm-rops a { font-size: 12px; color: var(--color-primary); cursor: pointer; white-space: nowrap; }
.qc-perm-rops a:hover { text-decoration: underline; }
.qc-perm-rops a.danger { color: #e5484d; }
.qc-perm-empty { padding: 28px 0; text-align: center; color: #8b92a1; font-size: 13px; }
.qc-perm-hint { display: block; font-size: 12px; color: #8b92a1; margin-top: 6px; }

/* 变更部门弹窗（参考「分配成员」双栏结构） */
.qc-perm-dpicker { display: flex; gap: 16px; height: 440px; }
.qc-perm-dpleft { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.qc-perm-dpsearch { position: relative; display: flex; align-items: center; gap: 6px; border: 1px solid #e8ebf1; border-radius: 8px; padding: 0 30px 0 10px; background: #fbfcfe; color: #8b92a1; }
.qc-perm-dpsearch .sg-input { flex: 1; min-width: 0; height: 34px; border: 0; background: none; box-shadow: none; padding: 0; }
.qc-perm-dpsearch .kb-clear { right: 8px; }
.qc-perm-dpcrumb { display: flex; align-items: center; gap: 6px; margin: 10px 0 6px; font-size: 12px; color: #8b92a1; flex-wrap: wrap; }
.qc-perm-dpcrumb a { color: var(--color-primary); cursor: pointer; }
.qc-perm-dpcrumb a:hover { text-decoration: underline; }
.qc-perm-dpcrumb a.cur { color: var(--color-text-1); cursor: default; }
.qc-perm-dpcrumb a.cur:hover { text-decoration: none; }
.qc-perm-dpcrumb .sep { color: #b6bcc9; }
.qc-perm-dplist { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; border: 1px solid #eef1f6; border-radius: 10px; }
.qc-perm-dplist::-webkit-scrollbar { display: none; }
.qc-perm-dprow { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #f2f4f8; cursor: pointer; }
.qc-perm-dprow:last-child { border-bottom: 0; }
.qc-perm-dprow:hover { background: #f5f7fa; }
.qc-perm-dprow.on { background: #eef4ff; }
.qc-perm-dprow.on .qc-perm-dpname { color: var(--color-primary); font-weight: 500; }
.qc-perm-dpicon { flex: none; display: inline-flex; color: #8b92a1; }
.qc-perm-dprow.on .qc-perm-dpicon { color: var(--color-primary); }
.qc-perm-dpname { flex: none; max-width: 46%; font-size: 13px; color: var(--color-text-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qc-perm-dppath { flex: 1; min-width: 0; font-size: 12px; color: #8b92a1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qc-perm-dpcount { margin-left: auto; flex: none; font-size: 12px; color: #8b92a1; }
.qc-perm-dpdrill { flex: none; font-size: 12px; color: var(--color-primary); cursor: pointer; }
.qc-perm-dpdrill:hover { text-decoration: underline; }
.qc-perm-dpempty { padding: 28px 0; text-align: center; font-size: 12px; color: #8b92a1; }
.qc-perm-dpright { flex: none; width: 240px; border: 1px solid #eef1f6; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; }
.qc-perm-dpselhead { font-size: 13px; font-weight: 500; color: var(--color-text-1); margin-bottom: 10px; }
.qc-perm-dpselcard { display: flex; align-items: center; gap: 8px; background: #eef4ff; border-radius: 8px; padding: 8px 10px; }
.qc-perm-dpselcard .qc-perm-dpicon { color: var(--color-primary); }
.qc-perm-dpselname { flex: none; font-size: 13px; font-weight: 500; color: var(--color-primary); }
.qc-perm-dpselpath { flex: 1; min-width: 0; font-size: 12px; color: #8b92a1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qc-perm-dpselx { flex: none; display: inline-flex; color: #8b92a1; cursor: pointer; }
.qc-perm-dpselx:hover { color: #e5484d; }
.qc-perm-dpselnone { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: #b6bcc9; font-size: 12px; }

/* 更改岗位弹窗：类型→岗位两级级联 */
.qc-perm-ppick { display: flex; gap: 12px; height: 320px; }
.qc-perm-ptype { flex: none; width: 150px; padding: 6px; border: 1px solid #eef1f6; border-radius: 10px; display: flex; flex-direction: column; gap: 2px; }
.qc-perm-ptyperow { display: flex; align-items: center; gap: 8px; padding: 9px 10px; border-radius: 8px; cursor: pointer; font-size: 13px; color: var(--color-text-1); }
.qc-perm-ptyperow:hover { background: #f5f7fa; }
.qc-perm-ptyperow.on { background: #eef4ff; color: var(--color-primary); font-weight: 500; }
.qc-perm-tdot { flex: none; width: 7px; height: 7px; border-radius: 50%; }
.qc-perm-tname { flex: 1; }
.qc-perm-tbadge { flex: none; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: var(--color-primary); color: #fff; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; }
.qc-perm-plist { flex: 1; min-width: 0; overflow-y: auto; scrollbar-width: none; border: 1px solid #eef1f6; border-radius: 10px; }
.qc-perm-plist::-webkit-scrollbar { display: none; }
.qc-perm-prow { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #f2f4f8; cursor: pointer; }
.qc-perm-prow:last-child { border-bottom: 0; }
.qc-perm-prow:hover { background: #f5f7fa; }
.qc-perm-prow.on { background: #eef4ff; }
.qc-perm-prow input[type="checkbox"] { width: 15px; height: 15px; accent-color: var(--color-primary); cursor: pointer; }
.qc-perm-pname { font-size: 13px; color: var(--color-text-1); }
.qc-perm-prow.on .qc-perm-pname { color: var(--color-primary); font-weight: 500; }
.qc-perm-pempty { padding: 28px 0; text-align: center; font-size: 12px; color: #8b92a1; }
.qc-perm-plevel { font-size: 11px; color: #8b92a1; background: #f2f4f8; border-radius: 5px; padding: 1px 6px; }
.qc-perm-psel { display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; }
.qc-perm-psellabel { flex: none; padding-top: 3px; font-size: 13px; color: var(--color-text-2); }
.qc-perm-pselchips { display: flex; flex-wrap: wrap; gap: 6px; }
.qc-perm-pselchips .qc-perm-posttag { display: inline-flex; align-items: center; }
.qc-perm-tagx { display: inline-flex; margin-left: 6px; color: #7d97d9; cursor: pointer; }
.qc-perm-tagx:hover { color: #e5484d; }
.qc-perm-pselnone { padding-top: 4px; font-size: 12px; color: #b6bcc9; }
</style>
