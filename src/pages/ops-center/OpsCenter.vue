<script setup lang="ts">
import { provide, ref, watch } from 'vue';
import './OpsCenter.css';
import DashboardPage from './DashboardPage.vue';
import JstGoodsPage from './JstGoodsPage.vue';
import InternalPage from './InternalPage.vue';
import RecommendPage from './RecommendPage.vue';
import MotherLinkPage from './MotherLinkPage.vue';
import MarketPage from './MarketPage.vue';
import BiddingPage from './BiddingPage.vue';
import SearchPage from './SearchPage.vue';
import OperationManagePage from './OperationManagePage.vue';
import ShopGoodsPage from './ShopGoodsPage.vue';
import CreateProductPage from './CreateProductPage.vue';
import TaskCenterPage from './TaskCenterPage.vue';
import StrategyPage from './StrategyPage.vue';
import StrategyDrawer from './StrategyDrawer.vue';
import type { StStrategy } from './strategyData';
import MovePage from './MovePage.vue';
import AiAssistantPage from './AiAssistantPage.vue';
import MsgBell from './MsgBell.vue';
import PlatLoginEntry from './PlatLoginEntry.vue';
import ShopLoginAlert from './ShopLoginAlert.vue';
import RunningTaskBadge from './RunningTaskBadge.vue';
import { shopAcctReq } from '../../components/globalMsgData';
import { amOfflineCount } from '../permission/accountData';
import MemberManagement from '../permission/MemberManagement.vue';
import ShopManagement from '../permission/ShopManagement.vue';
import PlatformBlacklistV1 from './PlatformBlacklistV1.vue';
import PlatformBlacklistV2 from './PlatformBlacklistV2.vue';
import AccountManagement from '../permission/AccountManagement.vue';
import DepartmentManagement from '../permission/DepartmentManagement.vue';
import RolePermission from '../permission/RolePermission.vue';
import MemberPermissionPage from './MemberPermissionPage.vue';
import OpsGroupManagement from '../permission/OpsGroupManagement.vue';
import ReviewAppealPage from './ReviewAppealPage.vue';
import CodeKbMaterial from '../code-kb/CodeKbMaterial.vue';
import CollectTaskPage from '../code-kb/CollectTaskPage.vue';
import MaterialPubPage from '../code-kb/MaterialPubPage.vue';
import { BL_PLATS } from './platformBlacklistData';

type PageKey =
  | 'jstGoods'
  | 'dashboard'
  | 'internal'
  | 'recommend'
  | 'motherLink'
  | 'market'
  | 'bidding'
  | 'search'
  | 'operationManage'
  | 'shopGoods'
  | 'createTaobao'
  | 'createVideo'
  | 'createJm'
  | 'taskCenter'
  | 'move'
  | 'strategy'
  | 'strategyForm'
  | 'permMember'
  | 'permShop'
  | 'platBlV1'
  | 'platBlV2'
  | 'permAcct'
  | 'permDept'
  | 'permRole'
  | 'permRbac'
  | 'permOpsGroup'
  | 'aiAssistant'
  | 'reviewAppeal'
  | 'codeKbMaterial'
  | 'collectTask'
  | 'materialPub';

/** 智能运营中心外壳：侧边栏 + 页面切换（与 preview.html 行为一致） */
/* 收起状态仅本模块内生效并独立持久化，不影响其他顶部 tab 的侧边栏 */
const readOpsCollapsed = () => {
  try { return localStorage.getItem('funion:opsSidebarCollapsed') === 'true'; }
  catch { return false; }
};
const collapsed = ref(readOpsCollapsed());
const toggleCollapsed = () => {
  collapsed.value = !collapsed.value;
  try { localStorage.setItem('funion:opsSidebarCollapsed', String(collapsed.value)); } catch { /* 忽略隐私模式异常 */ }
};

/* 默认展示内部商机（原版末尾 showPage('internal')） */
const page = ref<PageKey>('internal');
/* 高亮：顶栏 nav 与子级 subnav 共用，全局唯一 */
const active = ref<string>('internal');
/* 三组可展开菜单的展开状态（商机中心默认展开） */
const productOpen = ref(true);
const createOpen = ref(false);
const permissionOpen = ref(false);
const automationOpen = ref(false);
const appealOpen = ref(false);
const codeKbOpen = ref(false);
const blLibOpen = ref(false);
/* 黑品库当前平台二级路由（V1 内容按平台隔离，默认首平台） */
const blPlat = ref<string>(BL_PLATS[0]);

