/* 权限管理 v2（设置·成员管理v2／岗位管理）mock 数据层
   口径对齐真实 app（Funion.Front 成员管理v2／岗位管理）：
   部门树=责任部门唯一数据源；岗位挂在一级部门下。
   权限目录=线上角色权限矩阵全量（一级菜单=组／二级菜单=行／查看·管理数据权限=范围档／功能权限=动作+子动作），
   梳理稿见 docs/permission-map.md。
   模块级单例 store：成员管理v2 与 岗位管理 共享同一份内存数据（改岗位/删岗位跨页同步）。 */
import { ref } from 'vue';

export interface V2Dept { id: number; parentId: number; name: string }
export interface V2Member {
  id: number
  name: string
  deptIds: number[]
  orgPath: string
  roleIds: number[]
  addedBy: string
  addedAt: string
  ops: V2OpsBind[]
}
export interface V2Post { id: number; name: string; deptId: number; status: number }
/* 运营组＝成员的运营汇报维度（平台>组>职级链），独立于部门（组织）与岗位（权限） */
export type V2OpsRole = '运营组长' | '运营专员' | '运营助理'
export interface V2OpsGroup { id: number; plat: string; name: string }
export interface V2OpsBind { plat: string; groupId: number; role: V2OpsRole; superiorId: number | null }
export interface V2OrgNode { id: string; name: string; kind: 'org' | 'member'; children?: V2OrgNode[] }
export interface V2Act { code: string; name: string }
export interface V2Row {
  rowKey: string
  name: string
  group: string
  viewOpts: string[] | null
  manageOpts: string[] | null
  acts: V2Act[]
  /** 二级菜单下的子行（渲染 └ 前缀） */
  child?: boolean
}
export interface V2Grant {
  code: string
  access: boolean
  viewScope: string
  manageScope: string
  actions: string[]
}
/** needPlat: 该组权限依赖岗位「平台权限」中的某平台，未开启时整组隐藏且不可选 */
export interface V2Group { key: string; name: string; needPlat?: string }

/* ---------- 部门树（与真实 app 截图同构，计数 30/30/15/15/…/7/1/2/4） ---------- */
const V2_DEPTS: V2Dept[] = [
  { id: 1, parentId: 0, name: 'IT部' },
  { id: 2, parentId: 1, name: '杭州-IT部' },
  { id: 3, parentId: 0, name: '运维部' },
  { id: 4, parentId: 3, name: '运维组' },
  { id: 5, parentId: 0, name: '品质' },
  { id: 6, parentId: 0, name: '采购' },
  { id: 7, parentId: 0, name: '运营' },
  { id: 8, parentId: 7, name: '抖音运营' },
  { id: 9, parentId: 7, name: '拼多多运营' },
  { id: 10, parentId: 7, name: '淘系运营' },
  { id: 11, parentId: 0, name: '仓库' },
  { id: 12, parentId: 0, name: '快递' },
  { id: 13, parentId: 0, name: '快递/品质' },
  { id: 14, parentId: 0, name: '客服' },
  { id: 15, parentId: 0, name: '财务' },
  { id: 16, parentId: 0, name: '外部' },
  { id: 17, parentId: 0, name: '平台' },
]

/* ---------- 岗位（挂归属部门：运营类岗位归二级部门，列表左栏按一级部门归并） ---------- */
const V2_POSTS: V2Post[] = [
  { id: 1, name: 'IT-超管', deptId: 1, status: 1 },
  { id: 2, name: 'IT-测试', deptId: 1, status: 1 },
  { id: 3, name: '测试岗位', deptId: 2, status: 1 },
  { id: 4, name: '抖音运营组长', deptId: 8, status: 1 },
  { id: 5, name: '拼多多运营专员', deptId: 9, status: 1 },
  { id: 6, name: '淘系运营组长', deptId: 10, status: 1 },
  { id: 7, name: '运维主管', deptId: 3, status: 1 },
  { id: 8, name: '客服主管', deptId: 14, status: 1 },
]

