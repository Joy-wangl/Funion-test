<script setup lang="ts">
/* 成员管理v2（设置·权限管理）：部门树 + 成员列表 + 岗位，口径对齐真实 app 成员管理v2。
   部门树即责任部门唯一数据源；部门/成员/岗位同一套数据；岗位=一级部门下真实岗位。
   原型为内存 mock：不写接口，交互与真实 app 同构。 */
import { computed, ref } from 'vue';
import { pushToast } from '../../components/toast';
import BubbleSelect from '../../components/BubbleSelect.vue';
import Modal from '../../components/Modal.vue';
import {
  v2Depts as depts, v2Members as members, v2Posts as posts,
  v2OpsGroups, v2Grants, V2_PLATS, V2_OPS_ROLES, V2_ORG_INDEX, v2OrgDeptPath, v2OrgNodeId,
  type V2Dept, type V2Member, type V2Post, type V2OpsBind, type V2OpsGroup, type V2OpsRole,
} from './permV2Data';
import OrgPickPanel from './OrgPickPanel.vue';

const roleNameOf = (id: number) => posts.value.find((p) => p.id === id)?.name ?? String(id);

/* ---------- 部门树 ---------- */
const selectedDeptId = ref<number | null>(depts.value[0].id);
const expanded = ref<Set<number>>(new Set());
const childrenOf = (id: number) => depts.value.filter((d) => d.parentId === id);
const deptById = (id: number) => depts.value.find((d) => d.id === id);
const subtreeIds = (id: number): number[] => [id, ...childrenOf(id).flatMap((c) => subtreeIds(c.id))];
/* 删除岗位是软删（status=0），候选只认 status=1；按部门子树取岗位（岗位-部门关系） */
const postsOfDeptTree = (deptId: number) => {
  const ids = new Set(subtreeIds(deptId));
  return posts.value.filter((p) => ids.has(p.deptId) && p.status === 1);
};
const deptCount = (id: number) => {
  const ids = subtreeIds(id);
  return members.value.filter((m) => m.deptIds.some((d) => ids.includes(d))).length;
};
const deptPath = (id: number) => {
  const segs: string[] = [];
  let cur = deptById(id);
  while (cur) { segs.unshift(cur.name); cur = cur.parentId ? deptById(cur.parentId) : undefined; }
  return segs.join(' / ');
};
const deptKw = ref('');
const treeRows = computed(() => {
  const kw = deptKw.value.trim();
  const keep = new Set<number>();
  if (kw) {
    const hitDeptIds = new Set<number>();
    for (const m of members.value) if (m.name.includes(kw)) for (const id of m.deptIds) hitDeptIds.add(id);
    for (const d of depts.value) {
      if (!d.name.includes(kw) && !hitDeptIds.has(d.id)) continue;
      let cur: V2Dept | undefined = d;
      while (cur) { keep.add(cur.id); const pid: number = cur.parentId; cur = pid ? deptById(pid) : undefined; }
    }
  }
  const out: { dept: V2Dept; depth: number }[] = [];
  const walk = (parentId: number, depth: number) => {
    for (const d of childrenOf(parentId)) {
      if (kw && !keep.has(d.id)) continue;
      out.push({ dept: d, depth });
      if (kw || expanded.value.has(d.id)) walk(d.id, depth + 1);
    }
  };
  walk(0, 0);
  return out;
});
const pickDept = (id: number) => { selectedDeptId.value = id; selected.value = new Set(); };
const toggleExpand = (id: number) => {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id); else next.add(id);
  expanded.value = next;
};

/* ---------- 通用确认弹窗 ---------- */
const confirmBox = ref<{ title: string; msg: string; okText: string; danger?: boolean; onOk: () => void } | null>(null);
const askConfirm = (title: string, msg: string, okText: string, onOk: () => void, danger = false) => {
  confirmBox.value = { title, msg, okText, onOk, danger };
};
const runConfirm = () => { const c = confirmBox.value; if (!c) return; confirmBox.value = null; c.onOk(); };

/* ---------- 部门 ⋯ 菜单 / 部门表单 ---------- */
const deptMenu = ref<{ dept: V2Dept; top: number; left: number } | null>(null);
const openDeptMenu = (dept: V2Dept, e: MouseEvent) => {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  deptMenu.value = { dept, top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 150) };
};
const deptForm = ref<{ mode: 'create' | 'sub' | 'rename'; parent: V2Dept | null; target: V2Dept | null; name: string } | null>(null);
const deptFormTitle = computed(() => {
  const f = deptForm.value;
  if (!f) return '';
  if (f.mode === 'rename') return '重命名部门';
  if (f.mode === 'sub') return `添加下级部门 · ${f.parent?.name}`;
  return '新建部门';
});
const openDeptForm = (mode: 'create' | 'sub' | 'rename', dept: V2Dept | null) => {
  deptMenu.value = null;
  deptForm.value = { mode, parent: mode === 'sub' ? dept : null, target: mode === 'rename' ? dept : null, name: mode === 'rename' ? dept!.name : '' };
};
const saveDept = () => {
  const f = deptForm.value;
  if (!f) return;
  const name = f.name.trim();
  if (!name) return void pushToast('请输入部门名称', 'warning');
  if (name.length > 20) return void pushToast('部门名称最长 20 字', 'warning');
  if (depts.value.some((d) => d.name === name && d.id !== f.target?.id)) return void pushToast('部门名称已存在，不允许重复', 'warning');
  const title = f.mode === 'rename' ? '重命名部门' : f.mode === 'sub' ? '添加下级部门' : '新建部门';
  const msg = f.mode === 'rename' ? `确定将「${f.target!.name}」重命名为「${name}」？` : f.mode === 'sub' ? `确定在「${f.parent!.name}」下新建部门「${name}」？` : `确定新建部门「${name}」？`;
  askConfirm(title, msg, '确定', () => {
    if (f.mode === 'rename') {
      f.target!.name = name;
      pushToast('已重命名部门');
    } else {
      const id = Math.max(0, ...depts.value.map((d) => d.id)) + 1;
      depts.value.push({ id, parentId: f.parent ? f.parent.id : 0, name });
      if (f.parent) {
        const next = new Set(expanded.value);
        next.add(f.parent.id);
        expanded.value = next;
        selectedDeptId.value = id;
      }
      pushToast('已新建部门');
    }
    deptForm.value = null;
  });
};
const deleteDept = (dept: V2Dept) => {
  deptMenu.value = null;
  if (deptCount(dept.id) > 0) return void pushToast('该部门（含下级）仍有成员，不可删除', 'warning');
  askConfirm('删除部门', `确定删除部门「${dept.name}」？`, '删除', () => {
    const ids = new Set(subtreeIds(dept.id));
    depts.value = depts.value.filter((d) => !ids.has(d.id));
    if (selectedDeptId.value != null && ids.has(selectedDeptId.value)) selectedDeptId.value = depts.value[0]?.id ?? null;
    pushToast('已删除部门');
  }, true);
};

/* ---------- 成员表 ---------- */
const rows = computed(() => {
  const kw = deptKw.value.trim();
  if (kw) {
    const hits = members.value.filter((m) => m.name.includes(kw));
    if (hits.length) return hits;
  }
  if (viewMode.value === 'ops') {
    const gid = selectedGroupId.value;
    return gid == null ? [] : members.value.filter((m) => m.ops.some((b) => b.groupId === gid));
  }
  const ids = selectedDeptId.value == null ? null : subtreeIds(selectedDeptId.value);
  return members.value.filter((m) => !ids || m.deptIds.some((d) => ids.includes(d)));
});
const selected = ref<Set<number>>(new Set());
const allChecked = computed(() => rows.value.length > 0 && rows.value.every((r) => selected.value.has(r.id)));
const someChecked = computed(() => rows.value.some((r) => selected.value.has(r.id)) && !allChecked.value);
const toggleAll = () => { selected.value = allChecked.value ? new Set() : new Set(rows.value.map((r) => r.id)); };
const toggleOne = (id: number) => {
  const next = new Set(selected.value);
  if (next.has(id)) next.delete(id); else next.add(id);
  selected.value = next;
};
const deptNameOf = (m: V2Member) => m.deptIds.map((id) => deptById(id)?.name).filter((n): n is string => !!n).join('、') || '—';

const removeMembers = (ids: number[], label: string) => {
  const kw = deptKw.value.trim();
  const searchMode = !!kw && members.value.some((m) => m.name.includes(kw));
  const viewIds = selectedDeptId.value == null ? null : subtreeIds(selectedDeptId.value);
  const targetsOf = (m: V2Member) => {
    const inView = viewIds ? m.deptIds.filter((d) => viewIds.includes(d)) : [];
    return searchMode || !inView.length ? m.deptIds : inView;
  };
  const picked = ids.map((id) => members.value.find((x) => x.id === id)).filter((m): m is V2Member => !!m);
  if (!picked.length) return;
  for (const m of picked) {
    const lead = m.ops.find((o) => o.role === '运营组长');
    if (lead && opsGroupHasSubs(lead.groupId, m.id)) return void pushToast('当前成员为组长，运营归属下仍有专员或助理，不可删除', 'warning');
  }
  const scopeOf = (m: V2Member) => targetsOf(m).map((d) => deptById(d)?.name).filter((n): n is string => !!n).join('、');
  const msg = picked.length === 1
    ? `确定将「${picked[0].name}」从「${scopeOf(picked[0])}」中删除？被移除部门下的岗位权限将一并收回；若移除后不再属于任何部门，将收回其全部角色权限。`
    : `确定删除已选 ${picked.length} 名成员？仅移除当前视图下的部门关系，被移除部门下的岗位权限将一并收回；若某成员因此不再属于任何部门，将收回其全部角色权限。`;
  askConfirm('删除成员', msg, '删除', () => {
    for (const m of picked) {
      const drop = new Set(targetsOf(m));
      m.deptIds = m.deptIds.filter((d) => !drop.has(d));
      if (!m.deptIds.length) m.roleIds = [];
    }
    members.value = members.value.filter((m) => m.deptIds.length);
    selected.value = new Set();
    pushToast(label);
  }, true);
};
const deleteSelected = () => { if (selected.value.size) removeMembers([...selected.value], `已删除 ${selected.value.size} 人`); };
const deleteRow = (m: V2Member) => removeMembers([m.id], `已删除 ${m.name}`);

/* ---------- 分配成员（三步：选择成员 → 分配部门与岗位 → 运营归属按人配置） ----------
   通讯录索引/钻取面板见 permV2Data 与 OrgPickPanel */