/* 切到商品创建子页时自动展开菜单（原版 showCreateTaobao / showCreateVideo） */
const showCreate = (key: 'createTaobao' | 'createVideo' | 'createJm') => {
  page.value = key;
  createOpen.value = true;
};

const onSubnav = (key: string, target?: PageKey) => {
  active.value = key;
  if (target) page.value = target;
  /* 黑品库二级路由：平台名即键，落页时同步当前平台（含收起态 railGo） */
  if (target === 'platBlV1' && BL_PLATS.includes(key)) blPlat.value = key;
};

/* 掉店提醒「前往」：切账号管理页并展开权限分组（管理账号抽屉由 AccountManagement 监听同一桥打开） */
watch(shopAcctReq, (v) => {
  if (!v) return;
  page.value = 'permAcct';
  active.value = '账号管理';
  permissionOpen.value = true;
});

/* 子页跨页跳转（如市场商机操作列「全网搜索」、任务详情「详情」→商品创建）；商品创建键走 clickCreate 以同步展开侧边栏分组 */
const editStrategy = ref<StStrategy | undefined>();
provide('opsEditStrategy', (s: StStrategy | undefined) => { editStrategy.value = s; });
provide('opsGo', (target: PageKey) => {
  if (target === 'createTaobao' || target === 'createVideo' || target === 'createJm') clickCreate(target);
  else onSubnav(target, target);
});
/* 当前展示页下发：子页 Teleport 到 body 的悬浮件（市场商机设备悬浮球）仅在当页挂载，防 v-show 保活下漏到其它页 */
provide('opsPage', page);

/* 商品创建子项：高亮 + 切页 + 展开菜单（原版 setActive + showCreate） */
const clickCreate = (key: 'createTaobao' | 'createVideo' | 'createJm') => {
  active.value = key;
  showCreate(key);
};

const navCls = (key: PageKey) => `nav ${active.value === key ? 'active' : ''}`;
const pageCls = (key: PageKey) => `page ${page.value === key ? 'show' : ''}`;

/* 收起态点击分组：展开侧边栏并打开该组；展开态：正常收合切换 */
const toggleGroup = (key: 'product' | 'create' | 'permission' | 'automation' | 'appeal' | 'codeKb' | 'blLib') => {
  const open = key === 'product' ? productOpen : key === 'create' ? createOpen : key === 'automation' ? automationOpen : key === 'appeal' ? appealOpen : key === 'codeKb' ? codeKbOpen : key === 'blLib' ? blLibOpen : permissionOpen;
  if (collapsed.value) {
    open.value = true;
    toggleCollapsed();
  } else {
    open.value = !open.value;
  }
};

const permItems: { name: string; target?: PageKey }[] = [
  { name: '全平台黑品管理V2', target: 'platBlV2' },
  { name: '店铺管理', target: 'permShop' },
  { name: '账号管理', target: 'permAcct' },
  { name: '成员权限', target: 'permRbac' },
  { name: '成员管理', target: 'permMember' },
  { name: '部门管理', target: 'permDept' },
  { name: '角色管理', target: 'permRole' },
  { name: '运营组管理', target: 'permOpsGroup' },
];

