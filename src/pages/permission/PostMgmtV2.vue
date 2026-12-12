<script setup lang="ts">
/* 岗位管理（设置·权限管理）：口径对齐真实 app 岗位管理（RolePermissionView）。
   列表=一级部门 + 岗位（成员头像堆叠）；详情=还原开发导出页 permission-role-full.html：
   五列合并格表（一级菜单/二级菜单/查看数据权限/管理数据权限/功能权限）+ 底部计数条；
   平台维度唯一入口=表上方「平台权限」总开关行，矩阵行/功能不再按平台拆。
   原型为内存 mock：保存即写回共享 store（v2Grants），不写接口。 */
import { computed, ref } from 'vue';
import { pushToast } from '../../components/toast';
import BubbleSelect from '../../components/BubbleSelect.vue';
import {
  v2Depts, v2Members, v2Posts, v2Grants, v2PostPlats,
  V2_ROWS, V2_GROUPS, V2_PLATS, actCodesOf,
  type V2Post, type V2Row, type V2Grant,
} from './permV2Data';

/* ---------- 列表视图 ---------- */
const view = ref<'list' | 'perm'>('list');
const kw = ref('');
const rootDepts = computed(() => v2Depts.value.filter((d) => !d.parentId));
const rootDeptIdOf = (deptId: number) => {
  let cur = v2Depts.value.find((d) => d.id === deptId);
  while (cur && cur.parentId) {
    const parent = v2Depts.value.find((d) => d.id === cur!.parentId);
    if (!parent) break;
    cur = parent;
  }
  return cur?.id ?? deptId;
};
const deptNameOf = (id: number) => v2Depts.value.find((d) => d.id === id)?.name ?? '未分配部门';
const deptPathOf = (id: number) => {
  const segs: string[] = [];
  let cur = v2Depts.value.find((d) => d.id === id);
  while (cur) { segs.unshift(cur.name); cur = cur.parentId ? v2Depts.value.find((d) => d.id === cur!.parentId) : undefined; }
  return segs.join('/');
};
const deptOptions = computed(() => v2Depts.value.map((d) => ({ value: String(d.id), label: d.parentId ? deptPathOf(d.id) : d.name })));
const livePosts = computed(() => v2Posts.value.filter((p) => p.status === 1));
const selectedDeptId = ref<number>(rootDepts.value[0]?.id ?? 0);
const postsOfRoot = (deptId: number) => livePosts.value.filter((p) => rootDeptIdOf(p.deptId) === deptId);
const membersOfPost = (postId: number) => v2Members.value.filter((m) => m.roleIds.includes(postId));
/* 成员浮层用 fixed 锚定：表格 overflow:hidden 会裁掉 absolute 浮层 */
const popAnchor = ref<{ id: number; x: number; y: number; h: number } | null>(null);
const anchorPop = (e: MouseEvent, id: number) => {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const n = Math.min(12, membersOfPost(id).length);
  const H = n * 26 + 14; const W = 168;
  /* 吸顶头 z120 会盖住浮层，故夹在其下方；空间不足按整行收缩 */
  const head = document.querySelector('.ops-topbar');
  const minY = (head ? head.getBoundingClientRect().bottom : 0) + 6;
  let y = r.bottom + 6;
  if (y + H > window.innerHeight - 8) y = Math.max(minY, r.top - H - 6);
  let x = r.left;
  if (x + W > window.innerWidth - 8) x = Math.max(8, window.innerWidth - 8 - W);
  const rows = Math.max(2, Math.min(n, Math.floor((window.innerHeight - 8 - y - 14) / 26)));
  popAnchor.value = { id, x, y, h: rows * 26 + 14 };
};

const postRows = computed(() => {
  let list = postsOfRoot(selectedDeptId.value);
  const k = kw.value.trim();
  if (k) {
    list = list.filter((p) => p.name.includes(k) || membersOfPost(p.id).some((m) => m.name.includes(k)));
  }
  return list;
});
const pickDept = (id: number) => { selectedDeptId.value = id; };