const AM_MAX = 500;
const amOpen = ref(false);
const amStep = ref<1 | 2 | 3>(1);
const amStepsTotal = computed(() => (canConfigOps.value ? 3 : 2));
const amSub = computed(() => `步骤 ${amStep.value}/${amStepsTotal.value} · ${['选择成员', '分配部门与岗位', '运营归属'][amStep.value - 1]}`);
const amPrev = () => { amStep.value = (amStep.value - 1) as 1 | 2 | 3; };
const amSelected = ref<Set<string>>(new Set());
const amDeptIds = ref<number[]>([]);
const amPosts = ref<number[]>([]);
/* 运营归属放到第三步、按成员逐个配置：每人一份草稿行，保存时只写草稿有改动的成员 */
const amOpsDrafts = ref<Record<number, V2OpsBind[]>>({});
const amOpsOrig = ref<Record<number, V2OpsBind[]>>({});
const amOpsMid = ref<number | null>(null);
const amNameOf = (mid: number) => V2_ORG_INDEX.get(v2OrgNodeId(mid))?.name ?? '';
const amDraftsOf = (mid: number | null) => (mid == null ? [] : amOpsDrafts.value[mid] ?? []);
/* 禁选前置口径同归属弹窗：组长占用 = 未选成员实数据 或 其它已选成员的草稿；专员/助理需组内已有组长（实数据或草稿） */
const amLiveLeader = (gid: number) => members.value.some((x) => !amExcludeIds.value.includes(x.id) && x.ops.some((ob) => ob.groupId === gid && ob.role === '运营组长'));
const amLeaderHeld = (gid: number, mid: number) => amLiveLeader(gid)
  || Object.entries(amOpsDrafts.value).some(([k, rows]) => Number(k) !== mid && rows.some((r) => r.groupId === gid && r.role === '运营组长'));
const amLeaderExists = (gid: number) => amLiveLeader(gid)
  || Object.values(amOpsDrafts.value).some((rows) => rows.some((r) => r.groupId === gid && r.role === '运营组长'));
const amRoleFit = (gid: number, role: V2OpsRole, mid: number) => {
  if (!gid) return true;
  return role === '运营组长' ? !amLeaderHeld(gid, mid) : amLeaderExists(gid);
};
const opsMembersOfGroup = (gid: number, want: V2OpsRole[], exclude?: number | number[]) => {
  const skip = new Set(exclude == null ? [] : Array.isArray(exclude) ? exclude : [exclude]);
  const out: { value: string; label: string }[] = [];
  for (const m of members.value) {
    if (skip.has(m.id)) continue;
    const ob = m.ops.find((o) => o.groupId === gid && want.includes(o.role));
    if (ob) out.push({ value: String(m.id), label: `${m.name}（${ob.role === '运营组长' ? '组长' : '专员'}）` });
  }
  return out;
};
const specsOfGroup = (gid: number, exclude?: number | number[]) => {
  const skip = new Set(exclude == null ? [] : Array.isArray(exclude) ? exclude : [exclude]);
  return members.value
    .filter((m) => !skip.has(m.id) && m.ops.some((o) => o.groupId === gid && o.role === '运营专员'))
    .map((m) => ({ value: String(m.id), label: m.name }));
};
const amExcludeIds = computed(() => amSelectedNodes.value.map((n) => Number(n.id.slice(1))));
const amPlatOptionsOf = (mid: number, b: V2OpsBind) => {
  const used = new Set(amDraftsOf(mid).filter((x) => x !== b).map((x) => x.plat));
  return V2_PLATS.filter((p) => p === b.plat || !used.has(p)).map((p) => ({ value: p, label: p, disabled: p !== b.plat && !v2OpsGroups.value.some((g) => g.plat === p && amRoleFit(g.id, b.role, mid)) }));
};
const amGroupOptionsOf = (mid: number, b: V2OpsBind) => v2OpsGroups.value.filter((g) => g.plat === b.plat)
  .map((g) => ({ value: String(g.id), label: g.name, disabled: g.id !== b.groupId && !amRoleFit(g.id, b.role, mid) }));
const amRoleOptionsOf = (mid: number, b: V2OpsBind) => V2_OPS_ROLES.map((r) => ({
  value: r,
  label: r,
  disabled: r === '运营组长' ? amLeaderHeld(b.groupId, mid) && b.role !== '运营组长' : r !== b.role && !amRoleFit(b.groupId, r, mid),
}));
/* 上级候选 = 未选成员实数据 + 其它已选成员草稿（同批新人组长/专员可直接被挂靠） */
const amLeaderOptionsOf = (mid: number, b: V2OpsBind) => [
  ...opsMembersOfGroup(b.groupId, ['运营组长'], amExcludeIds.value),
  ...Object.entries(amOpsDrafts.value)
    .filter(([k, rows]) => Number(k) !== mid && rows.some((r) => r.groupId === b.groupId && r.role === '运营组长'))
    .map(([k]) => ({ value: k, label: `${amNameOf(Number(k))}（组长）` })),
];
/* 助理上级可为空：空 = 直挂组长 */
const amSpecOptionsOf = (mid: number, b: V2OpsBind) => [
  { value: '', label: '直挂组长' },
  ...specsOfGroup(b.groupId, amExcludeIds.value),
  ...Object.entries(amOpsDrafts.value)
    .filter(([k, rows]) => Number(k) !== mid && rows.some((r) => r.groupId === b.groupId && r.role === '运营专员'))
    .map(([k]) => ({ value: k, label: amNameOf(Number(k)) })),
];
const amFixSup = (mid: number, b: V2OpsBind) => {
  if (b.role === '运营组长') { b.superiorId = null; return; }
  if (b.role === '运营专员') {
    const opts = amLeaderOptionsOf(mid, b);
    if (!opts.some((o) => Number(o.value) === b.superiorId)) b.superiorId = opts.length ? Number(opts[0].value) : null;
    return;
  }
  if (b.superiorId && !amSpecOptionsOf(mid, b).some((s) => s.value && Number(s.value) === b.superiorId)) b.superiorId = null;
};
const amSetPlat = (mid: number, b: V2OpsBind, plat: string) => {
  b.plat = plat;
  const g = v2OpsGroups.value.find((x) => x.id === b.groupId && x.plat === plat)
    ?? v2OpsGroups.value.find((x) => x.plat === plat && amRoleFit(x.id, b.role, mid))
    ?? v2OpsGroups.value.find((x) => x.plat === plat);
  b.groupId = g?.id ?? 0;
  amFixSup(mid, b);
};
const amSetGroup = (mid: number, b: V2OpsBind, gid: string) => { b.groupId = Number(gid); amFixSup(mid, b); };
const amSetRole = (mid: number, b: V2OpsBind, role: V2OpsRole) => { b.role = role; amFixSup(mid, b); };
const amAddOpsRow = (mid: number | null) => {
  if (mid == null) return;
  if (!amOpsDrafts.value[mid]) amOpsDrafts.value[mid] = [];
  const rows = amOpsDrafts.value[mid];
  const plat = V2_PLATS.find((p) => !rows.some((x) => x.plat === p));
  if (!plat) return;
  const groups = v2OpsGroups.value.filter((g) => g.plat === plat);
  const specGroup = groups.find((g) => amRoleFit(g.id, '运营专员', mid));
  const row: V2OpsBind = specGroup
    ? { plat, groupId: specGroup.id, role: '运营专员', superiorId: null }
    : { plat, groupId: groups[0]?.id ?? 0, role: '运营组长', superiorId: null };
  amFixSup(mid, row);
  rows.push(row);
};
const amRemoveOpsRow = (mid: number, i: number) => { (amOpsDrafts.value[mid] ?? []).splice(i, 1); };