/* ---------- 成员（30 人，部门计数与真实 app 截图一致） ---------- */
const HZ = '义乌市昀路贸易有限公司/浙江杭州分公司/IT部/项目组/产品组'
const YW = '义乌市昀路贸易有限公司/浙江杭州分公司/IT部/项目组/测试组'
const NC = '义乌市昀路贸易有限公司/江西南昌分公司/运营部/淘系运营组'
const OPS_D = '义乌市昀路贸易有限公司/浙江杭州分公司/运营部/抖音运营组'
const OPS_P = '义乌市昀路贸易有限公司/浙江杭州分公司/运营部/拼多多运营组'
const OPS_T = '义乌市昀路贸易有限公司/浙江杭州分公司/运营部/淘系运营组'
const OM = '义乌市昀路贸易有限公司/浙江杭州分公司/IT部/运维组'

const M = (
  id: number, name: string, deptIds: number[], orgPath: string,
  roleIds: number[], addedBy: string, addedAt: string,
): V2Member => ({ id, name, deptIds, orgPath, roleIds, addedBy, addedAt, ops: [] })

const V2_MEMBERS: V2Member[] = [
  M(1, '万俊', [2], HZ, [1], '徐振', '2026-12-02 16:37:21'),
  M(2, '严铭杰', [2], HZ, [1], '王龙', '2026-11-29 15:33:13'),
  M(3, '于文杰', [2], YW, [1], '于文杰', '2026-12-05 16:15:38'),
  M(4, '余新星', [2], HZ, [2], '刘川艳', '2026-12-03 19:47:13'),
  M(5, '党豪', [2], HZ, [1], '王龙', '2026-11-29 15:33:13'),
  M(6, '刘凝', [2], HZ, [1], '王龙', '2026-11-29 15:33:13'),
  M(7, '刘启乾', [2], HZ, [1], '王龙', '2026-11-29 15:33:13'),
  M(8, '刘川艳', [2], HZ, [1], '—', '2026-11-30 17:22:31'),
  M(9, '古占伟', [2, 3, 4], HZ, [1], '王龙', '2026-11-29 15:33:13'),
  M(10, '吴孝翻', [2, 3, 4], HZ, [1], '王龙', '2026-11-29 15:33:13'),
  M(11, '吴安雄', [2, 3, 4], HZ, [3], '王龙', '2026-12-01 11:49:49'),
  M(12, '尚屹', [2, 3, 4], NC, [1], '王龙', '2026-12-02 13:15:30'),
  M(13, '徐振', [2, 3, 4], HZ, [1], '王龙', '2026-11-29 15:33:13'),
  M(14, '王龙', [2, 3, 4], HZ, [1], '徐振', '2026-11-29 15:33:13'),
  M(15, '周子昂', [2, 8], OPS_D, [4], '王龙', '2026-11-30 09:12:44'),
  M(16, '郑雅婷', [2, 9], OPS_P, [5], '王龙', '2026-11-30 09:14:02'),
  M(17, '冯雪峰', [2, 9], OPS_P, [5], '刘川艳', '2026-12-01 10:26:19'),
  M(18, '陈雨舒', [2, 10], OPS_T, [6], '王龙', '2026-11-30 09:15:37'),
  M(19, '卫来彬', [2, 10], OPS_T, [6], '王龙', '2026-11-30 09:16:21'),
  M(20, '蒋小满', [2, 10], OPS_T, [6], '徐振', '2026-12-01 14:03:55'),
  M(21, '沈启航', [2, 10], OPS_T, [6], '王龙', '2026-12-02 09:41:08'),
  M(22, '韩雪琴', [2, 3, 4], OM, [7], '王龙', '2026-11-29 15:33:13'),
  M(23, '朱培峰', [2, 3, 4], OM, [7], '王龙', '2026-11-29 15:33:13'),
  M(24, '尤丽华', [2, 3, 4], OM, [7], '徐振', '2026-11-30 11:20:47'),
  M(25, '潘建国', [2, 3, 4], OM, [7], '王龙', '2026-11-30 11:21:33'),
  M(26, '杜若彤', [2, 3, 4], OM, [7], '王龙', '2026-12-01 16:44:12'),
  M(27, '戴明远', [2, 3, 4], OM, [7], '刘川艳', '2026-12-02 10:05:26'),
  M(28, '夏文彦', [2, 3, 4], OM, [7], '王龙', '2026-12-03 09:31:50'),
  M(29, '钟琪华', [2, 3, 4], OM, [7], '王龙', '2026-12-04 15:18:03'),
  M(30, '任晓天', [2, 3, 4], OM, [7], '徐振', '2026-12-05 10:52:41'),
]