/* ---------- 通用确认弹窗 ---------- */
const confirmBox = ref<{ title: string; msg: string; okText: string; danger?: boolean; onOk: () => void } | null>(null);
const askConfirm = (title: string, msg: string, okText: string, onOk: () => void, danger = false) => {
  confirmBox.value = { title, msg, okText, onOk, danger };
};
const runConfirm = () => { const c = confirmBox.value; if (!c) return; confirmBox.value = null; c.onOk(); };

/* ---------- 添加 / 重命名 / 删除岗位 ---------- */
const postForm = ref<{ mode: 'create' | 'rename'; target: V2Post | null; name: string; deptId: number } | null>(null);
const openCreate = () => { postForm.value = { mode: 'create', target: null, name: '', deptId: selectedDeptId.value || rootDepts.value[0]?.id || 0 }; };
const openRename = (p: V2Post) => { postForm.value = { mode: 'rename', target: p, name: p.name, deptId: p.deptId }; };
const savePostForm = () => {
  const f = postForm.value;
  if (!f) return;
  const name = f.name.trim();
  if (!name) return void pushToast('请输入岗位名称', 'warning');
  if (name.length > 20) return void pushToast('岗位名称最长 20 字', 'warning');
  if (livePosts.value.some((p) => p.name === name && p.id !== f.target?.id)) return void pushToast('岗位名称已存在，不允许重复', 'warning');
  const isCreate = f.mode === 'create';
  const msg = isCreate ? `确定在「${deptNameOf(f.deptId)}」下新建岗位「${name}」？` : `确定将「${f.target!.name}」重命名为「${name}」？`;
  askConfirm(isCreate ? '添加岗位' : '重命名岗位', msg, '确定', () => {
    if (isCreate) {
      const id = Math.max(0, ...v2Posts.value.map((p) => p.id)) + 1;
      v2Posts.value.push({ id, name, deptId: f.deptId, status: 1 });
      v2Grants.value[id] = [];
      selectedDeptId.value = rootDeptIdOf(f.deptId);
      pushToast('已添加岗位');
    } else {
      f.target!.name = name;
      pushToast('已重命名岗位');
    }
    postForm.value = null;
  });
};
const deletePost = (p: V2Post) => {
  const n = membersOfPost(p.id).length;
  askConfirm('删除岗位', `确定删除岗位「${p.name}」？${n ? `该岗位下 ${n} 名成员将失去对应权限。` : ''}`, '删除', () => {
    p.status = 0;
    for (const m of v2Members.value) m.roleIds = m.roleIds.filter((r) => r !== p.id);
    delete v2Grants.value[p.id];
    if (permPostId.value === p.id) view.value = 'list';
    pushToast('已删除岗位');
  }, true);
};

/* ---------- 权限矩阵（草稿态，保存才写回） ---------- */
const permPostId = ref<number | null>(null);
const permPost = computed(() => v2Posts.value.find((p) => p.id === permPostId.value) ?? null);
const draft = ref<Record<string, V2Grant>>({});
const emptyGrant = (row: V2Row): V2Grant => ({ code: row.rowKey, access: false, viewScope: '', manageScope: '', actions: [] });
const gOf = (row: V2Row) => draft.value[row.rowKey] ?? (draft.value[row.rowKey] = emptyGrant(row));

const groups = computed(() => V2_GROUPS
  .map((g) => ({ ...g, rows: V2_ROWS.filter((r) => r.group === g.key && rowVisible(r)) }))
  .filter((g) => g.rows.length));

const openPerm = (p: V2Post) => {
  permPostId.value = p.id;
  const saved = v2Grants.value[p.id] ?? [];
  const d: Record<string, V2Grant> = {};
  for (const row of V2_ROWS) {
    const src = saved.find((x) => x.code === row.rowKey);
    d[row.rowKey] = src ? { ...src, actions: [...src.actions] } : emptyGrant(row);
  }
  draft.value = d;
  view.value = 'perm';
};
const backToList = () => { view.value = 'list'; permPostId.value = null; };

