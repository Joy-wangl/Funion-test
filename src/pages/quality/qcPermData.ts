/* =========================================================
   权限管理（岗位制）数据模型 —— 仅覆盖「品控-线上」项目
   岗位＝类型（运营/运维/客服）× 职级（助理/专员/组长/主管/经理），写死内置、不可增删；
   岗位定在部门下（适用部门 deptIds）：每个部门有自己的岗位清单，子部门继承祖先部门岗位；
   系统内置「超级管理员」为全局岗位（全部门可选）。后续每个岗位对应各自首页（首页差异由岗位决定）。
   权限三维闭环（2026-11-18 定稿）：
   ① 功能权限＝二级节点下的动作勾选，动作分查看类（查看/导出）与操作类（其余），
      查看类绑「查看数据权限」范围、操作类绑「管理数据权限」范围（功能权限关联数据范围）；
   ② 操作蕴含查看：勾任一动作必带查看；取消查看清空该节点全部动作；
   ③ 管理数据范围 ⊆ 查看数据范围：管理档下拉只给 ≤ 查看档的阶梯，查看档下调自动跟随；
   ④ 配置类节点（kind=config，数据无个人归属）范围恒为「全局数据」，不参与两档范围配置。
   权限点树＝品控-线上全部一级路由 → 二级路由（含「会话数据」等业务数据节点），
   动作动词逐页审计取自页面真实操作，不臆造。
   叶子域标注（运营/运维/客服/公共/系统）＝业务归属：仅决定岗位默认授权档
   （本域＋公共按职级阶梯默认勾选，他域默认不勾、由管理员在配置页按需授予），
   配置页对所有岗位展示完整权限树，不隐藏任何节点。
   ========================================================= */
import { reactive } from 'vue';

/* ---------- 权限点树（品控-线上：一级路由 → 二级路由） ---------- */
export type PermDomain = '运营' | '运维' | '客服' | '公共' | '系统';
export interface PermLeaf {
  key: string;
  name: string;
  domain: PermDomain;
  acts: string[];
  /** data＝业务数据（有个人/部门归属，配两档数据范围）；config＝全局配置（范围恒为全局数据） */
  kind: 'data' | 'config';
}
export interface PermModule { key: string; name: string; leaves: PermLeaf[]; }

const L = (key: string, name: string, domain: PermDomain, acts: string[], kind: 'data' | 'config' = 'data'): PermLeaf =>
  ({ key, name, domain, acts, kind });
const VIEW = ['查看'];
/* 动作分类：查看类绑查看数据范围，操作类绑管理数据范围 */
export const VIEW_ACTS = ['查看', '导出'];
export const viewActsOf = (lf: PermLeaf): string[] => lf.acts.filter((a) => VIEW_ACTS.includes(a));
export const opActsOf = (lf: PermLeaf): string[] => lf.acts.filter((a) => !VIEW_ACTS.includes(a));

export const PERM_MODULES: PermModule[] = [
  {
    key: 'qc-code', name: '编码监控', leaves: [
      L('qcDashboard', '数据概览', '公共', VIEW),
      L('qcSeries', '编码列表', '运营', ['查看', '标记', '创建']),
    ],
  },
  {
    key: 'qc-shop', name: '店铺监控', leaves: [
      L('qcShop', '店铺列表', '运维', ['查看', '创建']),
      L('qcShopGoods', '店铺商品', '运营', ['查看', '创建']),
      L('qcShopImpact', '影响分析', '运营', VIEW),
      L('qcAfter', '售后数据', '客服', ['查看', '导出']),
      L('qcReview', '评价数据', '客服', VIEW),
    ],
  },
  {
    key: 'qc-csmon', name: '客服监控', leaves: [
      L('csBoard', '接待看板', '客服', VIEW),
      L('csList', '接待明细', '客服', VIEW),
      L('csChat', '会话数据', '客服', ['查看', '导出']),
    ],
  },
  {
    key: 'qc-sync', name: '数据监控', leaves: [
      L('syncOverview', '同步概览', '运维', VIEW),
      L('syncTasks', '同步任务', '运维', VIEW),
      L('syncFail', '失败明细', '运维', ['查看', '导出']),
    ],
  },
  {
    key: 'qc-vio', name: '违规监控', leaves: [
      L('qcVioBoard', '数据看板', '运维', VIEW),
      L('qcVioList', '违规记录', '运维', VIEW),
    ],
  },
  {
    key: 'qc-task', name: '任务中心', leaves: [
      L('qcTodo', '待办事项', '公共', ['查看', '创建', '处理', '转交', '驳回', '撤销', '催办']),
      L('qcOpt', '优化任务', '运营', ['查看', '创建']),
    ],
  },
  {
    key: 'qc-conf', name: '配置中心', leaves: [
      L('qcHit', '命中问题管理', '运维', ['查看', '新增', '编辑', '删除', '启停'], 'config'),
      L('qcPdef', '问题商品定义', '运维', ['查看', '编辑'], 'config'),
      L('qcMcfg', '指标配置', '运维', ['查看', '新增', '编辑', '删除'], 'config'),
    ],
  },
  {
    key: 'qc-perm', name: '权限管理', leaves: [
      L('permMember', '成员管理', '系统', ['查看', '新增', '编辑', '删除', '冻结'], 'config'),
      L('permPost', '岗位管理', '系统', ['查看', '编辑'], 'config'),
    ],
  },
];