/* ---------- 运营组与成员运营归属种子（融合进成员管理v2 配置） ---------- */
export const V2_OPS_ROLES: V2OpsRole[] = ['运营组长', '运营专员', '运营助理']
const V2_OPS_GROUPS: V2OpsGroup[] = [
  { id: 1, plat: '淘宝', name: '运营一组' },
  { id: 2, plat: '淘宝', name: '运营二组' },
  { id: 3, plat: '抖音', name: '运营一组' },
  { id: 4, plat: '拼多多', name: '运营一组' },
  { id: 5, plat: '视频号', name: '运营一组' },
]
const OPS_SEED: Record<number, V2OpsBind[]> = {
  15: [{ plat: '抖音', groupId: 3, role: '运营组长', superiorId: null }],
  16: [{ plat: '拼多多', groupId: 4, role: '运营组长', superiorId: null }],
  17: [{ plat: '拼多多', groupId: 4, role: '运营专员', superiorId: 16 }],
  18: [{ plat: '淘宝', groupId: 1, role: '运营组长', superiorId: null }],
  19: [{ plat: '淘宝', groupId: 1, role: '运营专员', superiorId: 18 }],
  20: [{ plat: '淘宝', groupId: 1, role: '运营助理', superiorId: 19 }],
  21: [{ plat: '淘宝', groupId: 2, role: '运营组长', superiorId: null }],
}
for (const m of V2_MEMBERS) m.ops = (OPS_SEED[m.id] ?? []).map((b) => ({ ...b }))

/* ---------- 通讯录（添加成员·步骤1 候选，钉钉同步组织只读） ---------- */
/* 成员节点 id = e+成员id（与种子一致） */
export const v2OrgNodeId = (memberId: number) => `e${memberId}`
export const V2_ORG_ROOTS: V2OrgNode[] = [
  {
    id: 'o1', name: '义乌市昀路贸易有限公司', kind: 'org', children: [
      {
        id: 'o2', name: '浙江杭州分公司', kind: 'org', children: [
          {
            id: 'o3', name: 'IT部', kind: 'org', children: [
              { id: 'e1', name: '万俊', kind: 'member' },
              { id: 'e3', name: '于文杰', kind: 'member' },
              { id: 'e201', name: '高翔宇', kind: 'member' },
              { id: 'e202', name: '宋佳明', kind: 'member' },
            ],
          },
          {
            id: 'o4', name: '运营部', kind: 'org', children: [
              { id: 'o5', name: '抖音运营组', kind: 'org', children: [{ id: 'e15', name: '周子昂', kind: 'member' }] },
              { id: 'o6', name: '拼多多运营组', kind: 'org', children: [{ id: 'e16', name: '郑雅婷', kind: 'member' }, { id: 'e203', name: '骆俊熙', kind: 'member' }] },
              { id: 'o7', name: '淘系运营组', kind: 'org', children: [{ id: 'e18', name: '陈雨舒', kind: 'member' }, { id: 'e19', name: '卫来彬', kind: 'member' }, { id: 'e20', name: '蒋小满', kind: 'member' }, { id: 'e204', name: '翟晓雯', kind: 'member' }] },
            ],
          },
          {
            id: 'o8', name: '客服部', kind: 'org', children: [
              { id: 'e205', name: '戚婉仪', kind: 'member' },
              { id: 'e206', name: '苗书豪', kind: 'member' },
            ],
          },
        ],
      },
      {
        id: 'o9', name: '江西南昌分公司', kind: 'org', children: [
          { id: 'o10', name: '运营部', kind: 'org', children: [{ id: 'e12', name: '尚屹', kind: 'member' }, { id: 'e207', name: '屠梦洁', kind: 'member' }] },
        ],
      },
    ],
  },
]

/* 通讯录补全：种子树只显式挂了部分成员，这里按 orgPath 把 V2_MEMBERS 里缺失的成员补挂到最深匹配的组织节点，
   保证「转交组长」等选人场景能搜到全部成员（如沈启航、冯雪峰、运维组）。 */
{
  const present = new Set<string>()
  const collect = (n: V2OrgNode) => { if (n.kind === 'member') present.add(n.id); n.children?.forEach(collect) }
  V2_ORG_ROOTS.forEach(collect)
  for (const m of V2_MEMBERS) {
    const nid = v2OrgNodeId(m.id)
    if (present.has(nid)) continue
    const segs = m.orgPath.split('/')
    let level = V2_ORG_ROOTS
    let host: V2OrgNode | undefined
    for (const seg of segs) {
      const hit = level.find((x) => x.kind === 'org' && x.name === seg)
      if (!hit) break
      host = hit
      level = hit.children ?? []
    }
    const list = host ? (host.children ??= []) : V2_ORG_ROOTS
    list.push({ id: nid, name: m.name, kind: 'member' })
    present.add(nid)
  }
}