/* 权限配置（还原开发导出页）：勾选二级菜单=可访问，勾上时数据权限档默认「本级部门」，
   取消勾选清空该行档位与功能点；组勾选=整组全选；组三态按「行勾选+功能点」全量盒子算 */
const rowCodes = (row: V2Row): string[] => actCodesOf(row);
const rowBoxes = (row: V2Row) => 1 + row.acts.length;
const rowChecked = (row: V2Row) => {
  const g = gOf(row);
  const codes = rowCodes(row);
  return (g.access ? 1 : 0) + g.actions.filter((c) => codes.includes(c)).length;
};
const setRowAccess = (row: V2Row, on: boolean) => {
  const g = gOf(row);
  g.access = on;
  if (on) {
    if (row.viewOpts && !g.viewScope) g.viewScope = '本级部门';
    if (row.manageOpts && !g.manageScope) g.manageScope = '本级部门';
  } else {
    g.viewScope = '';
    g.manageScope = '';
    g.actions = [];
  }
};
const toggleRow = (row: V2Row) => setRowAccess(row, !gOf(row).access);
const setRowAll = (row: V2Row, on: boolean) => {
  setRowAccess(row, on);
  if (on) gOf(row).actions = rowCodes(row);
};
const groupState = (rows: V2Row[]) => {
  const total = rows.reduce((s, r) => s + rowBoxes(r), 0);
  const checked = rows.reduce((s, r) => s + rowChecked(r), 0);
  if (total && checked === total) return 'on';
  return checked > 0 ? 'part' : 'off';
};
const toggleGroup = (rows: V2Row[], on: boolean) => rows.forEach((r) => setRowAll(r, on));
const setScope = (row: V2Row, kind: 'view' | 'manage', val: string) => {
  const g = gOf(row);
  if (kind === 'view') g.viewScope = val;
  else g.manageScope = val;
};
const toggleAct = (row: V2Row, code: string) => {
  const g = gOf(row);
  const i = g.actions.indexOf(code);
  if (i >= 0) g.actions.splice(i, 1);
  else g.actions.push(code);
};
const setIndet = (el: unknown, part: boolean) => {
  if (el instanceof HTMLInputElement) el.indeterminate = part;
};
const visibleRows = computed(() => V2_ROWS.filter(rowVisible));
const boxTotal = computed(() => visibleRows.value.reduce((s, r) => s + rowBoxes(r), 0));
const boxChecked = computed(() => visibleRows.value.reduce((s, r) => s + rowChecked(r), 0));

/* 平台权限总开关：岗位级平台范围，矩阵不再按平台拆行/拆功能 */
const platsOf = (): string[] => {
  const id = permPostId.value;
  if (id == null) return [];
  if (!v2PostPlats.value[id]) v2PostPlats.value[id] = [];
  return v2PostPlats.value[id];
};
const togglePlat = (p: string) => {
  const arr = platsOf();
  const i = arr.indexOf(p);
  if (i >= 0) {
    arr.splice(i, 1);
    for (const r of V2_ROWS) if (needPlatOf(r) === p) setRowAll(r, false);
  } else arr.push(p);
};

/* 平台门禁：组标了 needPlat 时，岗位平台权限未含该平台则整组行隐藏；关掉平台联动清空该组勾选 */
const needPlatOf = (row: V2Row) => V2_GROUPS.find((g) => g.key === row.group)?.needPlat;
const rowVisible = (row: V2Row) => {
  const np = needPlatOf(row);
  return !np || platsOf().includes(np);
};

const savePerm = () => {
  if (permPostId.value == null) return;
  v2Grants.value[permPostId.value] = V2_ROWS.map((r) => {
    const g = rowVisible(r) ? gOf(r) : emptyGrant(r);
    return { ...g, actions: [...g.actions] };
  });
  pushToast(`已保存「${permPost.value?.name}」权限`);
};
</script>