export const ALL_LEAVES = (): PermLeaf[] => PERM_MODULES.flatMap((m) => m.leaves);
export const leafOf = (key: string): PermLeaf | undefined => ALL_LEAVES().find((l) => l.key === key);

/* 数据查看权限：范围阶梯（小→大） */
export const SCOPES = ['仅本人', '本人及下级', '本级及下级部门', '全部数据'] as const;
export type PermScope = (typeof SCOPES)[number];

/* ---------- 岗位：类型 × 职级 ---------- */
export type PostType = '运营' | '运维' | '客服' | '系统';
export const TYPE_LEVELS: Record<PostType, string[]> = {
  运营: ['助理', '专员', '组长'],
  运维: ['助理', '专员', '组长', '主管'],
  客服: ['专员', '组长', '主管', '经理'],
  系统: [],
};
export const TYPE_COLOR: Record<PostType, string> = { 运营: '#4f7cff', 运维: '#7c3aed', 客服: '#1f9d55', 系统: '#e5484d' };

export interface Post {
  id: string;
  type: PostType;
  level: string;
  name: string;
  desc: string;
  builtin?: boolean;
  /** 岗位定在部门下：适用部门集合；空数组＝全局岗位（全部门可选，仅内置超级管理员）；
      子部门继承祖先部门定下的岗位（部门链命中即适用） */
  deptIds: string[];
  /** 操作权限：leafKey → 允许的动作 */
  ops: Record<string, string[]>;
  /** 查看数据权限：leafKey → 数据范围（查看类动作生效范围） */
  vscope: Record<string, PermScope>;
  /** 管理数据权限：leafKey → 数据范围（操作类动作生效范围，恒 ⊆ 查看档） */
  mscope: Record<string, PermScope>;
}

/* 职级阶梯：操作权限随职级递增（助理只读＋处理待办，不可创建/编辑；逐级放开导出、创建、流转类动作，最高级放开全部）；
   数据范围随职级递增（仅本人→本人及下级→本级及下级部门→全部数据）。 */
const ALL_ACTS = [...new Set(ALL_LEAVES().flatMap((l) => l.acts))];
const OPS_LADDER: string[][] = [
  ['查看', '处理'],
  ['查看', '处理', '导出'],
  ['查看', '处理', '导出', '创建', '转交', '驳回', '标记'],
  ALL_ACTS,
];
const SCOPE_LADDER: PermScope[] = ['仅本人', '本人及下级', '本级及下级部门', '全部数据'];
/* 管理档默认比查看档低一级（看得宽、改得窄），最高档同级；恒满足 管理 ⊆ 查看 */
const MGMT_LADDER: PermScope[] = ['仅本人', '仅本人', '本人及下级', '全部数据'];

/* 默认授权：本域＋公共叶子按职级阶梯给动作与两档范围；他域叶子默认不勾动作、范围仅本人，
   但仍在配置页完整展示，可由超级管理员按需授予。 */