/* ---------- 权限目录（线上矩阵全量：一级菜单=组、二级菜单=行；梳理稿 docs/permission-map.md） ---------- */
export const SCOPE4 = ['全部数据', '本级及下级部门', '本级部门', '仅自己']

/* 组序=真实 app 侧栏导航序（JST/运营驾驶舱/商品管理/商机中心/店铺商品/商品创建/任务中心/商品策略/违规申诉/素材中心/黑品库/自动化中心/设置）；
   导航没有的模块（运营管理/站内信/京喜渠道/登录管控/闲鱼管家）排设置前 */
export const V2_GROUPS: V2Group[] = [
  { key: 'jst', name: 'JST-商品库' },
  { key: 'cockpit', name: '运营驾驶舱' },
  { key: 'cockpit-old', name: '运营驾驶舱（旧权限）' },
  { key: 'shop-biz', name: '店铺经营' },
  { key: 'chance', name: '商机中心' },
  { key: 'shop-goods', name: '店铺商品' },
  { key: 'shop-act', name: '店铺活动' },
  { key: 'goods-create', name: '商品创建' },
  { key: 'volume-tpl', name: '冲量模板' },
  { key: 'task-center', name: '任务中心' },
  { key: 'goods-strategy', name: '商品策略', needPlat: '视频号' },
  { key: 'step-price', name: '阶梯控价' },
  { key: 'violation', name: '违规预警' },
  { key: 'appeal', name: '申诉中心' },
  { key: 'material', name: '素材中心' },
  { key: 'black-goods', name: '黑品库' },
  { key: 'auto-task', name: '自动化任务' },
  { key: 'ops-mgmt', name: '运营管理' },
  { key: 'inbox', name: '站内信' },
  { key: 'xianyu', name: '闲鱼管家' },
  { key: 'jd-channel', name: '京喜渠道' },
  { key: 'login-ctrl', name: '登录管控' },
  { key: 'perm-setting', name: '权限设置' },
]

const A = (name: string): V2Act => ({ code: name, name })
const R = (
  group: string, name: string, viewOpts: string[] | null, manageOpts: string[] | null,
  acts: V2Act[], child?: boolean,
): V2Row => ({ rowKey: `${group}/${name}`, name, group, viewOpts, manageOpts, acts, child })

/* 平台维度唯一入口=岗位详情顶部「平台权限」总开关（V2_PLATS），矩阵行/功能不再按平台拆 */
export const V2_PLATS = ['淘宝', '天猫', '京喜', '视频号', '得物', '拼多多', '抖音', '快手小店', '小红书']

const BLACK_ROWS = [R('black-goods', '黑品库', null, null, [A('管理黑品')])]
const CREATE_BASE = ['竞品导入', '删除版本', '发布到店铺', '编辑版本详情', '复制']
const CREATE_LINK = ['关联任务']