<template>
  <div class="pm2-page">
    <!-- ============ 列表视图 ============ -->
    <div v-if="view === 'list'" class="pm2-layout">
      <aside class="pm2-dlist">
        <div class="pm2-dsearch">
          <input v-model="kw" class="pm2-input" placeholder="搜索岗位 / 成员名称" />
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        </div>
        <div class="pm2-dscroll">
          <button
            v-for="d in rootDepts" :key="d.id" type="button"
            class="pm2-ditem" :class="{ on: selectedDeptId === d.id }" @click="pickDept(d.id)"
          >
            <span class="nm">{{ d.name }}</span>
            <span class="ct">{{ postsOfRoot(d.id).length }}</span>
          </button>
        </div>
      </aside>

      <section class="pm2-main">
        <div class="pm2-filter">
          <div class="pm2-acts"><button type="button" class="pm2-btn primary" @click="openCreate">添加岗位</button></div>
        </div>
        <div class="pm2-tblwrap">
          <table class="pm2-tbl">
            <thead>
              <tr><th>岗位名称</th><th>所属部门</th><th>成员</th><th>操作</th></tr>
            </thead>
            <tbody>
              <tr v-for="p in postRows" :key="p.id">
                <td><a class="pm2-pname" @click="openPerm(p)">{{ p.name }}</a></td>
                <td>{{ deptNameOf(p.deptId) }}</td>
                <td>
                  <div v-if="membersOfPost(p.id).length" class="mem-cell">
                    <span class="mem-avas">
                      <span v-for="m in membersOfPost(p.id).slice(0, 3)" :key="m.id" class="mem-ava">{{ m.name.charAt(0) }}</span>
                    </span>
                    <span v-if="membersOfPost(p.id).length > 3" class="mem-more" @mouseenter="anchorPop($event, p.id)">
                      +{{ membersOfPost(p.id).length - 3 }}
                      <span class="mem-pop" :style="popAnchor && popAnchor.id === p.id ? { left: `${popAnchor.x}px`, top: `${popAnchor.y}px`, maxHeight: `${popAnchor.h}px` } : {}">
                        <span v-for="m in membersOfPost(p.id)" :key="m.id" class="mem-pop-row">{{ m.name }}</span>
                      </span>
                    </span>
                    <span class="mem-ct">{{ membersOfPost(p.id).length }}人</span>
                  </div>
                  <span v-else class="mem-none">暂无成员</span>
                </td>
                <td>
                  <div class="pm2-rops">
                    <a @click="openPerm(p)">配置权限</a>
                    <a @click="openRename(p)">重命名</a>
                    <a class="danger" @click="deletePost(p)">删除</a>
                  </div>
                </td>
              </tr>
              <tr v-if="!postRows.length">
                <td colspan="4" class="pm2-empty">暂无匹配岗位，可点「添加岗位」新建</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="pm2-foot">共 {{ postRows.length }} 个岗位</div>
      </section>
    </div>

    <!-- ============ 权限配置视图（还原开发导出页 permission-role-full.html：五列合并格表） ============ -->
    <div v-else-if="permPost" class="pm2-perm">
      <button type="button" class="qc-perm-back" @click="backToList">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        返回岗位列表
      </button>
      <div class="pm2-dtitle">
        <span>{{ deptNameOf(permPost.deptId) }}</span>
        <span class="pm2-slash">/</span>
        <span>{{ permPost.name }}</span>
      </div>
      <div class="pm2-plats">
        <span class="pm2-plats-label">平台权限</span>
        <label v-for="p in V2_PLATS" :key="p" class="pm2-plat" :class="{ on: platsOf().includes(p) }">
          <input type="checkbox" :checked="platsOf().includes(p)" @change="togglePlat(p)">
          <span>{{ p }}</span>
        </label>
      </div>

      <table class="pm2-permtbl">
        <colgroup>
          <col class="c-menu" />
          <col class="c-sub" />
          <col class="c-scope" />
          <col class="c-scope" />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th>一级菜单</th>
            <th>二级菜单</th>
            <th>查看数据权限</th>
            <th>管理数据权限</th>
            <th>功能权限</th>
          </tr>
        </thead>
        <tbody v-for="grp in groups" :key="grp.key">
          <tr v-for="(row, ri) in grp.rows" :key="row.rowKey">
            <td v-if="ri === 0" class="pm2-gcell" :rowspan="grp.rows.length">
              <label class="pm2-check">
                <input
                  type="checkbox"
                  :checked="groupState(grp.rows) === 'on'"
                  :ref="(el) => setIndet(el, groupState(grp.rows) === 'part')"
                  @change="toggleGroup(grp.rows, groupState(grp.rows) !== 'on')"
                >
                <span>{{ grp.name }}</span>
              </label>
            </td>
            <td>
              <label class="pm2-check">
                <input type="checkbox" :checked="gOf(row).access" @change="toggleRow(row)">
                <span :class="{ 'pm2-child': row.child }">{{ row.name }}</span>
              </label>
            </td>
            <td>
              <div v-if="row.viewOpts" class="pm2-stack">
                <label v-for="opt in row.viewOpts" :key="opt" class="pm2-radio">
                  <input type="radio" :name="`v-${row.rowKey}`" :value="opt" :checked="gOf(row).viewScope === opt" @change="setScope(row, 'view', opt)">
                  <span>{{ opt }}</span>
                </label>
              </div>
              <span v-else class="pm2-ph">-</span>
            </td>
            <td>
              <div v-if="row.manageOpts" class="pm2-stack">
                <label v-for="opt in row.manageOpts" :key="opt" class="pm2-radio">
                  <input type="radio" :name="`m-${row.rowKey}`" :value="opt" :checked="gOf(row).manageScope === opt" @change="setScope(row, 'manage', opt)">
                  <span>{{ opt }}</span>
                </label>
              </div>
              <span v-else class="pm2-ph">-</span>
            </td>
            <td>
              <div v-if="row.acts.length" class="pm2-stack">
                <label v-for="act in row.acts" :key="act.code" class="pm2-check">
                  <input type="checkbox" :checked="gOf(row).actions.includes(act.code)" @change="toggleAct(row, act.code)">
                  <span>{{ act.name }}</span>
                </label>
              </div>
              <span v-else class="pm2-ph">-</span>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="pm2-dfoot">
        <div class="pm2-meta">全量权限 <b>{{ boxTotal }}</b> 项 · 已选 <b>{{ boxChecked }}</b> 项</div>
        <button type="button" class="pm2-btn primary" @click="savePerm">保存</button>
      </div>
    </div>

    <!-- 添加 / 重命名岗位 -->
    <teleport to="body">
      <div v-if="postForm" class="pm2-mask" @click.self="postForm = null">
        <div class="pm2-modal">
          <div class="pm2-modal-head">
            <div><div class="pm2-m-title">{{ postForm.mode === 'create' ? '添加岗位' : '重命名岗位' }}</div></div>
            <span class="pm2-x" @click="postForm = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="pm2-modal-body">
            <div v-if="postForm.mode === 'create'" class="pm2-field">
              <label>所属部门<span class="pm2-req">*</span></label>
              <BubbleSelect :options="deptOptions" :value="String(postForm.deptId)" @change="(v: string) => { if (postForm) postForm.deptId = Number(v); }" />
            </div>
            <div class="pm2-field">
              <label>岗位名称<span class="pm2-req">*</span></label>
              <input v-model="postForm.name" class="pm2-input" maxlength="20" placeholder="请输入岗位名称" @keyup.enter="savePostForm" />
            </div>
          </div>
          <div class="pm2-modal-foot">
            <button type="button" class="pm2-btn" @click="postForm = null">取消</button>
            <button type="button" class="pm2-btn primary" @click="savePostForm">保存</button>
          </div>
        </div>
      </div>
    </teleport>

    <!-- 通用确认 -->
    <teleport to="body">
      <div v-if="confirmBox" class="pm2-mask" @click.self="confirmBox = null">
        <div class="pm2-modal sm">
          <div class="pm2-modal-head">
            <div><div class="pm2-m-title">{{ confirmBox.title }}</div></div>
            <span class="pm2-x" @click="confirmBox = null"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg></span>
          </div>
          <div class="pm2-modal-body"><div class="pm2-cmsg">{{ confirmBox.msg }}</div></div>
          <div class="pm2-modal-foot">
            <button type="button" class="pm2-btn" @click="confirmBox = null">取消</button>
            <button type="button" class="pm2-btn" :class="confirmBox.danger ? 'danger' : 'primary'" @click="runConfirm">{{ confirmBox.okText }}</button>
          </div>
        </div>
      </div>
    </teleport>
  </div>