const buildPost = (type: PostType, level: string, idx: number, desc: string, deptIds: string[]): Post => {
  const ops: Record<string, string[]> = {};
  const vscope: Record<string, PermScope> = {};
  const mscope: Record<string, PermScope> = {};
  for (const lf of ALL_LEAVES()) {
    const own = lf.domain === type || lf.domain === '公共';
    ops[lf.key] = own ? OPS_LADDER[idx].filter((a) => lf.acts.includes(a)) : [];
    vscope[lf.key] = own ? SCOPE_LADDER[idx] : '仅本人';
    mscope[lf.key] = own ? MGMT_LADDER[idx] : '仅本人';
  }
  return { id: `post-${type}-${level}`, type, level, name: `${type}${level}`, desc, deptIds, ops, vscope, mscope };
};

const SUPER_OPS = (): Record<string, string[]> => Object.fromEntries(ALL_LEAVES().map((l) => [l.key, [...l.acts]]));
const SUPER_SCOPE = (): Record<string, PermScope> => Object.fromEntries(ALL_LEAVES().map((l) => [l.key, '全部数据' as PermScope]));

/* 岗位清单写死：类型×职级固定，运行时不增删；岗位定在部门下（适用部门），权限默认档按阶梯生成，可在岗位管理页微调 */
export const seedPosts = (): Post[] => [
  { id: 'post-sys-admin', type: '系统', level: '', name: '超级管理员', desc: '拥有品控全部菜单与数据权限，可管理成员与岗位权限配置', builtin: true, deptIds: [], ops: SUPER_OPS(), vscope: SUPER_SCOPE(), mscope: SUPER_SCOPE() },
  buildPost('运营', '助理', 0, '只能看自己的商品/编码数据，不能修改或创建任何内容，支持处理自己的待办', ['d-yy']),
  buildPost('运营', '专员', 1, '能够看到自己下面所有助理的信息，以及助理有的所有权限，可导出数据', ['d-yy']),
  buildPost('运营', '组长', 2, '能够看到自己下面所有专员以及助理的所有数据，下面人有的所有权限，可创建待办与优化任务、标记问题编码', ['d-yy']),
  buildPost('运维', '助理', 0, '只能看自己负责的店铺/违规/配置数据，不能修改或创建任何内容，支持处理自己的待办', ['d-ck', 'd-kd', 'd-kdpz']),
  buildPost('运维', '专员', 1, '能够看到自己下面所有助理的信息，以及助理有的所有权限，可导出数据', ['d-ck', 'd-kd', 'd-kdpz']),
  buildPost('运维', '组长', 2, '能够看到自己下面所有专员以及助理的所有数据，下面人有的所有权限，可创建店铺监控任务', ['d-ck', 'd-kd', 'd-kdpz']),
  buildPost('运维', '主管', 3, '能够看到运维域全部数据，可新增/编辑/删除配置中心各项配置（命中问题、问题商品定义、指标配置）', ['d-ck', 'd-kd', 'd-kdpz']),
  buildPost('客服', '专员', 0, '只能看自己的接待/会话/售后/评价数据，不能修改或创建任何内容，支持处理自己的待办', ['d-kf']),
  buildPost('客服', '组长', 1, '能够看到自己下面所有专员的信息，以及专员有的所有权限，可导出会话与售后数据', ['d-kf']),
  buildPost('客服', '主管', 2, '能够看到自己下面所有组长的所有数据，下面人有的所有权限，可创建待办并转交/驳回', ['d-kf']),
  buildPost('客服', '经理', 3, '能够看到客服域全部数据，可管理接待看板/会话/售后/评价全部动作并处置客服侧问题', ['d-kf']),
];

export const posts = reactive<Post[]>(seedPosts());
export const postOf = (id: string): Post | undefined => posts.find((p) => p.id === id);
export const postName = (id: string): string => postOf(id)?.name ?? id;

/* 配置页权限树：所有岗位一致展示全部一级/二级节点（不按域隐藏）；
   grantedLeaves＝该岗位已授予动作的叶子，用于列表「N个权限」与权限概括。 */
export const modulesOfPost = (_p: Post): { mod: PermModule; leaves: PermLeaf[] }[] =>
  PERM_MODULES.map((m) => ({ mod: m, leaves: m.leaves }));
export const grantedLeaves = (p: Post): PermLeaf[] => ALL_LEAVES().filter((l) => (p.ops[l.key] ?? []).length > 0);