const amSelectedNodes = computed(() => [...amSelected.value].map((id) => V2_ORG_INDEX.get(id)!).filter(Boolean));
const amApply = (ids: string[], on: boolean) => {
  const next = new Set(amSelected.value);
  if (on) {
    const add = ids.filter((i) => !next.has(i));
    if (next.size + add.length > AM_MAX) return void pushToast(`选择超过限制，最多选择 ${AM_MAX} 人`, 'warning');
    add.forEach((i) => next.add(i));
  } else ids.forEach((i) => next.delete(i));
  amSelected.value = next;
};
const amToggleOne = (id: string) => amApply([id], !amSelected.value.has(id));
const amRemove = (id: string) => {
  const next = new Set(amSelected.value);
  next.delete(id);
  amSelected.value = next;
  const mid = Number(id.slice(1));
  delete amOpsDrafts.value[mid];
  delete amOpsOrig.value[mid];
  if (amOpsMid.value === mid) amOpsMid.value = null;
};
const amClearAll = () => { amSelected.value = new Set(); amOpsDrafts.value = {}; amOpsOrig.value = {}; amOpsMid.value = null; };
const addDeptOptions = computed(() => depts.value.map((d) => ({ value: d.id, label: d.parentId ? deptPath(d.id) : d.name })));
const amPostOptions = computed(() => {
  const seen = new Set<number>();
  const out: V2Post[] = [];
  for (const id of amDeptIds.value) for (const p of postsOfDeptTree(id)) if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
  return out;
});
const openAdd = () => {
  amStep.value = 1;
  amSelected.value = new Set();
  amDeptIds.value = [];
  amPosts.value = [];
  amOpsDrafts.value = {};
  amOpsOrig.value = {};
  amOpsMid.value = null;
  amOpen.value = true;
};
const amNext = () => {
  if (amStep.value === 1) {
    if (!amSelected.value.size) return void pushToast('请至少选择一名成员', 'warning');
    if (!amDeptIds.value.length && selectedDeptId.value != null) amDeptIds.value = [selectedDeptId.value];
    /* 草稿初始化：已有成员代入现有归属，往返上一步不丢已编辑内容 */
    const drafts: Record<number, V2OpsBind[]> = {};
    const orig: Record<number, V2OpsBind[]> = {};
    for (const n of amSelectedNodes.value) {
      const id = Number(n.id.slice(1));
      const ops = members.value.find((x) => x.id === id)?.ops ?? [];
      drafts[id] = amOpsDrafts.value[id] ?? ops.map((b) => ({ ...b }));
      orig[id] = amOpsOrig.value[id] ?? ops.map((b) => ({ ...b }));
    }
    amOpsDrafts.value = drafts;
    amOpsOrig.value = orig;
    if (amOpsMid.value == null || !(amOpsMid.value in drafts)) amOpsMid.value = Number(amSelectedNodes.value[0].id.slice(1));
    amStep.value = 2;
    return;
  }
  amStep.value = 3;
};
const amToggleDept = (id: number) => {
  amDeptIds.value = amDeptIds.value.includes(id) ? amDeptIds.value.filter((d) => d !== id) : [...amDeptIds.value, id];
  const ids = new Set(amPostOptions.value.map((p) => p.id));
  amPosts.value = amPosts.value.filter((pid) => ids.has(pid));
};
const amTogglePost = (id: number) => {
  amPosts.value = amPosts.value.includes(id) ? amPosts.value.filter((p) => p !== id) : [...amPosts.value, id];
};
const amOpsChanged = (mid: number) => {
  const t = amOpsDrafts.value[mid] ?? [];
  const o = amOpsOrig.value[mid] ?? [];
  return t.length !== o.length || t.some((b, i) => { const x = o[i]; return !x || b.plat !== x.plat || b.groupId !== x.groupId || b.role !== x.role || b.superiorId !== x.superiorId; });
};
const amConfirm = () => {
  if (!amDeptIds.value.length) return void pushToast('请选择部门', 'warning');
  if (!amPosts.value.length) return void pushToast('请选择岗位', 'warning');
  const picked = amSelectedNodes.value;
  if (!picked.length) return void pushToast('请至少选择一名成员', 'warning');
  /* 草稿未改动 = 沿用既有挂靠，不覆盖、不重复校验；改动的按归属弹窗同口径校验 */
  if (canConfigOps.value) {
    for (const n of picked) {
      const mid = Number(n.id.slice(1));
      if (!amOpsChanged(mid)) continue;
      const rows = amOpsDrafts.value[mid] ?? [];
      if (new Set(rows.map((x) => x.plat)).size !== rows.length) return void pushToast(`「${n.name}」同一平台仅可挂靠一个运营组`, 'warning');
      for (const b of rows) {
        if (!b.groupId) return void pushToast(`「${n.name}」请选择运营组`, 'warning');
        if (b.role === '运营组长' && amLeaderHeld(b.groupId, mid)) return void pushToast(`「${opsGroupNameOf(b.groupId)}」已有组长`, 'warning');
        if (b.role === '运营专员' && !b.superiorId) return void pushToast(`「${n.name}」请选择挂靠组长`, 'warning');
      }
      const leaders = rows.filter((x) => x.role === '运营组长');
      if (new Set(leaders.map((x) => x.groupId)).size !== leaders.length) return void pushToast(`「${n.name}」同一运营组只能有一名组长`, 'warning');
    }
  }
  const deptNames = amDeptIds.value.map((d) => deptById(d)?.name).filter((n): n is string => !!n).join('、');
  askConfirm('添加成员', `确定将 ${picked.length} 名成员添加到「${deptNames}」？`, '确定', () => {
    const now = new Date();
    const pad = (v: number) => String(v).padStart(2, '0');
    const addedAt = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    for (const n of picked) {
      const id = Number(n.id.slice(1));
      let m = members.value.find((x) => x.id === id);
      if (!m) {
        m = { id, name: n.name, deptIds: [], orgPath: v2OrgDeptPath(n).replace(/-/g, '/'), roleIds: [], addedBy: '王龙', addedAt, ops: [] };
        members.value.push(m);
      }
      m.deptIds = Array.from(new Set([...m.deptIds, ...amDeptIds.value]));
      m.roleIds = Array.from(new Set([...m.roleIds, ...amPosts.value]));
      if (canConfigOps.value && amOpsChanged(id)) m.ops = (amOpsDrafts.value[id] ?? []).map((b) => ({ ...b }));
    }
    amOpen.value = false;
    pushToast(`已添加 ${picked.length} 名成员`);
  });
};

/* ---------- 更改岗位弹窗（成员所在一级部门的岗位并集） ---------- */
const postModal = ref<{ member: V2Member; picked: number[] } | null>(null);
const postModalList = computed(() => {
  if (!postModal.value) return [];
  const seen = new Set<number>();
  const out: V2Post[] = [];
  for (const id of postModal.value.member.deptIds) for (const p of postsOfDeptTree(id)) if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
  return out;
});
/* 其他部门与历史无部门岗位仍留在已选择里但不可取消：覆盖式保存不能把未展示的绑定清掉 */
const inOwnDept = (id: number) => postModalList.value.some((p) => p.id === id);
const openPostModal = (m: V2Member) => { postModal.value = { member: m, picked: [...m.roleIds] }; };
const togglePick = (id: number) => {
  const pm = postModal.value!;
  pm.picked = pm.picked.includes(id) ? pm.picked.filter((p) => p !== id) : [...pm.picked, id];
};
const savePosts = () => {
  const pm = postModal.value!;
  if (!pm.picked.length) return void pushToast('请至少选择一个岗位', 'warning');
  askConfirm('更改岗位', `确定保存「${pm.member.name}」的岗位调整？`, '保存', () => {
    pm.member.roleIds = [...pm.picked];
    postModal.value = null;
    pushToast('已更改岗位');
  });
};

/* ---------- 运营归属（运营组融合进成员管理：运营汇报维度，独立于部门/岗位） ---------- */
/* 配置能力闸：mock 登录人=王龙，其岗位权限含「运营组管理」才可见运营归属配置 */
const CURRENT_MEMBER_ID = 14;
const opsGrantActs = computed(() => {
  const acts = new Set<string>();
  const m = members.value.find((x) => x.id === CURRENT_MEMBER_ID);
  if (!m) return acts;
  for (const pid of m.roleIds) {
    for (const g of (v2Grants.value[pid] ?? [])) {
      if (g.access && g.code === 'perm-setting/运营组管理') g.actions.forEach((a) => acts.add(a));
    }
  }
  return acts;
});
const canConfigOps = computed(() => opsGrantActs.value.has('配置运营归属'));
const canManageOpsGroups = computed(() => opsGrantActs.value.has('管理运营组'));
const canTransferOps = computed(() => opsGrantActs.value.has('转交运营归属'));
const viewMode = ref<'dept' | 'ops'>('dept');
const opsGroupNameOf = (id: number) => v2OpsGroups.value.find((g) => g.id === id)?.name ?? String(id);
const opsLabelOf = (b: V2OpsBind) => `${b.plat}·${opsGroupNameOf(b.groupId)}·${b.role.replace('运营', '')}`;
const opsRoleShortOf = (b: V2OpsBind) => b.role.replace('运营', '');
const opsTagToneOf = (b: V2OpsBind) => (b.role === '运营组长' ? 'lead' : b.role === '运营专员' ? 'spec' : 'assist');

/* 左栏：按运营组视图（平台 > 组） */
const opsExpanded = ref<Set<string>>(new Set(['淘宝']));
const selectedGroupId = ref<number | null>(null);
const opsPlatRows = computed(() => V2_PLATS
  .map((plat) => ({ plat, groups: v2OpsGroups.value.filter((g) => g.plat === plat) }))
  .filter((r) => r.groups.length));
const opsToggleExpand = (plat: string) => {
  const next = new Set(opsExpanded.value);
  if (next.has(plat)) next.delete(plat); else next.add(plat);
  opsExpanded.value = next;
};
const pickGroup = (id: number) => { selectedGroupId.value = id; selected.value = new Set(); };
const groupCount = (id: number) => members.value.filter((m) => m.ops.some((b) => b.groupId === id)).length;
const switchView = (mode: 'dept' | 'ops') => {
  viewMode.value = mode;
  selected.value = new Set();
  if (mode === 'ops' && selectedGroupId.value == null) selectedGroupId.value = opsPlatRows.value[0]?.groups[0]?.id ?? null;
};

/* 组 ⋯ 菜单 / 组表单 */
const opsMenu = ref<{ group: V2OpsGroup; top: number; left: number } | null>(null);
const openOpsMenu = (group: V2OpsGroup, e: MouseEvent) => {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  opsMenu.value = { group, top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 150) };
};
const opsGroupForm = ref<{ mode: 'create' | 'rename'; target: V2OpsGroup | null; plat: string; name: string; leaderId: number | null } | null>(null);
const openOpsGroupCreate = () => { opsGroupForm.value = { mode: 'create', target: null, plat: V2_PLATS[0], name: '', leaderId: null }; };
const openOpsGroupRename = (g: V2OpsGroup) => { opsMenu.value = null; opsGroupForm.value = { mode: 'rename', target: g, plat: g.plat, name: g.name, leaderId: null }; };
/* 新建组必选组长：候选人限无任何运营归属的成员，已有归属者禁选前置 */
const opsGroupLeaderOptions = computed(() => members.value.map((m) => ({ value: String(m.id), label: m.name, disabled: m.ops.length > 0 })));
const saveOpsGroup = () => {
  const f = opsGroupForm.value;
  if (!f) return;
  const name = f.name.trim();
  if (!name) return void pushToast('请输入运营组名称', 'warning');
  if (v2OpsGroups.value.some((g) => g.plat === f.plat && g.name === name && g.id !== f.target?.id)) return void pushToast('该平台下运营组名称已存在', 'warning');
  if (f.mode === 'rename') {
    f.target!.name = name;
    pushToast('已重命名运营组');
  } else {
    if (!f.leaderId) return void pushToast('请选择运营组长', 'warning');
    const id = Math.max(0, ...v2OpsGroups.value.map((g) => g.id)) + 1;
    v2OpsGroups.value.push({ id, plat: f.plat, name });
    const leader = members.value.find((m) => m.id === f.leaderId);
    if (leader) leader.ops = [...leader.ops, { plat: f.plat, groupId: id, role: '运营组长', superiorId: null }];
    const next = new Set(opsExpanded.value);
    next.add(f.plat);
    opsExpanded.value = next;
    selectedGroupId.value = id;
    pushToast('已新建运营组');
  }
  opsGroupForm.value = null;
};
const deleteOpsGroup = (g: V2OpsGroup) => {
  opsMenu.value = null;
  if (groupCount(g.id) > 0) return void pushToast('该运营组仍有成员，不可删除', 'warning');
  askConfirm('删除运营组', `确定删除运营组「${g.plat}·${g.name}」？`, '删除', () => {
    v2OpsGroups.value = v2OpsGroups.value.filter((x) => x.id !== g.id);
    if (selectedGroupId.value === g.id) selectedGroupId.value = null;
    pushToast('已删除运营组');
  }, true);
};