/* 收起态路由图标悬浮气泡：展示路由名称，有二级路由则展示，点击跳转对应页面 */
interface RailSub { name: string; target?: PageKey; create?: 'createTaobao' | 'createVideo' | 'createJm' }
const railMenus: Record<string, { title: string; subs: RailSub[] }> = {
  jstGoods: { title: 'JST-商品库', subs: [{ name: 'JST-商品库', target: 'jstGoods' }] },
  dashboard: { title: '运营驾驶舱', subs: [{ name: '运营驾驶舱', target: 'dashboard' }] },
  operationManage: { title: '运营管理', subs: [{ name: '运营管理', target: 'operationManage' }] },
  product: { title: '商机中心', subs: [{ name: '全网搜索', target: 'search' }, { name: '内部商机', target: 'internal' }, { name: '上品推荐', target: 'recommend' }, { name: '竞对商机', target: 'motherLink' }, { name: '市场商机', target: 'market' }, { name: '竞价商品', target: 'bidding' }] },
  shopGoods: { title: '店铺商品', subs: [{ name: '店铺商品', target: 'shopGoods' }] },
  create: { title: '商品创建', subs: [{ name: '淘宝', create: 'createTaobao' }, { name: '视频号', create: 'createVideo' }, { name: '京麦', create: 'createJm' }] },
  taskCenter: { title: '任务中心', subs: [{ name: '任务中心', target: 'taskCenter' }] },
  strategy: { title: '商品策略', subs: [{ name: '商品策略', target: 'strategy' }] },
  automation: { title: '自动化中心', subs: [{ name: '自动化配置', target: 'move' }] },
  appeal: { title: '申诉中心', subs: [{ name: '评价申诉', target: 'reviewAppeal' }] },
  codeKb: { title: '系列编码知识库', subs: [{ name: '系列编码素材库', target: 'codeKbMaterial' }, { name: '素材发布', target: 'materialPub' }, { name: '采集任务管理', target: 'collectTask' }] },
  blLib: { title: '黑品库', subs: BL_PLATS.map((p) => ({ name: p, target: 'platBlV1' as PageKey })) },
  permission: { title: '设置', subs: permItems.map((p) => ({ name: p.name, target: p.target })) },
};
const railPop = ref<{ key: string; x: number; y: number } | null>(null);
let railTimer: number | undefined;
const railStay = () => { if (railTimer) { window.clearTimeout(railTimer); railTimer = undefined; } };
const railLeave = () => { railStay(); railTimer = window.setTimeout(() => { railPop.value = null; }, 150); };
const railEnter = (key: string, e: MouseEvent) => {
  if (!collapsed.value) return;
  railStay();
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  railPop.value = { key, x: r.right + 6, y: Math.min(r.top, window.innerHeight - 200) };
};
const railGo = (sub: RailSub) => {
  railPop.value = null;
  if (sub.create) clickCreate(sub.create);
  else if (sub.target) onSubnav(sub.name, sub.target);
  else onSubnav(sub.name);
};
watch(collapsed, () => { railPop.value = null; });

/* 消息通知点击跳转：切店铺商品 + 传定位令牌（列表页 watch 后按商品 ID 自动查询） */
const msgLocate = ref<{ id: string; ts: number } | null>(null);
const onMsgJump = (id: string) => {
  onSubnav('shopGoods', 'shopGoods');
  msgLocate.value = { id, ts: Date.now() };
};
/* 驾驶舱出单链接点图：同一桥跳店铺商品并按商品ID定位 */
provide('opsGoodsLocate', onMsgJump);
</script>