export const V2_ROWS: V2Row[] = [
  /* 权限设置 */
  R('perm-setting', '店铺管理', SCOPE4, SCOPE4, [A('店铺黑品限制'), A('管理店铺黑品限制'), A('进入店铺'), A('店铺管理')]),
  R('perm-setting', '成员管理', null, null, [A('管理成员')]),
  R('perm-setting', '部门管理', SCOPE4, SCOPE4, [A('新建根部门'), A('添加下级部门'), A('编辑部门信息'), A('删除部门'), A('管理部门成员')]),
  R('perm-setting', '角色管理', null, null, [A('全部权限')]),
  R('perm-setting', '运营组管理', SCOPE4, SCOPE4, [A('配置运营归属'), A('管理运营组'), A('转交运营归属')]),
  R('perm-setting', '用户日志包', null, null, []),
  /* 黑品库 */
  ...BLACK_ROWS,
  /* 商机中心 */
  R('chance', '全网搜索', SCOPE4, SCOPE4, []),
  R('chance', '内部商机', null, null, [A('详情'), A('导入'), A('发布')]),
  R('chance', '母链/自营商品库', null, null, []),
  R('chance', '上品推荐', null, null, []),
  R('chance', '市场商机', SCOPE4, SCOPE4, [A('小店商机'), A('推荐商机'), A('抖音罗盘'), A('考古家')]),
  R('chance', '淘宝顺买', null, null, [A('创建任务'), A('添加到'), A('新增类目')], true),
  R('chance', '竞店商品', SCOPE4, SCOPE4, [A('创建任务'), A('编辑任务'), A('删除任务'), A('标记已完善'), A('添加到')], true),
  R('chance', '竞价商品', null, null, []),
  R('chance', '采集任务', null, null, []),
  /* 店铺经营 */
  R('shop-biz', '店铺经营', SCOPE4, SCOPE4, [
    A('经营总览'), A('商品结构与动销'), A('库存与订单'), A('风险与任务'), A('商品阶段运营'), A('经营日报映射管理'),
  ]),
  R('shop-biz', '精细化上架', SCOPE4, SCOPE4, [A('编辑上架草稿'), A('提交发布')], true),
  R('shop-biz', '推荐上品', SCOPE4, SCOPE4, [], true),
  /* 素材中心 */
  R('material', '采集任务管理', null, null, [A('任务管理'), A('审核')]),
  R('material', '素材发布', null, null, []),
  /* 整页行（无二级菜单） */
  R('jst', 'JST-商品库', SCOPE4, SCOPE4, []),
  R('cockpit-old', '运营驾驶舱（旧权限）', SCOPE4, null, []),
  R('ops-mgmt', '运营管理', SCOPE4, null, []),
  R('cockpit', '发布数据', SCOPE4, SCOPE4, [A('预警详情'), A('处置预警')]),
  /* 商品创建 */
  R('goods-create', '商品创建', SCOPE4, SCOPE4, [...CREATE_BASE, '商品SKU复制', ...CREATE_LINK].map((n) => A(n))),
  /* 冲量模板（整页行） */
  R('volume-tpl', '冲量模板', SCOPE4, SCOPE4, [A('新建模板'), A('编辑模板'), A('删除模板')]),
  /* 店铺商品 */
  R('shop-goods', '店铺商品', SCOPE4, SCOPE4, [
    A('库存预警'), A('商品上架'), A('商品下架'), A('编辑商品信息'), A('商品删除'),
    A('批量改价'), A('店铺商品补录'), A('订单历史同步'), A('店铺商品信息补全'), A('活动报名'),
  ]),
  /* 店铺活动 */
  R('shop-act', '店铺活动', SCOPE4, SCOPE4, [A('结束活动'), A('删除活动')]),
  /* 任务中心（整页行） */
  R('task-center', '任务中心', SCOPE4, SCOPE4, [A('失败重新执行'), A('终止/重新发布插件铺货'), A('失败码按日重分')]),
  /* 自动化任务 */
  R('auto-task', '自动化任务', SCOPE4, SCOPE4, []),
  /* 阶梯控价（整页行） */
  R('step-price', '阶梯控价', SCOPE4, SCOPE4, [A('编辑阶梯控价'), A('审批亏损起步策略')]),
  /* 商品策略 */
  R('goods-strategy', '发布策略', SCOPE4, SCOPE4, [A('新建策略'), A('编辑策略信息'), A('删除策略')]),
  R('goods-strategy', '动销策略', SCOPE4, SCOPE4, [A('维护策略与商品绑定')]),
  R('goods-strategy', '全店活动', SCOPE4, SCOPE4, []),
  /* 违规预警（整页行） */
  R('violation', '违规预警', SCOPE4, SCOPE4, []),
  /* 站内信 */
  R('inbox', '商品信息', null, null, []),
  R('inbox', '店铺预警', null, null, []),
  /* 申诉中心 */
  R('appeal', '评价申诉', SCOPE4, SCOPE4, []),
  /* 京喜渠道（整页行） */
  R('jd-channel', '京喜渠道', SCOPE4, SCOPE4, [
    A('管理店铺授权'), A('管理商品'), A('管理库存'), A('读取订单'), A('管理履约与 OAID'), A('管理售后与退款'), A('读取财务数据'),
  ]),
  /* 登录管控 */
  R('login-ctrl', '强制登录', null, null, []),
  /* 闲鱼管家 */
  R('xianyu', '闲鱼管家', null, null, []),
]