</template>

<style scoped>
.pm2-page { display: flex; flex-direction: column; flex: 1; min-height: 0; color: #202532; font-size: 13px; }
.pm2-layout { display: flex; gap: 16px; flex: 1; min-height: 0; }

/* 左：一级部门 */
.pm2-dlist { width: 200px; flex: none; display: flex; flex-direction: column; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; padding: 12px; }
.pm2-dsearch { position: relative; }
.pm2-dsearch .pm2-input { height: 34px; padding-right: 30px; font-size: 13px; }
.pm2-dsearch svg { position: absolute; right: 9px; top: 50%; transform: translateY(-50%); color: #8b92a1; pointer-events: none; }
.pm2-dscroll { position: relative; flex: 1; min-height: 0; overflow-y: auto; margin-top: 8px; scrollbar-width: none; }
.pm2-dscroll::-webkit-scrollbar { width: 0; }
.pm2-ditem { width: 100%; display: flex; align-items: center; gap: 8px; height: 37px; padding: 0 10px; margin-bottom: 4px; border: none; border-radius: 8px; background: none; color: #202532; font-size: 13px; cursor: pointer; }
.pm2-ditem:hover { background: #f5f8ff; }
.pm2-ditem.on { background: #eef4ff; color: #4f7cff; font-weight: 500; }
.pm2-ditem .nm { flex: 1; min-width: 0; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pm2-ditem .ct { color: #8b92a1; font-size: 12px; }

/* 右：岗位表 */
.pm2-main { flex: 1; min-width: 0; display: flex; flex-direction: column; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; padding: 14px 16px 16px; }
.pm2-filter { display: flex; align-items: center; margin-bottom: 12px; }
.pm2-acts { margin-left: auto; display: flex; gap: 10px; }
.pm2-input { box-sizing: border-box; width: 100%; height: 40px; padding: 0 12px; border: 1px solid #e4e8ef; border-radius: 10px; background: #fbfcfe; color: #465064; font-size: 14px; outline: none; }
.pm2-input:focus { border-color: #4f7cff; }
.pm2-input::placeholder { color: #c9cdd4; }
.pm2-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px; padding: 0 16px; border: 1px solid #e4e8ef; border-radius: 10px; background: #fff; color: #445066; font-size: 14px; cursor: pointer; white-space: nowrap; }
.pm2-btn:hover { border-color: #a9bcff; background: #f5f8ff; color: #4f7cff; }
.pm2-btn.primary { background: #4f7cff; border-color: #4f7cff; color: #fff; }
.pm2-btn.primary:hover { background: #3d68de; border-color: #3d68de; color: #fff; }
.pm2-btn.danger { background: #e5484d; border-color: #e5484d; color: #fff; }
.pm2-tblwrap { position: relative; flex: 1; min-height: 0; overflow: auto; scrollbar-width: none; }
.pm2-tblwrap::-webkit-scrollbar { width: 0; }
.pm2-tbl { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #eef1f6; border-radius: 10px; overflow: hidden; }
.pm2-tbl th { padding: 9px 14px; background: #f7f9fc; color: #8b92a1; font-size: 12px; font-weight: 500; text-align: left; white-space: nowrap; }
.pm2-tbl td { padding: 11px 14px; border-top: 1px solid #f2f4f8; color: #445066; font-size: 14px; vertical-align: middle; }
.pm2-tbl tbody tr:hover td { background: #fafbff; }
.pm2-pname { color: #4f7cff; font-weight: 500; cursor: pointer; }
.pm2-rops { display: flex; gap: 12px; }
.pm2-rops a { font-size: 12px; color: #4f7cff; cursor: pointer; white-space: nowrap; }
.pm2-rops a:hover { opacity: 0.8; }
.pm2-rops a.danger { color: #e5484d; }
.pm2-empty { text-align: center; padding: 40px 0 !important; color: #8b92a1; font-size: 13px; }
.pm2-foot { margin-top: 10px; padding-top: 10px; color: #8b92a1; font-size: 12px; }

/* 成员头像堆叠 + hover 浮层 */
.mem-cell { display: flex; align-items: center; gap: 8px; }
.mem-avas { display: flex; }
.mem-ava { width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid #fff; background: #eef4ff; color: #4f7cff; font-size: 11px; font-weight: 600; }
.mem-ava + .mem-ava { margin-left: -8px; }
.mem-more { position: relative; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; margin-left: -8px; border-radius: 50%; border: 2px solid #fff; background: #e8ebf1; color: #445066; font-size: 10px; cursor: default; }
.mem-pop { display: none; position: fixed; z-index: 30; min-width: 120px; max-width: 168px; max-height: 326px; overflow-y: auto; padding: 6px; background: #fff; border: 1px solid #f0f3f7; border-radius: var(--radius-lg); box-shadow: var(--shadow-lg); scrollbar-width: none; }
.mem-pop::-webkit-scrollbar { width: 0; }
.mem-more:hover .mem-pop { display: block; }
.mem-pop-row { display: block; height: 26px; line-height: 16px; padding: 5px 8px; font-size: var(--fs-aux); color: #202532; white-space: nowrap; border-radius: var(--radius-sm); }
.mem-pop-row:hover { background: #f5f8ff; }
.mem-ct { color: #8b92a1; font-size: 12px; }
.mem-none { color: #c9cdd4; font-size: 12px; }

/* 权限配置视图（样式移植自品控-线上 QcPermPost 详情） */
.pm2-perm { display: flex; flex-direction: column; gap: 14px; flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px 16px; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; scrollbar-width: none; }
.pm2-perm::-webkit-scrollbar { width: 0; }
.qc-perm-back { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; border: 0; background: none; padding: 0; font-size: 12px; color: #8b92a1; cursor: pointer; }
.qc-perm-back:hover { color: #4f7cff; }
.pm2-dtitle { display: flex; align-items: center; font-size: 16px; font-weight: 600; line-height: 24px; color: #1f2329; white-space: nowrap; overflow: hidden; }
.pm2-dtitle > span { overflow: hidden; text-overflow: ellipsis; }
.pm2-slash { margin: 0 6px; color: #c0c6d1; font-weight: 400; flex: none; }

/* 还原开发导出页：五列合并格表（一级菜单/二级菜单/查看数据权限/管理数据权限/功能权限） */
.pm2-plats { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 10px 14px; border-radius: 8px; background: #f7f8fa; }
.pm2-plats-label { flex: none; margin-right: 6px; color: #1f2329; font-size: 13px; font-weight: 600; }
.pm2-plat { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid #e3e6eb; border-radius: 6px; background: #fff; color: #8a919e; font-size: 13px; cursor: pointer; user-select: none; }
.pm2-plat.on { border-color: #4f7cff; color: #1f2329; }
.pm2-permtbl { width: 100%; min-width: 1040px; border-collapse: separate; border-spacing: 0; table-layout: fixed; border: 1px solid #eff2f6; }
.pm2-permtbl col.c-menu { width: 124px; }
.pm2-permtbl col.c-sub { width: 150px; }
.pm2-permtbl col.c-scope { width: 220px; }
.pm2-permtbl thead th { height: 42px; padding: 0 14px; border-right: 1px solid #eff2f6; border-bottom: 1px solid #eff2f6; background: #f8f9fb; color: #5f6877; font-size: 13px; font-weight: 600; text-align: left; white-space: nowrap; }
.pm2-permtbl thead th:last-child { border-right: none; }
.pm2-permtbl td { height: 60px; padding: 12px 14px; border-right: 1px solid #eff2f6; border-bottom: 1px solid #eff2f6; background: #fff; color: #1f2329; font-size: 13px; vertical-align: top; }
.pm2-permtbl td:last-child { border-right: none; }
.pm2-permtbl > tbody:last-child > tr:last-child > td { border-bottom: none; }
.pm2-permtbl tbody tr:hover > td { background: #fcfdff; }
.pm2-gcell { padding-left: 12px; padding-right: 12px; font-weight: 500; }
.pm2-gcell .pm2-check { align-items: flex-start; }
.pm2-gcell .pm2-check input { margin-top: 2px; }
.pm2-ph { color: #9aa1ad; padding-left: 3px; }
.pm2-check, .pm2-radio { display: flex; align-items: center; gap: 7px; min-height: 20px; color: #1f2329; font-size: 13px; cursor: pointer; user-select: none; }
.pm2-check + .pm2-check, .pm2-radio + .pm2-radio { margin-top: 8px; }
.pm2-check input, .pm2-radio input, .pm2-plat input { -webkit-appearance: none; appearance: none; width: 15px; height: 15px; margin: 0; flex: none; background: #fff; border: 1.5px solid #cbd1dc; cursor: pointer; position: relative; }
.pm2-check input, .pm2-plat input { border-radius: 3px; }
.pm2-radio input { border-radius: 50%; }
.pm2-check input:hover, .pm2-radio input:hover, .pm2-plat input:hover { border-color: #9fb6f8; }
.pm2-check input:checked, .pm2-check input:indeterminate, .pm2-plat input:checked { border-color: #4f7cff; background: #4f7cff; }
.pm2-check input:checked::after, .pm2-plat input:checked::after { content: ''; position: absolute; left: 4px; top: 1px; width: 4px; height: 7px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
.pm2-check input:indeterminate::after { content: ''; position: absolute; left: 3px; top: 5.5px; width: 7px; height: 2px; border-radius: 1px; background: #fff; }
.pm2-radio input:checked { border-color: #4f7cff; }
.pm2-radio input:checked::after { content: ''; position: absolute; inset: 3px; border-radius: 50%; background: #4f7cff; }
.pm2-stack { display: flex; flex-direction: column; justify-content: center; }
.pm2-child { position: relative; padding-left: 15px; }
.pm2-child::before { content: '└'; position: absolute; left: 0; top: 0; color: #c0c6d1; font-weight: 400; }
.pm2-dfoot { display: flex; align-items: center; gap: 16px; }
.pm2-meta { margin-right: auto; color: #8a93a3; font-size: 12px; }
.pm2-meta b { color: #344054; font-weight: 500; }

/* 弹窗 */
.pm2-mask { position: fixed; inset: 0; z-index: 1000; background: rgba(29, 33, 41, 0.4); display: flex; align-items: center; justify-content: center; }
.pm2-modal { width: 480px; max-height: 86vh; display: flex; flex-direction: column; background: #fff; border-radius: 10px; box-shadow: 0 10px 30px rgba(26, 34, 56, 0.12); }
.pm2-modal.sm { width: 420px; }
.pm2-modal-head { display: flex; align-items: center; padding: 18px 20px; border-bottom: 1px solid #f0f3f7; }
.pm2-m-title { font-size: 16px; font-weight: 600; color: #202532; }
.pm2-x { margin-left: auto; display: flex; padding: 2px; color: #8b92a1; cursor: pointer; }
.pm2-x:hover { color: #202532; }
.pm2-modal-body { flex: 1; padding: 20px; overflow-y: auto; }
.pm2-modal-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 20px; border-top: 1px solid #f0f3f7; }
.pm2-field { margin-bottom: 16px; }
.pm2-field > label { display: block; margin-bottom: 7px; font-size: 12px; color: #8b92a1; }
.pm2-req { margin-left: 2px; color: #ff6a6f; font-size: 12px; }

.pm2-cmsg { font-size: 13px; color: #445066; line-height: 1.7; }
</style>