<template>
  <div class="ops-center app" :class="collapsed ? 'side-collapsed' : ''">
    <div class="ops-body">
      <aside class="side" :class="collapsed ? 'collapsed' : ''">
        <div class="side-head">
          <div class="ops-brand">
            <img class="ops-brand-logo" src="/logos/ops-logo.png" alt="" />
            <span class="ops-brand-name">智能运营中心</span>
          </div>
        </div>
        <div class="side-scroll">
          <div :class="navCls('jstGoods')" @click="onSubnav('jstGoods', 'jstGoods')" @mouseenter="railEnter('jstGoods', $event)" @mouseleave="railLeave()">
            <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l2.2-3.5h13.6L21 7" /><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 11h6" /></svg></span>
            <span class="nav-text">JST-商品库</span>
          </div>
          <div :class="navCls('dashboard')" @click="onSubnav('dashboard', 'dashboard')" @mouseenter="railEnter('dashboard', $event)" @mouseleave="railLeave()">
            <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg></span>
            <span class="nav-text">运营驾驶舱</span>
          </div>
          <div :class="navCls('operationManage')" @click="onSubnav('operationManage', 'operationManage')" @mouseenter="railEnter('operationManage', $event)" @mouseleave="railLeave()">
            <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M3 12h18" /></svg></span>
            <span class="nav-text">运营管理</span>
          </div>
          <div class="nav nav-parent" :class="productOpen ? 'open' : ''" @click.stop="toggleGroup('product')" @mouseenter="railEnter('product', $event)" @mouseleave="railLeave()">
            <div class="nav-left">
              <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.5" fill="currentColor" /></svg></span>
              <span class="nav-text">商机中心</span>
            </div>
            <span class="nav-arrow">▶</span>
          </div>
          <div class="subnav-wrap" :class="productOpen ? 'show' : ''">
            <div class="subnav" :class="active === 'search' ? 'active' : ''" @click.stop="onSubnav('search', 'search')">
              全网搜索
            </div>
            <div class="subnav" :class="active === 'internal' ? 'active' : ''" @click.stop="onSubnav('internal', 'internal')">
              内部商机
            </div>
            <div class="subnav" :class="active === 'recommend' ? 'active' : ''" @click.stop="onSubnav('recommend', 'recommend')">
              上品推荐
            </div>
            <div class="subnav" :class="active === 'motherLink' ? 'active' : ''" @click.stop="onSubnav('motherLink', 'motherLink')">
              竞对商机
            </div>
            <div class="subnav" :class="active === 'market' ? 'active' : ''" @click.stop="onSubnav('market', 'market')">
              市场商机
            </div>
            <div class="subnav" :class="active === 'bidding' ? 'active' : ''" @click.stop="onSubnav('bidding', 'bidding')">
              竞价商品
            </div>
          </div>
          <div :class="navCls('shopGoods')" @click="onSubnav('shopGoods', 'shopGoods')" @mouseenter="railEnter('shopGoods', $event)" @mouseleave="railLeave()">
            <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></svg></span>
            <span class="nav-text">店铺商品</span>
          </div>
          <div class="nav nav-parent" :class="createOpen ? 'open' : ''" @click.stop="toggleGroup('create')" @mouseenter="railEnter('create', $event)" @mouseleave="railLeave()">
            <div class="nav-left">
              <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 8v8" /><path d="M8 12h8" /></svg></span>
              <span class="nav-text">商品创建</span>
            </div>
            <span class="nav-arrow">▶</span>
          </div>
          <div class="subnav-wrap" :class="createOpen ? 'show' : ''">
            <!-- 平台路由 subnav 使用名称（用户定案：侧栏 tab 不用图标） -->
            <div class="subnav" :class="active === 'createTaobao' ? 'active' : ''" @click.stop="clickCreate('createTaobao')">淘宝</div>
            <div class="subnav" :class="active === 'createVideo' ? 'active' : ''" @click.stop="clickCreate('createVideo')">视频号</div>
            <div class="subnav" :class="active === 'createJm' ? 'active' : ''" @click.stop="clickCreate('createJm')">京麦</div>
          </div>
          <div :class="navCls('taskCenter')" @click="onSubnav('taskCenter', 'taskCenter')" @mouseenter="railEnter('taskCenter', $event)" @mouseleave="railLeave()">
            <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="m9 13 2 2 4-4" /></svg></span>
            <span class="nav-text">任务中心</span>
          </div>
          <div :class="navCls('strategy')" @click="onSubnav('strategy', 'strategy')" @mouseenter="railEnter('strategy', $event)" @mouseleave="railLeave()">
            <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18" /><path d="m7 14 4-4 3 3 5-6" /></svg></span>
            <span class="nav-text">商品策略</span>
          </div>
          <!-- AI助手入口已按用户指令屏蔽（2026-11-15）：页面组件与 section 保留，恢复时补回本 nav 与 railMenus 项 -->
          <div class="nav nav-parent" :class="automationOpen ? 'open' : ''" @click.stop="toggleGroup('automation')" @mouseenter="railEnter('automation', $event)" @mouseleave="railLeave()">
            <div class="nav-left">
              <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></svg></span>
              <span class="nav-text">自动化中心</span>
            </div>
            <span class="nav-arrow">▶</span>
          </div>
          <div class="subnav-wrap" :class="automationOpen ? 'show' : ''">
            <div class="subnav" :class="active === 'move' ? 'active' : ''" @click.stop="onSubnav('move', 'move')">
              自动化配置
            </div>
          </div>
          <div class="nav nav-parent" :class="appealOpen ? 'open' : ''" @click.stop="toggleGroup('appeal')" @mouseenter="railEnter('appeal', $event)" @mouseleave="railLeave()">
            <div class="nav-left">
              <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" /><path d="m9 12 2 2 4-4" /></svg></span>
              <span class="nav-text">申诉中心</span>
            </div>
            <span class="nav-arrow">▶</span>
          </div>
          <div class="subnav-wrap" :class="appealOpen ? 'show' : ''">
            <div class="subnav" :class="active === 'reviewAppeal' ? 'active' : ''" @click.stop="onSubnav('reviewAppeal', 'reviewAppeal')">
              评价申诉
            </div>
          </div>
          <div class="nav nav-parent" :class="codeKbOpen ? 'open' : ''" @click.stop="toggleGroup('codeKb')" @mouseenter="railEnter('codeKb', $event)" @mouseleave="railLeave()">
            <!-- 系列编码知识库：素材库 -->
            <div class="nav-left">
              <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.4" /><circle cx="18" cy="6" r="2.4" /><circle cx="12" cy="18" r="2.4" /><path d="M7.6 7.7 10.8 16" /><path d="M16.4 7.7 13.2 16" /><path d="M8.4 6h7.2" /></svg></span>
              <span class="nav-text">系列编码知识库</span>
            </div>
            <span class="nav-arrow">▶</span>
          </div>
          <div class="subnav-wrap" :class="codeKbOpen ? 'show' : ''">
            <div class="subnav" :class="page === 'codeKbMaterial' ? 'active' : ''" @click.stop="onSubnav('codeKbMaterial', 'codeKbMaterial')">
              系列编码素材库
            </div>
            <div class="subnav" :class="page === 'materialPub' ? 'active' : ''" @click.stop="onSubnav('materialPub', 'materialPub')">
              素材发布
            </div>
            <div class="subnav" :class="page === 'collectTask' ? 'active' : ''" @click.stop="onSubnav('collectTask', 'collectTask')">
              采集任务管理
            </div>
          </div>
          <div class="nav nav-parent" :class="blLibOpen ? 'open' : ''" @click.stop="toggleGroup('blLib')" @mouseenter="railEnter('blLib', $event)" @mouseleave="railLeave()">
            <!-- 黑品库：一级路由，二级为各平台名称，页内容为全平台黑品管理V1按平台收敛 -->
            <div class="nav-left">
              <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l2.2-3.5h13.6L21 7" /><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8.5 12.5h7" /><path d="M8.5 16h4" /></svg></span>
              <span class="nav-text">黑品库</span>
            </div>
            <span class="nav-arrow">▶</span>
          </div>
          <div class="subnav-wrap" :class="blLibOpen ? 'show' : ''">
            <div
              v-for="p in BL_PLATS"
              :key="p"
              class="subnav"
              :class="page === 'platBlV1' && blPlat === p ? 'active' : ''"
              @click.stop="onSubnav(p, 'platBlV1')"
            >
              {{ p }}
            </div>
          </div>
          <div class="nav nav-parent" :class="permissionOpen ? 'open' : ''" @click.stop="toggleGroup('permission')" @mouseenter="railEnter('permission', $event)" @mouseleave="railLeave()">
            <div class="nav-left">
              <span class="nav-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.4-2.9 7.5-7 9-4.1-1.5-7-4.6-7-9V6Z" /><path d="m9.3 11.8 2 2 3.4-3.6" /></svg></span>
              <span class="nav-text">设置</span>
              <!-- 掉店未读徽标：离线账号数 > 0 时展示，提醒及时处理 -->
              <span v-if="amOfflineCount" class="ops-nav-badge" :title="`${amOfflineCount} 个账号掉线，请及时处理`">{{ amOfflineCount }}</span>
            </div>
            <span class="nav-arrow">▶</span>
          </div>
          <div class="subnav-wrap" :class="permissionOpen ? 'show' : ''">
            <div
              v-for="item in permItems"
              :key="item.name"
              class="subnav"
              :class="active === item.name ? 'active' : ''"
              @click.stop="onSubnav(item.name, item.target)"
            >
              {{ item.name }}
              <span v-if="item.name === '账号管理' && amOfflineCount" class="ops-nav-badge" :title="`${amOfflineCount} 个账号掉线，请及时处理`">{{ amOfflineCount }}</span>
            </div>
          </div>
        </div>
        <div class="side-foot">
          <button
            type="button"
            class="ops-side-toggle"
            :class="collapsed ? 'is-collapsed' : ''"
            :title="collapsed ? '展开侧边栏' : '收起侧边栏'"
            @click="toggleCollapsed()"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <div class="side-version">客户端 v1.0.1</div>
        </div>
      </aside>

      <div class="ops-right">
        <div class="ops-topbar"><div class="ops-topbar-left"><PlatLoginEntry /><ShopLoginAlert /></div><RunningTaskBadge /><MsgBell @jump="onMsgJump" /></div>
        <main class="main">
        <div class="content">
          <section :class="pageCls('jstGoods')">
            <JstGoodsPage />
          </section>
          <section :class="pageCls('dashboard')">
            <DashboardPage />
          </section>
          <section :class="pageCls('internal')">
            <InternalPage />
          </section>
          <section :class="pageCls('recommend')">
            <RecommendPage />
          </section>
          <section :class="pageCls('motherLink')">
            <MotherLinkPage />
          </section>
          <section :class="pageCls('market')">
            <MarketPage />
          </section>
          <section :class="pageCls('bidding')">
            <BiddingPage />
          </section>
          <section :class="pageCls('search')">
            <SearchPage />
          </section>
          <section :class="pageCls('operationManage')">
            <OperationManagePage />
          </section>
          <section :class="pageCls('shopGoods')">
            <ShopGoodsPage :locate="msgLocate" />
          </section>
          <section :class="pageCls('createTaobao')">
            <CreateProductPage />
          </section>
          <section :class="pageCls('createVideo')">
            <CreateProductPage video />
          </section>
          <section :class="pageCls('createJm')">
            <CreateProductPage jm />
          </section>
          <section :class="pageCls('strategy')">
            <StrategyPage />
          </section>
          <section :class="pageCls('strategyForm')">
            <StrategyDrawer :edit-data="editStrategy" @back="onSubnav('strategy', 'strategy')" />
          </section>
          <section :class="pageCls('aiAssistant')">
            <AiAssistantPage />
          </section>
          <section :class="pageCls('taskCenter')">
            <TaskCenterPage />
          </section>
          <section :class="pageCls('move')">
            <MovePage />
          </section>
          <section :class="pageCls('permRbac')">
            <MemberPermissionPage />
          </section>
          <section :class="pageCls('permMember')">
            <div class="page-header">
              <div class="page-title">
                <p>组织成员 · 角色与账号状态</p>
              </div>
            </div>
            <div class="pm-page pm-embed">
              <MemberManagement />
            </div>
          </section>
          <section :class="pageCls('permShop')">
            <ShopManagement />
          </section>
          <section :class="pageCls('platBlV1')">
            <PlatformBlacklistV1 :platform="blPlat" />
          </section>
          <section :class="pageCls('platBlV2')">
            <PlatformBlacklistV2 />
          </section>
          <section :class="pageCls('permAcct')">
            <AccountManagement />
          </section>
          <section :class="pageCls('permDept')">
            <div class="pm-page pm-embed">
              <DepartmentManagement />
            </div>
          </section>
          <section :class="pageCls('permRole')">
            <div class="page-header">
              <div class="page-title">
                <p>角色分组与功能权限配置</p>
              </div>
            </div>
            <div class="pm-page pm-embed">
              <RolePermission />
            </div>
          </section>
          <section :class="pageCls('permOpsGroup')">
            <div class="pm-page pm-embed">
              <OpsGroupManagement />
            </div>
          </section>
          <section :class="pageCls('reviewAppeal')">
            <ReviewAppealPage />
          </section>
          <section :class="pageCls('codeKbMaterial')">
            <CodeKbMaterial />
          </section>
          <section :class="pageCls('collectTask')">
            <CollectTaskPage />
          </section>
          <section :class="pageCls('materialPub')">
            <MaterialPubPage />
          </section>
        </div>
        </main>
      </div>
    </div>

    <!-- 收起态路由图标悬浮气泡：路由名 + 二级路由（有则展示），点击跳转 -->
    <Teleport to="body">
      <div
        v-if="railPop && collapsed && railMenus[railPop.key]"
        class="ops-rail-pop"
        :style="{ left: `${railPop.x}px`, top: `${railPop.y}px` }"
        @mouseenter="railStay()"
        @mouseleave="railLeave()"
      >
        <div v-if="railMenus[railPop.key].subs.length !== 1" class="rp-title">{{ railMenus[railPop.key].title }}</div>
        <button
          v-for="s in railMenus[railPop.key].subs"
          :key="s.name"
          type="button"
          class="rp-item"
          :class="active === s.name ? 'on' : ''"
          @click="railGo(s)"
        >
          {{ s.name }}
        </button>
      </div>
    </Teleport>
  </div>
</template>