/* 运营归属弹窗（人级：平台>组>职级>挂靠上级） */
const opsModal = ref<{ member: V2Member; draft: V2OpsBind[] } | null>(null);
const openOpsModal = (m: V2Member) => { opsModal.value = { member: m, draft: m.ops.map((b) => ({ ...b })) }; };
/* 禁删前置：当前成员为组长且组内仍有专员/助理时，该归属行与成员本身都不可删 */
const opsGroupHasSubs = (gid: number, mid: number) => members.value.some((m) => m.id !== mid && m.ops.some((o) => o.groupId === gid && o.role !== '运营组长'));
const opsRowDelBlocked = (b: V2OpsBind) => b.role === '运营组长' && !!opsModal.value && opsGroupHasSubs(b.groupId, opsModal.value.member.id);
const delOpsRow = (i: number, b: V2OpsBind) => {
  if (opsRowDelBlocked(b)) return void pushToast('当前成员为组长，运营归属下仍有专员或助理，不可删除', 'warning');
  opsModal.value!.draft.splice(i, 1);
};
const opsBindPlatOptions = computed(() => V2_PLATS.map((p) => ({ value: p, label: p })));
/* 平台内唯一挂靠：弹窗内每个平台至多一行，行内平台选项排除其它行已占平台 */
const opsPlatOptionsOf = (b: V2OpsBind) => {
  const used = new Set((opsModal.value?.draft ?? []).filter((x) => x !== b).map((x) => x.plat));
  const selfId = opsModal.value?.member.id;
  return V2_PLATS.filter((p) => p === b.plat || !used.has(p)).map((p) => ({ value: p, label: p, disabled: p !== b.plat && !opsPlatFitRole(p, b.role, selfId) }));
};
const opsAddablePlats = computed(() => {
  const used = new Set((opsModal.value?.draft ?? []).map((x) => x.plat));
  return V2_PLATS.filter((p) => !used.has(p));
});
const opsRoleOptionsOf = (b: V2OpsBind) => {
  const selfId = opsModal.value?.member.id;
  const heldByOther = members.value.some((m) => m.id !== selfId && m.ops.some((ob) => ob.groupId === b.groupId && ob.role === '运营组长'))
    || (opsModal.value?.draft ?? []).some((x) => x !== b && x.groupId === b.groupId && x.role === '运营组长');
  return V2_OPS_ROLES.map((r) => ({
    value: r,
    label: r,
    disabled: r === '运营组长' ? heldByOther && b.role !== '运营组长' : r !== b.role && !opsRoleFitGroup(b.groupId, r, selfId),
  }));
};
const opsGroupOptionsOf = (b: V2OpsBind) => {
  const selfId = opsModal.value?.member.id;
  return v2OpsGroups.value.filter((g) => g.plat === b.plat).map((g) => ({ value: String(g.id), label: g.name, disabled: g.id !== b.groupId && !opsRoleFitGroup(g.id, b.role, selfId) }));
};
/* 上级链：专员直挂组长；助理挂专员或直挂组长（superiorId 为空 = 直挂组长） */
/* 禁选前置：职级所需上级链不成立时选项直接禁用，不允许选了才发现不可用 */
const opsRoleFitGroup = (gid: number, role: V2OpsRole, exclude?: number | number[]) => {
  if (!gid) return true;
  if (role === '运营组长') return opsMembersOfGroup(gid, ['运营组长'], exclude).length === 0;
  return opsMembersOfGroup(gid, ['运营组长'], exclude).length > 0;
};
const opsPlatFitRole = (plat: string, role: V2OpsRole, exclude?: number | number[]) => v2OpsGroups.value.some((g) => g.plat === plat && opsRoleFitGroup(g.id, role, exclude));
const opsLeaderOptionsOf = (b: V2OpsBind) => opsMembersOfGroup(b.groupId, ['运营组长'], opsModal.value?.member.id);
const opsSpecOptionsOf = (b: V2OpsBind) => [
  { value: '', label: '直挂组长' },
  ...specsOfGroup(b.groupId, opsModal.value?.member.id),
];
const fixSuperior = (b: V2OpsBind) => {
  const selfId = opsModal.value?.member.id;
  if (b.role === '运营组长') { b.superiorId = null; return; }
  if (b.role === '运营专员') {
    const opts = opsMembersOfGroup(b.groupId, ['运营组长'], selfId);
    if (!opts.some((o) => Number(o.value) === b.superiorId)) b.superiorId = opts.length ? Number(opts[0].value) : null;
    return;
  }
  if (b.superiorId && !specsOfGroup(b.groupId, selfId).some((s) => Number(s.value) === b.superiorId)) b.superiorId = null;
};
const setBindPlat = (b: V2OpsBind, plat: string) => {
  b.plat = plat;
  const selfId = opsModal.value?.member.id;
  const g = v2OpsGroups.value.find((x) => x.id === b.groupId && x.plat === plat)
    ?? v2OpsGroups.value.find((x) => x.plat === plat && opsRoleFitGroup(x.id, b.role, selfId))
    ?? v2OpsGroups.value.find((x) => x.plat === plat);
  b.groupId = g?.id ?? 0;
  fixSuperior(b);
};
const setBindGroup = (b: V2OpsBind, gid: string) => { b.groupId = Number(gid); fixSuperior(b); };
const setBindRole = (b: V2OpsBind, role: V2OpsRole) => { b.role = role; fixSuperior(b); };
const addBindRow = () => {
  const om = opsModal.value!;
  const plat = opsAddablePlats.value[0];
  if (!plat) return;
  const selfId = om.member.id;
  const groups = v2OpsGroups.value.filter((g) => g.plat === plat);
  const specGroup = groups.find((g) => opsRoleFitGroup(g.id, '运营专员', selfId));
  const row: V2OpsBind = specGroup
    ? { plat, groupId: specGroup.id, role: '运营专员', superiorId: null }
    : { plat, groupId: groups[0]?.id ?? 0, role: '运营组长', superiorId: null };
  fixSuperior(row);
  om.draft.push(row);
};
/* 专员改挂组长时的二次确认：名下助理跟随移动 or 保留在原组长下（保留后助理直挂原组长） */
const specMove = ref<{ member: V2Member; count: number; follow: boolean; next: () => void } | null>(null);
const saveOpsBinds = () => {
  const om = opsModal.value!;
  if (new Set(om.draft.map((x) => x.plat)).size !== om.draft.length) return void pushToast('同一平台仅可挂靠一个运营组', 'warning');
  for (const b of om.draft) {
    if (!b.groupId) return void pushToast('请选择运营组', 'warning');
    if (b.role === '运营专员' && !b.superiorId) return void pushToast('请选择挂靠组长', 'warning');
  }
  const leaderRows = om.draft.filter((x) => x.role === '运营组长');
  if (new Set(leaderRows.map((x) => x.groupId)).size !== leaderRows.length) return void pushToast('同一运营组只能有一名组长', 'warning');
  for (const b of leaderRows) {
    const held = members.value.some((m) => m.id !== om.member.id && m.ops.some((ob) => ob.groupId === b.groupId && ob.role === '运营组长'));
    if (held) return void pushToast(`「${opsGroupNameOf(b.groupId)}」已有组长`, 'warning');
  }
  const commit = () => {
    askConfirm('运营归属', `确定保存「${om.member.name}」的运营归属？`, '保存', () => {
      om.member.ops = om.draft.map((b) => ({ ...b }));
      opsModal.value = null;
      pushToast('已保存运营归属');
    });
  };
  const origByPlat = new Map(om.member.ops.map((o) => [o.plat, o]));
  const movedPlats = om.draft
    .filter((b) => b.role === '运营专员')
    .filter((b) => { const o = origByPlat.get(b.plat); return o && (o.groupId !== b.groupId || o.superiorId !== b.superiorId); })
    .map((b) => b.plat);
  const assists = movedPlats.length
    ? members.value.filter((m) => m.id !== om.member.id && m.ops.some((o) => o.role === '运营助理' && o.superiorId === om.member.id && movedPlats.includes(o.plat)))
    : [];
  if (assists.length) {
    specMove.value = { member: om.member, count: assists.length, follow: true, next: () => {
      const sm = specMove.value!;
      for (const a of assists) for (const o of a.ops) {
        if (o.role !== '运营助理' || o.superiorId !== sm.member.id || !movedPlats.includes(o.plat)) continue;
        if (sm.follow) o.groupId = om.draft.find((d) => d.plat === o.plat)!.groupId;
        else o.superiorId = null;
      }
      specMove.value = null;
      commit();
    } };
    return;
  }
  commit();
};

/* 组长转交（收进归属弹窗）：接任人非组长=顶替接管原组；接任人已是同平台他组组长=合组（原组全员并入其组、原组解散） */
const leadTransfer = ref<{ member: V2Member; bind: V2OpsBind; succId: number | null } | null>(null);
const succGroupOf = (m: V2Member, plat: string) => m.ops.find((o) => o.plat === plat && o.role === '运营组长');
/* 禁选前置：本人、以及在该平台已有非组长挂靠的成员不可接任；他组组长可选（=合组） */
const ltDisabledIds = computed(() => {
  const s = new Set<string>();
  const lt = leadTransfer.value;
  if (!lt) return s;
  for (const m of members.value) {
    if (m.id === lt.member.id || m.ops.some((o) => o.plat === lt.bind.plat && o.role !== '运营组长')) s.add(v2OrgNodeId(m.id));
  }
  return s;
});
const ltSelected = computed(() => new Set(leadTransfer.value?.succId ? [v2OrgNodeId(leadTransfer.value.succId)] : []));
const ltToggle = (id: string) => { leadTransfer.value!.succId = Number(id.slice(1)); };
const ltClear = () => { if (leadTransfer.value) leadTransfer.value.succId = null; };
const ltTagOf = (id: string) => {
  const lt = leadTransfer.value;
  if (!lt) return '';
  const m = members.value.find((x) => x.id === Number(id.slice(1)));
  const g = m ? succGroupOf(m, lt.bind.plat) : undefined;
  return g ? `（组长·${opsGroupNameOf(g.groupId)}）` : '';
};
const openLeadTransfer = (b: V2OpsBind) => {
  const om = opsModal.value!;
  const live = om.member.ops.find((o) => o.plat === b.plat && o.role === '运营组长');
  if (!live) return void pushToast('请先保存后再转交', 'warning');
  leadTransfer.value = { member: om.member, bind: live, succId: null };
};
const leadTransferDesc = computed(() => {
  const lt = leadTransfer.value;
  if (!lt || !lt.succId) return '';
  const succ = members.value.find((m) => m.id === lt.succId);
  if (!succ) return '';
  const g = succGroupOf(succ, lt.bind.plat);
  return g
    ? `「${succ.name}」已是「${opsGroupNameOf(g.groupId)}」组长：「${opsGroupNameOf(lt.bind.groupId)}」全员并入该组、挂到其名下，原运营组解散，${lt.member.name} 退出。`
    : `「${succ.name}」接任「${opsGroupNameOf(lt.bind.groupId)}」组长，组内专员改挂其名下，${lt.member.name} 退出该运营组。`;
});
const runLeadTransfer = () => {
  const lt = leadTransfer.value!;
  if (!lt.succId) return void pushToast('请选择接任人', 'warning');
  const succ = members.value.find((m) => m.id === lt.succId)!;
  const b = lt.bind;
  const g = succGroupOf(succ, b.plat);
  askConfirm('转交组长', leadTransferDesc.value, '转交', () => {
    if (g) {
      const srcGid = b.groupId;
      const srcName = opsGroupNameOf(srcGid);
      for (const m of members.value) for (const o of m.ops) if (o.groupId === srcGid) {
        o.groupId = g.groupId;
        if (o.role === '运营专员' && o.superiorId === lt.member.id) o.superiorId = succ.id;
      }
      lt.member.ops = lt.member.ops.filter((o) => o !== b);
      v2OpsGroups.value = v2OpsGroups.value.filter((x) => x.id !== srcGid);
      if (selectedGroupId.value === srcGid) selectedGroupId.value = g.groupId;
      pushToast(`已转交「${succ.name}」，「${srcName}」已并入「${opsGroupNameOf(g.groupId)}」`);
    } else {
      for (const m of members.value) for (const o of m.ops) if (o.groupId === b.groupId && o.role === '运营专员' && o.superiorId === lt.member.id) o.superiorId = succ.id;
      succ.ops = [...succ.ops.filter((o) => o.plat !== b.plat), { plat: b.plat, groupId: b.groupId, role: '运营组长', superiorId: null }];
      lt.member.ops = lt.member.ops.filter((o) => o !== b);
      pushToast(`已将组长转交给「${succ.name}」`);
    }
    leadTransfer.value = null;
    const om = opsModal.value;
    if (om) om.draft = om.member.ops.map((x) => ({ ...x }));
  });
};