/* ---------- 部门树 ----------
   一级部门固定为五个职能部门（运营/仓库/快递/快递/品质/客服），名称内置不可重命名、不可删除（成员管理页锁定）；
   「快递/品质」为单一部门本名（含斜杠），非两级路径。成员可在五部门间移动（变更部门）。 */
export interface PermDept { id: string; name: string; parentId: string | null; /** 内置默认部门：不可删除 */ builtin?: boolean; }
export const seedDepts = (): PermDept[] => [
  { id: 'd-yy', name: '运营', parentId: null, builtin: true },
  { id: 'd-ck', name: '仓库', parentId: null, builtin: true },
  { id: 'd-kd', name: '快递', parentId: null, builtin: true },
  { id: 'd-kdpz', name: '快递/品质', parentId: null, builtin: true },
  { id: 'd-kf', name: '客服', parentId: null, builtin: true },
];
export const depts = reactive<PermDept[]>(seedDepts());
export const deptPath = (id: string): string => {
  const chain: string[] = [];
  let cur = depts.find((d) => d.id === id);
  while (cur) { chain.unshift(cur.name); cur = depts.find((d) => d.id === cur!.parentId); }
  return chain.join('/');
};
/* 部门链（自身→祖先）：子部门继承祖先部门定下的岗位 */
export const deptChainIds = (id: string): string[] => {
  const out: string[] = [];
  let cur = depts.find((d) => d.id === id);
  while (cur) { out.push(cur.id); cur = depts.find((d) => d.id === cur!.parentId); }
  return out;
};
/* 岗位是否适用于部门：全局岗位（deptIds 空）恒适用；否则部门链命中适用部门 */
export const postAvailableIn = (p: Post, deptId: string): boolean =>
  !p.deptIds.length || deptChainIds(deptId).some((id) => p.deptIds.includes(id));
export const postsOfDept = (deptId: string): Post[] => posts.filter((p) => postAvailableIn(p, deptId));

/* ---------- 成员（多岗位＋冻结） ---------- */
export interface PermMember {
  id: string;
  name: string;
  status: '正常' | '冻结';
  deptId: string;
  posts: string[];
  addedAt: string;
}
export const seedMembers = (): PermMember[] => [
  { id: 'm1', name: '张三', status: '正常', deptId: 'd-yy', posts: ['post-运营-组长'], addedAt: '2026-02-18 12:00:00' },
  { id: 'm2', name: '李四', status: '冻结', deptId: 'd-kf', posts: ['post-客服-专员'], addedAt: '2026-02-18 12:00:00' },
  { id: 'm3', name: '赵六', status: '正常', deptId: 'd-kdpz', posts: ['post-sys-admin'], addedAt: '2026-02-17 09:30:00' },
  { id: 'm4', name: '黄亚芳', status: '正常', deptId: 'd-yy', posts: ['post-运营-组长', 'post-客服-组长'], addedAt: '2026-02-16 15:20:00' },
  { id: 'm5', name: '孙倩', status: '正常', deptId: 'd-kf', posts: ['post-客服-专员'], addedAt: '2026-02-15 11:10:00' },
  { id: 'm6', name: '周杰', status: '冻结', deptId: 'd-yy', posts: ['post-运营-专员'], addedAt: '2026-02-14 18:45:00' },
  { id: 'm7', name: '吴敏', status: '正常', deptId: 'd-ck', posts: ['post-运维-助理'], addedAt: '2026-02-13 08:00:00' },
  { id: 'm8', name: '徐佳华', status: '正常', deptId: 'd-yy', posts: ['post-运营-组长'], addedAt: '2026-02-12 10:00:00' },
  { id: 'm9', name: '郑婷', status: '正常', deptId: 'd-yy', posts: ['post-运营-专员'], addedAt: '2026-02-12 09:30:00' },
  { id: 'm10', name: '刘洋', status: '正常', deptId: 'd-kf', posts: ['post-客服-专员'], addedAt: '2026-02-11 16:40:00' },
  { id: 'm11', name: '杨帆', status: '正常', deptId: 'd-kf', posts: ['post-客服-专员'], addedAt: '2026-02-10 15:20:00' },
  { id: 'm12', name: '何静', status: '正常', deptId: 'd-kd', posts: ['post-运维-专员'], addedAt: '2026-02-10 10:10:00' },
];
export const members = reactive<PermMember[]>(seedMembers());
