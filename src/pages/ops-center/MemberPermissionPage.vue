<script setup lang="ts">
/* ---------- 成员权限：RBAC 权限模型统一配置入口 ----------
   顶部平台切换：系统服务多平台运营，成员/岗位按平台隔离配置（切换平台重挂载，各平台工作态互不串档）；
   头部 tab 切换 成员管理（成员＋部门合并视图）/ 岗位管理（原角色管理，编辑岗位权限）；
   成员列表默认空：不再同步钉钉组织，成员在部门内添加并选择岗位。 */
import { ref } from 'vue';
import MemberDeptUnified from '../permission/MemberDeptUnified.vue';
import PostManagement from '../permission/PostManagement.vue';

/* 在做平台（同黑品库口径）：成员/岗位均在此平台范围内添加与管理 */
const RBAC_PLATS = ['淘宝', '天猫', '京喜', '视频号', '得物'] as const;
type RbacPlat = (typeof RBAC_PLATS)[number];
const plat = ref<RbacPlat>('淘宝');

const RBAC_TABS = ['成员管理', '岗位管理'] as const;
type RbacTab = (typeof RBAC_TABS)[number];
const tab = ref<RbacTab>('成员管理');
</script>

<template>
  <div class="pm-page rbac-page">
    <!-- 整入口合并为一个大白卡模块（用户指定）：平台行＋下划线 tab 进模块头，工作区铺满模块体 -->
    <div class="rbac-module">
      <div class="rbac-module-head">
        <!-- 平台切换（纯文字 tab，图一式）：区分多平台运营，下方成员/岗位均归属所选平台 -->
        <div class="rbac-plats">
          <button
            v-for="p in RBAC_PLATS"
            :key="p"
            type="button"
            class="rbac-plat"
            :class="{ active: plat === p }"
            @click="plat = p"
          >{{ p }}</button>
        </div>

        <!-- 头部 tab：成员管理（成员＋部门合并）/ 岗位管理（下划线式，同运营中心页级 tab） -->
        <div class="sg-tabs rbac-tabs">
          <button
            v-for="t in RBAC_TABS"
            :key="t"
            type="button"
            class="sg-tab"
            :class="{ active: tab === t }"
            @click="tab = t"
          >{{ t }}</button>
        </div>
      </div>

      <!-- 两个组件根为 fragment（workspace＋弹窗兄弟），v-show 无法挂组件根，故各裹一层 display:contents 槽位保活切换；
           :key 挂平台：切换平台重挂载，各平台筛选/选中态隔离 -->
      <div v-show="tab === '成员管理'" class="rbac-slot">
        <MemberDeptUnified :key="plat" />
      </div>
      <div v-show="tab === '岗位管理'" class="rbac-slot">
        <PostManagement :key="plat" />
      </div>
    </div>
  </div>
</template>

<style>
/* 平台切换纯文字 tab（用户指定图一式）：无胶囊容器、无下划线；选中＝主题色文字、未选近黑，悬浮着主题色 */
.rbac-page .rbac-plats { display: flex; gap: 32px; align-items: center; margin-bottom: 12px; }
.rbac-page .rbac-plats .rbac-plat { height: 30px; padding: 0; border: 0; background: none; font-size: 14px; color: #191919; cursor: pointer; white-space: nowrap; }
.rbac-page .rbac-plats .rbac-plat:hover { color: #08b8a8; }
.rbac-page .rbac-plats .rbac-plat.active { background: none; color: #08b8a8; font-weight: var(--fw-medium); box-shadow: none; }
/* 槽位不产生盒子：workspace 仍为 .pm-page 直接 flex 子项，布局与单路由态一致 */
.rbac-page .rbac-slot { display: contents; }
/* 单一大白卡模块：平台行＋下划线 tab 收于模块头（发丝线分隔），工作区铺满模块体；模块 overflow 裁圆角 */
.rbac-page .rbac-module { flex: 1; min-height: 0; display: flex; flex-direction: column; background: var(--white); border: 1px solid #e8ebf1; border-radius: 16px; box-shadow: 0 8px 28px rgba(26, 34, 56, 0.05); overflow: hidden; }
.rbac-page .rbac-module-head { padding: 14px 20px 0; border-bottom: 1px solid #e8ebf1; }
.rbac-page .rbac-module-head .rbac-plats { margin-bottom: 8px; }
.rbac-page .rbac-module-head .sg-tabs { border-bottom: 0; margin-bottom: 0; }
/* 工作区不再自成卡片：透明贴边，树面板底色与分隔线保留 */
.ops-center .rbac-page .rbac-module .workspace { background: transparent; border: 0; border-radius: 0; box-shadow: none; }
</style>