/* 行操作 ⋯ 菜单 */
const rowMenu = ref<{ member: V2Member; top: number; left: number } | null>(null);
const openRowMenu = (m: V2Member, e: MouseEvent) => {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  rowMenu.value = { member: m, top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 150) };
};
</script>

<template>
  <div class="mv2-page">
    <div class="mv2-layout">
      <!-- 左：部门树 -->
      <aside class="mv2-dtree">
        <div v-if="canConfigOps" class="mv2-vswitch">
          <button type="button" :class="{ on: viewMode === 'dept' }" @click="switchView('dept')">按部门</button>
          <button type="button" :class="{ on: viewMode === 'ops' }" @click="switchView('ops')">按运营组</button>
        </div>
        <div class="mv2-dsearch">
          <div class="mv2-dsinput">
            <input v-model="deptKw" class="mv2-input" placeholder="搜索部门 / 成员名称" />
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </div>
          <button v-if="viewMode === 'ops' && canManageOpsGroups" type="button" class="mv2-dadd" title="新建运营组" @click="openOpsGroupCreate">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </button>
          <button v-if="viewMode !== 'ops'" type="button" class="mv2-dadd" title="新建部门" @click="openDeptForm('create', null)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        <div v-if="viewMode === 'ops'" class="mv2-dscroll">
          <template v-for="r in opsPlatRows" :key="r.plat">
            <div class="mv2-dnode root">
              <span class="mv2-dcaret" :class="{ open: opsExpanded.has(r.plat) }" @click="opsToggleExpand(r.plat)">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
              </span>
              <button type="button" class="mv2-dnodebtn" @click="opsToggleExpand(r.plat)">
                <span class="mv2-dname">{{ r.plat }}</span>
                <span class="mv2-dcount">{{ r.groups.length }}</span>
              </button>
            </div>
            <template v-if="opsExpanded.has(r.plat)">
              <div v-for="g in r.groups" :key="g.id" class="mv2-dnode" :class="{ on: selectedGroupId === g.id }" style="padding-left: 28px">
                <span class="mv2-dcaretph"></span>
                <button type="button" class="mv2-dnodebtn" @click="pickGroup(g.id)">
                  <span class="mv2-dname" :title="g.name">{{ g.name }}</span>
                  <span class="mv2-dcount">{{ groupCount(g.id) }}</span>
                </button>
                <button v-if="canManageOpsGroups" type="button" class="mv2-dmore" @click="openOpsMenu(g, $event)">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
                </button>
              </div>
            </template>
          </template>
          <div v-if="!opsPlatRows.length" class="mv2-pnone">暂无运营组</div>
        </div>
        <div v-else class="mv2-dscroll">
          <div
            v-for="row in treeRows"
            :key="row.dept.id"
            class="mv2-dnode"
            :class="{ on: selectedDeptId === row.dept.id, root: row.depth === 0 }"
            :style="{ paddingLeft: 12 + row.depth * 16 + 'px' }"
          >
            <span v-if="childrenOf(row.dept.id).length" class="mv2-dcaret" :class="{ open: !!deptKw.trim() || expanded.has(row.dept.id) }" @click="toggleExpand(row.dept.id)">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </span>
            <span v-else class="mv2-dcaretph"></span>
            <button type="button" class="mv2-dnodebtn" @click="pickDept(row.dept.id)">
              <span class="mv2-dname" :title="row.dept.name">{{ row.dept.name }}</span>
              <span class="mv2-dcount">{{ deptCount(row.dept.id) }}</span>
            </button>
            <button type="button" class="mv2-dmore" @click="openDeptMenu(row.dept, $event)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
            </button>
          </div>
          <div v-if="!treeRows.length" class="mv2-pnone">无匹配部门</div>
        </div>
      </aside>

      <!-- 右：成员列表 -->
      <section class="mv2-memmain">
        <div class="mv2-filter">
          <div class="mv2-acts">
            <button type="button" class="mv2-btn primary" @click="openAdd">添加成员</button>
            <button type="button" class="mv2-btn" :disabled="!selected.size" @click="deleteSelected">删除成员</button>
          </div>
        </div>

        <div class="mv2-tblwrap">
          <table class="mv2-tbl">
            <thead>
              <tr>
                <th style="width: 40px"><input type="checkbox" :checked="allChecked" :indeterminate.prop="someChecked" @change="toggleAll" /></th>
                <th>成员</th>
                <th>部门</th>
                <th>岗位</th>
                <th v-if="canConfigOps">运营归属</th>
                <th>添加人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in rows" :key="m.id">
                <td><input type="checkbox" :checked="selected.has(m.id)" @change="toggleOne(m.id)" /></td>
                <td>
                  <div class="mv2-mname">{{ m.name }}</div>
                  <div class="mv2-msub">添加于 {{ m.addedAt }}</div>
                </td>
                <td class="mv2-deptcell">
                  <div class="mv2-dline">{{ deptNameOf(m) }}</div>
                  <div class="mv2-msub mv2-orgsub" :title="m.orgPath">{{ m.orgPath || '—' }}</div>
                </td>
                <td>
                  <span class="mv2-posttags"><span v-for="r in m.roleIds" :key="r" class="mv2-posttag">{{ roleNameOf(r) }}</span></span>
                </td>
                <td v-if="canConfigOps">
                  <span v-if="m.ops.length" class="mv2-opstags"><span v-for="(b, i) in m.ops" :key="i" class="mv2-opstag" :class="'tone-' + opsTagToneOf(b)">{{ opsRoleShortOf(b) }}</span></span>
                  <span v-else class="mv2-platnone">—</span>
                </td>
                <td>{{ m.addedBy || '—' }}</td>
                <td>
                  <div class="mv2-rops">
                    <a @click="openPostModal(m)">更改岗位</a>
                    <template v-if="canConfigOps">
                      <a @click="openOpsModal(m)">运营归属</a>
                      <a @click="openRowMenu(m, $event)">更多</a>
                    </template>
                    <template v-else>
                      <a class="danger" @click="deleteRow(m)">删除</a>
                    </template>
                  </div>
                </td>
              </tr>
              <tr v-if="!rows.length">
                <td :colspan="canConfigOps ? 7 : 6" class="mv2-empty">暂无匹配成员，可调整筛选条件或点「添加成员」加入</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mv2-foot">共 {{ rows.length }} 人</div>
      </section>
    </div>

    <!-- 部门 ⋯ 菜单 -->
    <teleport to="body">
      <div v-if="deptMenu" class="mv2-dmenumask" @click="deptMenu = null"></div>
      <div v-if="deptMenu" class="mv2-dmenu" :style="{ top: deptMenu.top + 'px', left: deptMenu.left + 'px' }">
        <a @click="openDeptForm('sub', deptMenu!.dept)">添加下级部门</a>
        <a @click="openDeptForm('rename', deptMenu!.dept)">重命名</a>
        <a @click="deleteDept(deptMenu!.dept)">删除部门</a>
      </div>
    </teleport>

    <!-- 运营组 ⋯ 菜单 -->
    <teleport to="body">
      <div v-if="opsMenu" class="mv2-dmenumask" @click="opsMenu = null"></div>
      <div v-if="opsMenu" class="mv2-dmenu" :style="{ top: opsMenu.top + 'px', left: opsMenu.left + 'px' }">
        <a @click="openOpsGroupRename(opsMenu!.group)">重命名</a>
        <a @click="deleteOpsGroup(opsMenu!.group)">删除运营组</a>
      </div>
    </teleport>

    <!-- 行操作 ⋯ 菜单 -->
    <teleport to="body">
      <div v-if="rowMenu" class="mv2-dmenumask" @click="rowMenu = null"></div>
      <div v-if="rowMenu" class="mv2-dmenu" :style="{ top: rowMenu.top + 'px', left: rowMenu.left + 'px' }">
        <a class="danger" @click="deleteRow(rowMenu!.member); rowMenu = null">删除</a>
      </div>
    </teleport>

    <!-- 新建 / 重命名运营组 -->
    <teleport to="body">
      <div v-if="opsGroupForm" class="mv2-mask" @click.self="opsGroupForm = null">
        <div class="mv2-modal">
          <div class="mv2-modal-head">
            <div><div class="mv2-m-title">{{ opsGroupForm.mode === 'rename' ? '重命名运营组' : '新建运营组' }}</div></div>
            <span class="mv2-x" @click="opsGroupForm = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="mv2-modal-body">
            <div v-if="opsGroupForm.mode === 'create'" class="mv2-field">
              <label>所属平台<span class="mv2-req">*</span></label>
              <BubbleSelect class-name="sg-select" :options="opsBindPlatOptions" :value="opsGroupForm.plat" @change="(v: string) => (opsGroupForm!.plat = v)" />
            </div>
            <div class="mv2-field">
              <label>运营组名称<span class="mv2-req">*</span></label>
              <input v-model="opsGroupForm.name" class="mv2-input" maxlength="20" placeholder="请输入运营组名称" @keyup.enter="saveOpsGroup" />
            </div>
            <div v-if="opsGroupForm.mode === 'create'" class="mv2-field">
              <label>运营组长<span class="mv2-req">*</span></label>
              <BubbleSelect class-name="sg-select" :options="opsGroupLeaderOptions" :value="String(opsGroupForm.leaderId ?? '')" @change="(v: string) => (opsGroupForm!.leaderId = Number(v))" />
            </div>
          </div>
          <div class="mv2-modal-foot">
            <button type="button" class="mv2-btn" @click="opsGroupForm = null">取消</button>
            <button type="button" class="mv2-btn primary" @click="saveOpsGroup">保存</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- 运营归属（人级） -->
    <teleport to="body">
      <div v-if="opsModal" class="mv2-mask" @click.self="opsModal = null">
        <div class="mv2-modal lg">
          <div class="mv2-modal-head">
            <div>
              <div class="mv2-m-title">运营归属 · {{ opsModal.member.name }}</div>
              <div class="mv2-m-sub">每平台仅一条挂靠，可跨平台配置；每组仅一名组长</div>
            </div>
            <span class="mv2-x" @click="opsModal = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="mv2-modal-body">
            <div v-for="(b, i) in opsModal.draft" :key="i" class="mv2-opsrow">
              <div class="mv2-opscell"><span class="mv2-opslab">平台</span><BubbleSelect class-name="sg-select" :options="opsPlatOptionsOf(b)" :value="b.plat" @change="(v: string) => setBindPlat(b, v)" /></div>
              <div class="mv2-opscell"><span class="mv2-opslab">运营组</span><BubbleSelect class-name="sg-select" :options="opsGroupOptionsOf(b)" :value="String(b.groupId || '')" @change="(v: string) => setBindGroup(b, v)" /></div>
              <div class="mv2-opscell"><span class="mv2-opslab">职级</span><BubbleSelect class-name="sg-select" :options="opsRoleOptionsOf(b)" :value="b.role" @change="(v: string) => setBindRole(b, v as V2OpsRole)" /></div>
              <div v-if="b.role === '运营助理'" class="mv2-opscell">
                <span class="mv2-opslab">上级</span>
                <BubbleSelect class-name="sg-select" :options="opsSpecOptionsOf(b)" :value="String(b.superiorId ?? '')" @change="(v: string) => (b.superiorId = v ? Number(v) : null)" />
              </div>
              <div v-else-if="b.role === '运营专员'" class="mv2-opscell">
                <span class="mv2-opslab">上级</span>
                <BubbleSelect v-if="opsLeaderOptionsOf(b).length" class-name="sg-select" :options="opsLeaderOptionsOf(b)" :value="String(b.superiorId ?? '')" @change="(v: string) => (b.superiorId = Number(v))" />
                <span v-else class="mv2-hint">该组暂无组长</span>
              </div>
              <span v-if="canTransferOps && b.role === '运营组长'" class="mv2-opsx lead" title="转交组长" @click="openLeadTransfer(b)"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h12l-2.5-2.5M20 17H8l2.5 2.5" /></svg></span>
              <span class="mv2-opsx" :class="{ disabled: opsRowDelBlocked(b) }" :title="opsRowDelBlocked(b) ? '不可删除' : '移除'" @click="delOpsRow(i, b)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
            </div>
            <div v-if="!opsModal.draft.length" class="mv2-pnone">暂无运营归属</div>
            <a v-if="opsAddablePlats.length" class="mv2-opsadd" @click="addBindRow">＋ 添加运营归属</a>
          </div>
          <div class="mv2-modal-foot">
            <button type="button" class="mv2-btn" @click="opsModal = null">取消</button>
            <button type="button" class="mv2-btn primary" @click="saveOpsBinds">保存</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- 组长转交（归属弹窗内发起）：选人同添加成员步骤1 的穿梭面板 -->
    <teleport to="body">
      <div v-if="leadTransfer" class="pm-page mv2-am-host">
        <Modal :title="`转交组长 · ${leadTransfer.member.name}`" :sub="opsLabelOf(leadTransfer.bind)" size="xl" @close="leadTransfer = null">
          <div class="member-transfer">
            <OrgPickPanel no-dept-pick :selected-ids="ltSelected" :disabled-ids="ltDisabledIds" :on-toggle="ltToggle" :on-bulk="() => {}" />
            <div class="member-transfer-right">
              <div class="mtr-head right"><span>已选择({{ ltSelected.size }}/1)</span></div>
              <div class="mtr-sel-list">
                <div v-for="id in [...ltSelected]" :key="id" class="mtr-sel-row">
                  <span class="mtr-avatar">{{ amNameOf(Number(id.slice(1))).charAt(0) }}</span>
                  <span class="nm">{{ amNameOf(Number(id.slice(1))) }}{{ ltTagOf(id) }}</span>
                  <span class="x" @click="ltClear"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
                </div>
                <div v-if="!ltSelected.size" class="mtr-none">暂未选择接任人</div>
              </div>
            </div>
          </div>
          <span v-if="leadTransferDesc" class="mv2-hint lt-desc">{{ leadTransferDesc }}</span>
          <template #foot>
            <button type="button" class="btn" @click="leadTransfer = null">取消</button>
            <button type="button" class="btn primary" :disabled="!leadTransfer.succId" @click="runLeadTransfer">转交</button>
          </template>
        </Modal>
      </div>
    </teleport>

    <!-- 专员改挂组长：助理去向二次确认 -->
    <teleport to="body">
      <div v-if="specMove" class="mv2-mask">
        <div class="mv2-modal">
          <div class="mv2-modal-head">
            <div>
              <div class="mv2-m-title">专员归属调整 · {{ specMove.member.name }}</div>
              <div class="mv2-m-sub">名下 {{ specMove.count }} 名运营助理需要确认去向</div>
            </div>
            <span class="mv2-x" @click="specMove = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="mv2-modal-body">
            <div class="mv2-field">
              <label>助理去向</label>
              <div class="am-seg">
                <button type="button" class="am-seg-btn" :class="{ on: specMove.follow }" @click="specMove.follow = true">跟随移动</button>
                <button type="button" class="am-seg-btn" :class="{ on: !specMove.follow }" @click="specMove.follow = false">保留在原组长下</button>
              </div>
              <span class="mv2-hint">{{ specMove.follow ? '助理随专员移入新运营组，仍挂当前专员' : '助理留在原运营组，转为直挂原组长' }}</span>
            </div>
          </div>
          <div class="mv2-modal-foot">
            <button type="button" class="mv2-btn" @click="specMove = null">取消</button>
            <button type="button" class="mv2-btn primary" @click="specMove.next()">确定</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- 新建 / 下级 / 重命名部门 -->
    <teleport to="body">
      <div v-if="deptForm" class="mv2-mask" @click.self="deptForm = null">
        <div class="mv2-modal">
          <div class="mv2-modal-head">
            <div><div class="mv2-m-title">{{ deptFormTitle }}</div></div>
            <span class="mv2-x" @click="deptForm = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="mv2-modal-body">
            <div class="mv2-field">
              <label>部门名称<span class="mv2-req">*</span></label>
              <input v-model="deptForm.name" class="mv2-input" maxlength="20" placeholder="请输入部门名称" @keyup.enter="saveDept" />
            </div>
          </div>
          <div class="mv2-modal-foot">
            <button type="button" class="mv2-btn" @click="deptForm = null">取消</button>
            <button type="button" class="mv2-btn primary" @click="saveDept">保存</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- 分配成员（品控同款 Modal 壳：选择成员 → 分配部门与岗位 → 运营归属按人配置） -->
    <teleport to="body">
      <div v-if="amOpen" class="pm-page mv2-am-host">
        <Modal title="分配成员" :sub="amSub" size="xl" @close="amOpen = false">
          <div v-if="amStep === 1" class="member-transfer">
            <OrgPickPanel :selected-ids="amSelected" :on-toggle="amToggleOne" :on-bulk="amApply" />
            <div class="member-transfer-right">
              <div class="mtr-head right">
                <span>已选择({{ amSelected.size }}/{{ AM_MAX }})</span>
                <a class="mtr-clear" :class="{ disabled: !amSelected.size }" @click="amClearAll">清除已选</a>
              </div>
              <div class="mtr-sel-list">
                <div v-for="n in amSelectedNodes" :key="n.id" class="mtr-sel-row">
                  <span class="mtr-avatar">{{ n.name.charAt(0) }}</span>
                  <span class="nm">{{ n.name }}</span>
                  <span class="x" @click="amRemove(n.id)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
                </div>
                <div v-if="!amSelected.size" class="mtr-none">暂未选择成员</div>
              </div>
            </div>
          </div>
          <div v-else-if="amStep === 2" class="am-step2">
            <div class="am-step2-sum">
              <span class="am-sum-label">已选成员</span>
              <div class="am-sum-grid">
                <span v-for="n in amSelectedNodes" :key="n.id" class="am-sum-cell">
                  <span class="mtr-avatar sm">{{ n.name.charAt(0) }}</span>
                  <span class="nm">{{ n.name }}</span>
                  <span class="x" @click="amRemove(n.id)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
                </span>
              </div>
            </div>
            <div class="og-bind-panel">
              <div class="og-bind-field">
                <label>所属部门（可多选）<span class="mv2-req">*</span></label>
                <div class="am-seg">
                  <button v-for="o in addDeptOptions" :key="o.value" type="button" class="am-seg-btn" :class="{ on: amDeptIds.includes(o.value) }" @click="amToggleDept(o.value)">{{ o.label }}</button>
                  <span v-if="!addDeptOptions.length" class="am-seg-ph">暂无部门，请先在左侧新建</span>
                </div>
                <span class="mv2-hint">一个成员可同时在多个部门；岗位取自所选部门下已建的岗位</span>
              </div>
              <div class="og-bind-field">
                <label>岗位（可多选）<span class="mv2-req">*</span></label>
                <div class="am-seg">
                  <button v-for="p in amPostOptions" :key="p.id" type="button" class="am-seg-btn" :class="{ on: amPosts.includes(p.id) }" @click="amTogglePost(p.id)">{{ p.name }}</button>
                  <span v-if="!amPostOptions.length" class="am-seg-ph">所选部门下暂无岗位，请先在岗位管理添加</span>
                </div>
                <span class="mv2-hint">一个成员可同时拥有多个岗位，权限取并集</span>
              </div>
            </div>
          </div>
          <div v-else class="am-step3">
            <div class="am3-left">
              <div
                v-for="n in amSelectedNodes"
                :key="n.id"
                class="am3-mrow"
                :class="{ on: amOpsMid === Number(n.id.slice(1)) }"
                @click="amOpsMid = Number(n.id.slice(1))"
              >
                <span class="mtr-avatar sm">{{ n.name.charAt(0) }}</span>
                <span class="nm">{{ n.name }}</span>
                <span v-if="amDraftsOf(Number(n.id.slice(1))).length" class="am3-n">{{ amDraftsOf(Number(n.id.slice(1))).length }}</span>
              </div>
            </div>
            <div class="am3-right">
              <div v-for="(b, i) in amDraftsOf(amOpsMid)" :key="i" class="mv2-opsrow">
                <div class="mv2-opscell"><span class="mv2-opslab">平台</span><BubbleSelect class-name="sg-select" :options="amPlatOptionsOf(amOpsMid!, b)" :value="b.plat" @change="(v: string) => amSetPlat(amOpsMid!, b, v)" /></div>
                <div class="mv2-opscell"><span class="mv2-opslab">运营组</span><BubbleSelect class-name="sg-select" :options="amGroupOptionsOf(amOpsMid!, b)" :value="String(b.groupId || '')" @change="(v: string) => amSetGroup(amOpsMid!, b, v)" /></div>
                <div class="mv2-opscell"><span class="mv2-opslab">职级</span><BubbleSelect class-name="sg-select" :options="amRoleOptionsOf(amOpsMid!, b)" :value="b.role" @change="(v: string) => amSetRole(amOpsMid!, b, v as V2OpsRole)" /></div>
                <div v-if="b.role === '运营助理'" class="mv2-opscell">
                  <span class="mv2-opslab">上级</span>
                  <BubbleSelect class-name="sg-select" :options="amSpecOptionsOf(amOpsMid!, b)" :value="String(b.superiorId ?? '')" @change="(v: string) => (b.superiorId = v ? Number(v) : null)" />
                </div>
                <div v-else-if="b.role === '运营专员'" class="mv2-opscell">
                  <span class="mv2-opslab">上级</span>
                  <BubbleSelect v-if="amLeaderOptionsOf(amOpsMid!, b).length" class-name="sg-select" :options="amLeaderOptionsOf(amOpsMid!, b)" :value="String(b.superiorId ?? '')" @change="(v: string) => (b.superiorId = Number(v))" />
                  <span v-else class="mv2-hint">该组暂无组长</span>
                </div>
                <span class="mv2-opsx" title="移除" @click="amRemoveOpsRow(amOpsMid!, i)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
              </div>
              <div class="am-seg">
                <button type="button" class="am-seg-btn" @click="amAddOpsRow(amOpsMid)">＋ 添加运营归属</button>
              </div>
            </div>
          </div>
          <template #foot>
            <button v-if="amStep > 1" type="button" class="btn" @click="amPrev">上一步</button>
            <button type="button" class="btn" @click="amOpen = false">取消</button>
            <button v-if="amStep < amStepsTotal" type="button" class="btn primary" :disabled="amStep === 1 && !amSelected.size" @click="amNext">下一步</button>
            <button v-else type="button" class="btn primary" @click="amConfirm">确定</button>
          </template>
        </Modal>
      </div>
    </teleport>

    <!-- 更改岗位 -->
    <teleport to="body">
      <div v-if="postModal" class="mv2-mask" @click.self="postModal = null">
        <div class="mv2-modal lg">
          <div class="mv2-modal-head">
            <div>
              <div class="mv2-m-title">更改岗位 · {{ postModal.member.name }}</div>
              <div class="mv2-m-sub">岗位取自成员所在一级部门下已建的岗位，可多选</div>
            </div>
            <span class="mv2-x" @click="postModal = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="mv2-modal-body">
            <div class="mv2-plist">
              <label v-for="p in postModalList" :key="p.id" class="mv2-prow" :class="{ on: postModal.picked.includes(p.id) }">
                <input type="checkbox" :checked="postModal.picked.includes(p.id)" @change="togglePick(p.id)" />
                <span class="mv2-pname">{{ p.name }}</span>
              </label>
              <div v-if="!postModalList.length" class="mv2-pnone">该部门下暂无岗位</div>
            </div>
            <div class="mv2-psel">
              <span class="mv2-psellabel">已选择</span>
              <span class="mv2-pselchips">
                <span v-for="n in postModal.picked" :key="n" class="mv2-posttag">
                  {{ roleNameOf(n) }}
                  <span v-if="inOwnDept(n)" class="mv2-tagx" @click="togglePick(n)"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
                </span>
              </span>
            </div>
          </div>
          <div class="mv2-modal-foot">
            <button type="button" class="mv2-btn" @click="postModal = null">取消</button>
            <button type="button" class="mv2-btn primary" @click="savePosts">保存</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- 通用确认 -->
    <teleport to="body">
      <div v-if="confirmBox" class="mv2-mask" @click.self="confirmBox = null">
        <div class="mv2-modal sm">
          <div class="mv2-modal-head">
            <div><div class="mv2-m-title">{{ confirmBox.title }}</div></div>
            <span class="mv2-x" @click="confirmBox = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="mv2-modal-body"><div class="mv2-cmsg">{{ confirmBox.msg }}</div></div>
          <div class="mv2-modal-foot">
            <button type="button" class="mv2-btn" @click="confirmBox = null">取消</button>
            <button type="button" class="mv2-btn" :class="confirmBox.danger ? 'danger' : 'primary'" @click="runConfirm">{{ confirmBox.okText }}</button>
          </div>
        </div>
      </div>
    </teleport>
  </div>