/* ---------- 权限点码 ---------- */
export const actCodesOf = (row: V2Row): string[] => row.acts.map((a) => a.code)

/* ---------- 岗位权限种子 ---------- */
const fullGrant = (row: V2Row): V2Grant => ({
  code: row.rowKey,
  access: true,
  viewScope: row.viewOpts?.[0] ?? '',
  manageScope: row.manageOpts?.[0] ?? '',
  actions: actCodesOf(row),
})
const pickGrant = (row: V2Row, actions: string[], viewScope = '', manageScope = ''): V2Grant => ({
  code: row.rowKey,
  access: true,
  viewScope,
  manageScope,
  actions,
})
const rowOf = (key: string) => V2_ROWS.find((r) => r.rowKey === key)!

const V2_GRANTS: Record<number, V2Grant[]> = {
  1: V2_ROWS.map(fullGrant),
  2: [fullGrant(rowOf('task-center/任务中心')), fullGrant(rowOf('violation/违规预警'))],
  3: [],
  4: [
    fullGrant(rowOf('goods-create/商品创建')),
    fullGrant(rowOf('shop-goods/店铺商品')),
    pickGrant(rowOf('chance/市场商机'), ['抖音罗盘']),
    pickGrant(rowOf('chance/淘宝顺买'), ['创建任务', '添加到']),
  ],
  5: [pickGrant(rowOf('goods-create/商品创建'), ['竞品导入', '发布到店铺'], '本级部门', '本级部门')],
  6: [fullGrant(rowOf('goods-create/商品创建')), fullGrant(rowOf('shop-goods/店铺商品'))],
  7: [pickGrant(rowOf('cockpit/发布数据'), ['预警详情', '处置预警'], '本级及下级部门', '本级及下级部门')],
  8: [fullGrant(rowOf('perm-setting/成员管理')), fullGrant(rowOf('appeal/评价申诉'))],
}

/* ---------- 共享 store（模块级单例） ---------- */
export const v2Depts = ref<V2Dept[]>(V2_DEPTS.map((d) => ({ ...d })))
export const v2Members = ref<V2Member[]>(V2_MEMBERS.map((m) => ({ ...m, deptIds: [...m.deptIds], roleIds: [...m.roleIds], ops: m.ops.map((b) => ({ ...b })) })))
export const v2OpsGroups = ref<V2OpsGroup[]>(V2_OPS_GROUPS.map((g) => ({ ...g })))
export const v2Posts = ref<V2Post[]>(V2_POSTS.map((p) => ({ ...p })))
export const v2Grants = ref<Record<number, V2Grant[]>>(JSON.parse(JSON.stringify(V2_GRANTS)))
/* 岗位平台权限（顶部总开关，平台维度唯一数据源） */
export const v2PostPlats = ref<Record<number, string[]>>({
  1: ['淘宝', '天猫', '京喜'],
  4: ['抖音'],
  5: ['拼多多'],
  6: ['淘宝', '天猫'],
})

/* ---------- 通讯录索引（添加成员向导 / 转交组长选人共用） ---------- */
export const V2_ORG_INDEX = new Map<string, V2OrgNode>()
export const V2_ORG_PARENT = new Map<string, string>()
export const V2_ORG_MEMBER_IDS = new Map<string, string[]>()
const indexOrg = (node: V2OrgNode, parent?: string) => {
  V2_ORG_INDEX.set(node.id, node)
  if (parent) V2_ORG_PARENT.set(node.id, parent)
  if (node.kind === 'member') { V2_ORG_MEMBER_IDS.set(node.id, [node.id]); return }
  const ids: string[] = []
  for (const c of node.children ?? []) { indexOrg(c, node.id); ids.push(...(V2_ORG_MEMBER_IDS.get(c.id) ?? [])) }
  V2_ORG_MEMBER_IDS.set(node.id, ids)
}
V2_ORG_ROOTS.forEach((r) => indexOrg(r))
export const v2OrgIdsOf = (n: V2OrgNode) => V2_ORG_MEMBER_IDS.get(n.id) ?? []
export const v2OrgDeptPath = (n: V2OrgNode) => {
  const chain: string[] = []
  let cur = V2_ORG_PARENT.get(n.id)
  while (cur) { const node = V2_ORG_INDEX.get(cur); if (node) chain.unshift(node.name); cur = V2_ORG_PARENT.get(cur) }
  return chain.join('-')
}