</template>

<style scoped>
.mv2-page { display: flex; flex-direction: column; flex: 1; min-height: 0; color: #202532; font-size: 13px; }
.mv2-layout { display: flex; gap: 16px; flex: 1; min-height: 0; }

/* 左：部门树 */
.mv2-dtree { width: 240px; flex: none; display: flex; flex-direction: column; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; padding: 12px; }
.mv2-dsearch { display: flex; align-items: center; gap: 8px; }
.mv2-dsinput { position: relative; flex: 1; min-width: 0; }
.mv2-dsinput .mv2-input { height: 34px; padding-right: 30px; font-size: 13px; }
.mv2-dsinput svg { position: absolute; right: 9px; top: 50%; transform: translateY(-50%); color: #8b92a1; pointer-events: none; }
.mv2-dadd { width: 34px; height: 34px; flex: none; display: flex; align-items: center; justify-content: center; border: 1px solid #e4e8ef; border-radius: 8px; background: #fff; color: #465064; cursor: pointer; }
.mv2-dadd:hover { background: #f5f8ff; color: #4f7cff; }
.mv2-dcount { color: #8b92a1; font-size: 12px; font-weight: 500; }
.mv2-dscroll { position: relative; flex: 1; min-height: 0; overflow-y: auto; margin-top: 8px; scrollbar-width: none; }
.mv2-dscroll::-webkit-scrollbar { width: 0; }
.mv2-dnode { display: flex; align-items: center; gap: 2px; height: 37px; margin-bottom: 4px; padding-right: 8px; border-radius: 8px; }
.mv2-dnode:hover { background: #f5f8ff; }
.mv2-dnode.on { background: #eef4ff; }
.mv2-dcaret { width: 16px; height: 16px; flex: none; display: flex; align-items: center; justify-content: center; color: #8b92a1; cursor: pointer; }
.mv2-dcaret svg { transition: transform 0.15s; }
.mv2-dcaret.open svg { transform: rotate(90deg); }
.mv2-dcaretph { width: 16px; flex: none; }
.mv2-dnodebtn { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 9px 0; border: none; background: none; color: #202532; font-size: 13px; cursor: pointer; }
.mv2-dnode.on .mv2-dnodebtn { color: #4f7cff; font-weight: 500; }
.mv2-dname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.mv2-dmore { width: 22px; height: 22px; flex: none; display: flex; align-items: center; justify-content: center; border: none; border-radius: 6px; background: none; color: #8b92a1; cursor: pointer; opacity: 0; }
.mv2-dnode:hover .mv2-dmore { opacity: 1; }
.mv2-dmore:hover { background: #e5e6eb; color: #202532; }

/* 右：成员列表 */
.mv2-memmain { flex: 1; min-width: 0; display: flex; flex-direction: column; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; padding: 14px 16px 16px; }
.mv2-filter { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.mv2-input { box-sizing: border-box; width: 100%; height: 40px; padding: 0 12px; border: 1px solid #e4e8ef; border-radius: 10px; background: #fbfcfe; color: #465064; font-size: 14px; outline: none; }
.mv2-input:focus { border-color: #4f7cff; }
.mv2-input::placeholder { color: #c9cdd4; }
.mv2-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px; padding: 0 16px; border: 1px solid #e4e8ef; border-radius: 10px; background: #fff; color: #445066; font-size: 14px; cursor: pointer; white-space: nowrap; }
.mv2-btn:hover:not(:disabled) { border-color: #a9bcff; background: #f5f8ff; color: #4f7cff; }
.mv2-btn.primary { background: #4f7cff; border-color: #4f7cff; color: #fff; }
.mv2-btn.primary:hover:not(:disabled) { background: #3d68de; border-color: #3d68de; color: #fff; }
.mv2-btn.danger { background: #e5484d; border-color: #e5484d; color: #fff; }
.mv2-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.mv2-acts { margin-left: auto; display: flex; align-items: center; gap: 10px; }

.mv2-tblwrap { position: relative; flex: 1; min-height: 0; overflow: auto; scrollbar-width: none; }
.mv2-tblwrap::-webkit-scrollbar { width: 0; }
.mv2-tbl { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #eef1f6; border-radius: 10px; overflow: hidden; }
.mv2-tbl th { padding: 9px 14px; background: #f7f9fc; color: #8b92a1; font-size: 12px; font-weight: 500; text-align: left; white-space: nowrap; }
.mv2-tbl td { padding: 11px 14px; border-top: 1px solid #f2f4f8; color: #445066; font-size: 14px; vertical-align: middle; }
.mv2-tbl tbody tr:hover td { background: #fafbff; }
.mv2-tbl input[type='checkbox'] { width: 15px; height: 15px; accent-color: #4f7cff; cursor: pointer; }
.mv2-mname { font-size: 13px; font-weight: 500; color: #445066; }
.mv2-msub { margin-top: 3px; font-size: 12px; color: #8b92a1; white-space: nowrap; }
.mv2-deptcell { color: #445066; }
.mv2-dline { white-space: nowrap; }
.mv2-orgsub { max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mv2-posttags { display: flex; flex-wrap: wrap; gap: 6px; }
.mv2-posttag { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 6px; background: #eef4ff; color: #4f7cff; font-size: 12px; font-weight: 500; }
.mv2-platnone { color: #c9cdd4; font-size: 12px; }
.mv2-rops { display: flex; flex-direction: column; gap: 4px; }
.mv2-rops a { font-size: 12px; color: #4f7cff; cursor: pointer; white-space: nowrap; }
.mv2-rops a:hover { opacity: 0.8; }
.mv2-rops a.danger { color: #e5484d; }
.mv2-empty { text-align: center; padding: 40px 0 !important; color: #8b92a1; font-size: 13px; }
.mv2-foot { margin-top: 10px; padding-top: 10px; color: #8b92a1; font-size: 12px; }

/* ⋯ 菜单 */
.mv2-dmenumask { position: fixed; inset: 0; z-index: 1999; }
.mv2-dmenu { position: fixed; z-index: 2000; min-width: 132px; background: #fff; border: 1px solid #f0f3f7; border-radius: 6px; box-shadow: 0 1px 4px rgba(26, 34, 56, 0.08); padding: 4px; }
.mv2-dmenu a { display: block; padding: 8px 10px; border-radius: 4px; font-size: 13px; color: #202532; cursor: pointer; }
.mv2-dmenu a:hover { background: #fbfcfe; }

/* 弹窗 */
.mv2-mask { position: fixed; inset: 0; z-index: 1000; background: rgba(29, 33, 41, 0.4); display: flex; align-items: center; justify-content: center; }
.mv2-modal { width: 480px; max-height: 86vh; display: flex; flex-direction: column; background: #fff; border-radius: 10px; box-shadow: 0 10px 30px rgba(26, 34, 56, 0.12); }
.mv2-modal.sm { width: 420px; }
.mv2-modal.lg { width: 820px; max-width: 94vw; }
.mv2-modal.xl { width: 1080px; max-width: 94vw; }
.mv2-modal-head { display: flex; align-items: center; padding: 18px 20px; border-bottom: 1px solid #f0f3f7; }
.mv2-m-title { font-size: 16px; font-weight: 600; color: #202532; }
.mv2-m-sub { margin-top: 3px; font-size: 12px; color: #8b92a1; }
.mv2-x { margin-left: auto; display: flex; padding: 2px; color: #8b92a1; cursor: pointer; }
.mv2-x:hover { color: #202532; }
.mv2-modal-body { flex: 1; padding: 20px; overflow-y: auto; }
.mv2-modal-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 20px; border-top: 1px solid #f0f3f7; }
.mv2-field { margin-bottom: 16px; }
.mv2-field > label { display: block; margin-bottom: 7px; font-size: 12px; color: #8b92a1; }
.mv2-req { margin-left: 2px; color: #ff6a6f; font-size: 12px; }
.mv2-hint { display: block; margin-top: 6px; font-size: 12px; color: #8b92a1; line-height: 1.5; }
.mv2-cmsg { font-size: 13px; color: #445066; line-height: 1.7; }

/* 分配成员 · 步骤1 穿梭选择（左栏面板见 OrgPickPanel） */
.member-transfer { display: flex; height: 520px; border: 1px solid #e8ebf1; border-radius: 6px; overflow: hidden; }
.member-transfer-right { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.mtr-head.right { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; font-size: 13px; color: #202532; border-bottom: 1px solid #f0f3f7; }
.mtr-clear { font-size: 12px; color: #4f7cff; cursor: pointer; }
.mtr-clear.disabled { color: #c9cdd4; cursor: not-allowed; }
.mtr-avatar { width: 28px; height: 28px; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #eef4ff; color: #4f7cff; font-size: 12px; font-weight: 600; }
.mtr-avatar.sm { width: 20px; height: 20px; font-size: 11px; }
.mtr-sel-list { flex: 1; min-height: 0; overflow-y: auto; padding: 6px 8px; scrollbar-width: none; }
.mtr-sel-list::-webkit-scrollbar { width: 0; }
.mtr-sel-row { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 8px; }
.mtr-sel-row:hover { background: #f5f8ff; }
.mtr-sel-row .nm { flex: 1; min-width: 0; font-size: 13px; color: #202532; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mtr-sel-row .x { display: flex; color: #c9cdd4; cursor: pointer; }
.mtr-sel-row .x:hover { color: #e5484d; }
.mtr-none { padding: 32px 0; text-align: center; color: #8b92a1; font-size: 12px; }

/* 分配成员 · 品控壳：teleport 到 body 的 .pm-page 宿主仅提供样式作用域，不产生盒子 */
.mv2-am-host { display: contents; }
/* 分配成员 · 步骤2：已选成员标签流，可单个移除 */
.am-step2-sum { display: flex; gap: 10px; padding: 10px 12px; margin-bottom: 16px; background: #fbfcfe; border-radius: 6px; }
.am-sum-label { flex: none; padding-top: 5px; font-size: 12px; color: #8b92a1; }
.am-sum-grid { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 8px 10px; }
.am-sum-cell { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 3px 8px 3px 3px; background: var(--color-primary-light); border-radius: 6px; }
.am-sum-cell .mtr-avatar { background: #fff; }
.am-sum-cell .nm { max-width: 140px; font-size: var(--fs-aux); font-weight: var(--fw-medium); color: var(--color-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am-sum-cell .x { flex: none; display: flex; color: var(--color-primary); opacity: .55; cursor: pointer; }
.am-sum-cell .x:hover { opacity: 1; color: #e5484d; }
/* 分配成员 · 步骤3：左侧成员列表 + 右侧该成员的运营归属草稿行 */
.am-step3 { display: flex; gap: 14px; height: 520px; }
.am3-left { width: 220px; flex: none; overflow-y: auto; border: 1px solid #e8ebf1; border-radius: 6px; padding: 6px; scrollbar-width: none; }
.am3-left::-webkit-scrollbar { width: 0; }
.am3-mrow { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 6px; cursor: pointer; }
.am3-mrow:hover { background: #f5f8ff; }
.am3-mrow.on { background: #eef4ff; }
.am3-mrow .nm { flex: 1; min-width: 0; font-size: 13px; color: #202532; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.am3-mrow.on .nm { color: #4f7cff; }
.am3-n { flex: none; min-width: 18px; height: 18px; padding: 0 5px; display: flex; align-items: center; justify-content: center; border-radius: 9px; background: #eef4ff; color: #4f7cff; font-size: 11px; }
.am3-right { flex: 1; min-width: 0; overflow-y: auto; border: 1px solid #e8ebf1; border-radius: 6px; padding: 14px 16px; }
.og-bind-panel { display: flex; flex-direction: column; gap: 14px; padding: 14px 16px; border: 1px solid #e8ebf1; border-radius: 6px; background: #fff; }
.og-bind-field > label { display: block; margin-bottom: 7px; font-size: 12px; color: #8b92a1; }
.am-seg { display: flex; flex-wrap: wrap; gap: 8px; }
.am-seg-btn { height: 32px; padding: 0 14px; border: 1px solid #e4e8ef; border-radius: 8px; background: #fff; color: #445066; font-size: 13px; cursor: pointer; }
.am-seg-btn:hover { border-color: #a9bcff; color: #4f7cff; }
.am-seg-btn.on { background: #eef4ff; border-color: #4f7cff; color: #4f7cff; font-weight: 500; }
.am-seg-ph { font-size: 13px; color: #c9cdd4; line-height: 32px; }

/* 更改岗位 */
.mv2-plist { max-height: 320px; overflow-y: auto; border: 1px solid #eef1f6; border-radius: 10px; scrollbar-width: none; }
.mv2-plist::-webkit-scrollbar { width: 0; }
.mv2-prow { display: flex; align-items: center; gap: 8px; padding: 10px 12px; cursor: pointer; }
.mv2-prow:hover { background: #f5f8ff; }
.mv2-prow.on { background: #eef4ff; }
.mv2-prow input { width: 15px; height: 15px; accent-color: #4f7cff; cursor: pointer; }
.mv2-pname { flex: 1; font-size: 13px; color: #202532; }
.mv2-pnone { padding: 24px 0; text-align: center; color: #8b92a1; font-size: 12px; }
.mv2-psel { display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; }
.mv2-psellabel { font-size: 13px; color: #8b92a1; }
.mv2-pselchips { display: flex; flex-wrap: wrap; gap: 6px; }
.mv2-tagx { display: flex; margin-left: 6px; color: #7d97d9; cursor: pointer; }
.mv2-tagx:hover { color: #e5484d; }

/* 运营归属（运营组融合） */
.mv2-vswitch { display: flex; gap: 4px; margin-bottom: 10px; padding: 3px; background: #f2f4f8; border-radius: 9px; }
.mv2-vswitch button { flex: 1; height: 28px; border: none; border-radius: 7px; background: none; color: #5a6478; font-size: 12.5px; cursor: pointer; }
.mv2-vswitch button.on { background: #fff; color: #2f6bff; font-weight: 500; box-shadow: 0 1px 3px rgba(16, 33, 68, 0.08); }
.mv2-opstags { display: flex; flex-wrap: wrap; gap: 4px; }
.mv2-opstag { padding: 2px 7px; border-radius: 5px; font-size: var(--fs-aux); font-weight: var(--fw-medium); white-space: nowrap; }
.mv2-opstag.tone-lead { background: var(--color-primary-light); color: var(--color-primary); }
.mv2-opstag.tone-spec { background: var(--color-success-light); color: var(--color-success); }
.mv2-opstag.tone-assist { background: var(--color-warning-light); color: var(--color-warning); }
.mv2-opsrow { display: flex; align-items: flex-end; gap: 8px; margin-bottom: 8px; }
.mv2-opscell { flex: 1; min-width: 0; }
.mv2-opslab { display: block; margin-bottom: 4px; font-size: 12px; color: #8b92a1; }
.mv2-opscell .mv2-hint { margin: 0 0 7px; }
.mv2-opscell .sg-select, .mv2-field .sg-select { width: 100%; }
.mv2-opsx { width: 22px; height: 22px; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 6px; color: #8b92a1; cursor: pointer; margin-bottom: 5px; }
.mv2-opsx:hover { background: #fdebec; color: #e5484d; }
.mv2-opsx.lead:hover { background: #eef4ff; color: #4f7cff; }
.mv2-opsx.disabled { color: #d5dae3; cursor: not-allowed; }
.mv2-opsx.disabled:hover { background: transparent; color: #d5dae3; }
.mv2-opsadd { display: inline-flex; align-items: center; color: #2f6bff; font-size: 13px; cursor: pointer; }
.lt-desc { display: block; margin-top: 10px; }
.mv2-dmenu a.danger { color: #e5484d; }
</style>

<style>
/* 双栏独立滚动：仅本页展示时把壳定高到视口，页级滚动收进左右各自滚动容器（同素材中心整页范式） */
.ops-center.app:has(.page.show > .mv2-page) { height: 100%; min-height: 0; }
.ops-center .main:has(.page.show > .mv2-page) { min-height: 0; }
</style>
