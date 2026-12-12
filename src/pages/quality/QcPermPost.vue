<script setup lang="ts">
/* ---------- 权限管理 · 岗位管理（品控-线上）----------
   岗位定在部门下：每个部门有自己的岗位清单，子部门继承上级部门岗位；
   岗位清单写死（类型×职级＋内置超级管理员），不提供新增/删除岗位；
   适用部门可在配置态调整（至少保留一个），内置超级管理员为全局岗位（全部部门可用）。
   点「权限配置」在同页内切换到配置态（非独立路由）：操作权限与数据查看权限双维同屏呈现，
   查看即编辑态本身，保存落内存；超级管理员内置只读。 */
import { computed, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import MultiSelect from '../../components/MultiSelect.vue';
import { pushToast } from '../../components/toast';
import {
  SCOPES, TYPE_COLOR, depts, deptPath, grantedLeaves, members, modulesOfPost, opActsOf, posts, postsOfDept, viewActsOf,
  type PermLeaf, type Post,
} from './qcPermData';

/* 部门页签：各部门列出定在其下的岗位（子部门含继承）；「全局」页签列全局岗位（适用部门为空） */
const GLOBAL_KEY = 'global';
const selDept = ref<string>(depts[0]?.id ?? GLOBAL_KEY);
const tabPosts = (key: string) => key === GLOBAL_KEY
  ? posts.filter((p) => !p.deptIds.length)
  : postsOfDept(key).filter((p) => p.deptIds.length);
const tabs = computed(() => [
  ...depts.map((d) => ({ key: d.id, label: deptPath(d.id), count: tabPosts(d.id).length })),
  { key: GLOBAL_KEY, label: '全局', count: tabPosts(GLOBAL_KEY).length },
]);
const listPosts = computed(() => tabPosts(selDept.value));
watch(() => depts.length, () => {
  if (selDept.value !== GLOBAL_KEY && !depts.some((d) => d.id === selDept.value)) selDept.value = depts[0]?.id ?? GLOBAL_KEY;
});

/* 同页两态：list＝岗位列表；cfg＝选中岗位的权限配置（编辑与查看同屏，不拆路由） */
const cur = ref<Post | null>(null);

const memberCount = (p: Post) => members.filter((m) => m.posts.includes(p.id)).length;
const permCount = (p: Post) => grantedLeaves(p).length;
const summaryOf = (p: Post) => grantedLeaves(p).map((l) => `${l.name}(${p.ops[l.key].join('/')})`).join('、') || '未授予任何操作权限';

const openCfg = (p: Post) => { cur.value = p; };
const back = () => { cur.value = null; };

/* 适用部门编辑：部门路径多选 ↔ 部门 id；清空拦截（岗位至少归属一个部门） */
const deptOpts = computed(() => depts.map((d) => deptPath(d.id)));
const curDeptPaths = computed(() => (cur.value ? cur.value.deptIds.map((id) => deptPath(id)).filter(Boolean) : []));
const setCurDepts = (paths: string[]) => {
  const p = cur.value;
  if (!p || p.builtin) return;
  if (!paths.length) return pushToast('至少保留一个适用部门');
  p.deptIds = depts.filter((d) => paths.includes(deptPath(d.id))).map((d) => d.id);
};

const cfgMods = computed(() => (cur.value ? modulesOfPost(cur.value) : []));
const hasOp = (lf: PermLeaf, act: string) => !!cur.value && (cur.value.ops[lf.key] ?? []).includes(act);
/* 约束② 操作蕴含查看：勾任一动作必带查看；取消查看清空该节点全部动作 */
const toggleOp = (lf: PermLeaf, act: string) => {
  const p = cur.value;
  if (!p || p.builtin) return;
  const curActs = p.ops[lf.key] ?? [];
  if (curActs.includes(act)) {
    p.ops[lf.key] = act === '查看' ? [] : curActs.filter((a) => a !== act);
  } else {
    const next = [...curActs, act];
    if (!next.includes('查看')) next.push('查看');
    p.ops[lf.key] = next;
  }
};
/* 约束③ 管理数据范围 ⊆ 查看数据范围 */
const vscopeOf = (lf: PermLeaf) => cur.value?.vscope[lf.key] ?? '仅本人';
const mscopeOf = (lf: PermLeaf) => cur.value?.mscope[lf.key] ?? '仅本人';
const scopeReady = (lf: PermLeaf) => hasOp(lf, '查看');
const mscopeOpts = (lf: PermLeaf) => [...SCOPES].slice(0, SCOPES.indexOf(vscopeOf(lf)) + 1);
const setVScope = (lf: PermLeaf, v: string) => {
  const p = cur.value;
  if (!p || p.builtin || !scopeReady(lf)) return;
  p.vscope[lf.key] = v as typeof SCOPES[number];
  if (SCOPES.indexOf(p.mscope[lf.key]) > SCOPES.indexOf(v)) p.mscope[lf.key] = v as typeof SCOPES[number];
};
const setMScope = (lf: PermLeaf, v: string) => {
  const p = cur.value;
  if (!p || p.builtin || !scopeReady(lf)) return;
  p.mscope[lf.key] = v as typeof SCOPES[number];
};
const save = () => { pushToast('岗位权限配置已保存'); };
</script>

<template>
  <div class="qc-perm-postpage">
    <!-- 岗位列表 -->
    <template v-if="!cur">
      <div class="qc-perm-plhd">
        <span class="qc-perm-pltitle">岗位列表 {{ posts.length }}</span>
        <span class="qc-perm-plnote">岗位定在部门下，子部门继承上级部门岗位；岗位按类型×职级内置写死，不可新增/删除</span>
      </div>
      <div class="qc-perm-pltabs">
        <button
          v-for="t in tabs" :key="t.key" type="button"
          class="qc-perm-pltab" :class="{ on: selDept === t.key }"
          @click="selDept = t.key"
        >
          {{ t.label }}<span class="qc-perm-pltabn">{{ t.count }}</span>
        </button>
      </div>
      <table class="qc-au-tbl qc-perm-pltbl">
        <thead>
          <tr>
            <th style="width: 200px">岗位名称</th>
            <th style="width: 160px">基础信息</th>
            <th>权限概括</th>
            <th style="width: 110px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in listPosts" :key="p.id">
            <td>
              <div class="qc-perm-plnamerow">
                <span class="qc-perm-plname">{{ p.name }}</span>
                <span v-if="p.level" class="qc-perm-pllvl">{{ p.level }}</span>
                <span v-if="p.builtin" class="qc-perm-builtin">默认</span>
              </div>
              <div class="qc-perm-pldepts" :title="p.deptIds.map((id) => deptPath(id)).filter(Boolean).join('、')">
                {{ p.deptIds.length ? p.deptIds.map((id) => deptPath(id)).filter(Boolean).join('、') : '全部部门' }}
              </div>
            </td>
            <td class="qc-perm-plbase">{{ memberCount(p) }}人 {{ permCount(p) }}个权限</td>
            <td class="qc-perm-plsum" :title="summaryOf(p)">{{ summaryOf(p) }}</td>
            <td>
              <div class="qc-au-ops">
                <a @click="openCfg(p)">权限配置</a>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <!-- 权限配置：操作权限＋数据查看权限同屏 -->
    <template v-else>
      <div class="qc-perm-cfghd">
        <button type="button" class="qc-perm-back" @click="back">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
          返回岗位列表
        </button>
        <div class="qc-perm-cfgtitle">
          <span class="qc-perm-cfgname">{{ cur.name }}</span>
          <span class="qc-perm-cfgtag" :style="{ color: TYPE_COLOR[cur.type], background: `${TYPE_COLOR[cur.type]}14` }">
            {{ cur.type }}<template v-if="cur.level"> · {{ cur.level }}</template>
          </span>
          <span v-if="cur.builtin" class="qc-perm-builtin">默认</span>
        </div>
        <p class="qc-perm-cfgdesc">{{ cur.desc }}</p>
        <div class="qc-perm-cfgdepts">
          <span class="qc-perm-cfgdeptslabel">适用部门</span>
          <span v-if="cur.builtin" class="qc-perm-gscope">全局岗位，全部部门可用</span>
          <MultiSelect
            v-else
            class-name="sg-select qc-perm-deptsel"
            :options="deptOpts"
            :value="curDeptPaths"
            placeholder="请选择适用部门"
            @change="setCurDepts"
          />
        </div>
      </div>

      <div class="qc-perm-cfgcols">
        <span class="c-leaf">功能</span>
        <span class="c-vscope">查看数据权限</span>
        <span class="c-mscope">管理数据权限</span>
        <span class="c-acts">功能权限</span>
      </div>
      <div v-for="{ mod, leaves } in cfgMods" :key="mod.key" class="qc-perm-mod">
        <div class="qc-perm-modhd">{{ mod.name }}</div>
        <div v-for="lf in leaves" :key="lf.key" class="qc-perm-leafrow">
          <span class="c-leaf">
            <span class="qc-perm-leafname">{{ lf.name }}</span>
            <span class="qc-perm-leafdom">{{ lf.domain }}</span>
          </span>
          <!-- 约束④ 配置类节点数据无个人归属：范围恒为全局数据，不参与两档配置 -->
          <span v-if="lf.kind === 'config'" class="c-vscope span2 qc-perm-gscope">全局数据</span>
          <template v-else>
            <span class="c-vscope">
              <BubbleSelect
                class-name="sg-select qc-perm-scopesel"
                :options="[...SCOPES]"
                :value="scopeReady(lf) ? vscopeOf(lf) : '未开通查看'"
                :disabled="cur.builtin || !scopeReady(lf)"
                @change="(v: string) => setVScope(lf, v)"
              />
            </span>
            <span class="c-mscope">
              <BubbleSelect
                class-name="sg-select qc-perm-scopesel"
                :options="mscopeOpts(lf)"
                :value="scopeReady(lf) ? mscopeOf(lf) : '未开通查看'"
                :disabled="cur.builtin || !scopeReady(lf)"
                @change="(v: string) => setMScope(lf, v)"
              />
            </span>
          </template>
          <span class="c-acts qc-perm-acts">
            <span class="qc-perm-actgrp">
              <i class="qc-perm-acttag">查看类</i>
              <label v-for="act in viewActsOf(lf)" :key="act" class="qc-perm-act" :class="{ on: hasOp(lf, act), ro: cur.builtin }">
                <input type="checkbox" :checked="hasOp(lf, act)" :disabled="cur.builtin" @change="toggleOp(lf, act)">
                {{ act }}
              </label>
            </span>
            <span v-if="opActsOf(lf).length" class="qc-perm-actgrp">
              <i class="qc-perm-acttag">操作类</i>
              <label v-for="act in opActsOf(lf)" :key="act" class="qc-perm-act" :class="{ on: hasOp(lf, act), ro: cur.builtin }">
                <input type="checkbox" :checked="hasOp(lf, act)" :disabled="cur.builtin" @change="toggleOp(lf, act)">
                {{ act }}
              </label>
            </span>
          </span>
        </div>
      </div>

      <div class="qc-perm-cfgfoot">
        <button type="button" class="sg-btn primary sm" :disabled="cur.builtin" @click="save">保存配置</button>
        <span v-if="cur.builtin" class="qc-perm-rohint">超级管理员为内置默认岗位，权限不可修改</span>
        <span v-else class="qc-perm-rohint">查看类动作随查看数据范围、操作类动作随管理数据范围；管理数据范围不超过查看数据范围</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.qc-perm-postpage { display: flex; flex-direction: column; gap: 14px; }
.qc-perm-plhd { display: flex; align-items: baseline; gap: 12px; }
.qc-perm-pltitle { font-size: 16px; font-weight: 600; color: var(--color-text-1); }
.qc-perm-plnote { font-size: 12px; color: #8b92a1; }
.qc-perm-pltbl { table-layout: fixed; background: #fff; border: 1px solid #eef1f6; border-radius: 12px; overflow: hidden; }
.qc-perm-pltabs { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 36px; padding: 2px 2px 0; }
.qc-perm-pltab { border: 0; background: none; padding: 0; font-size: 14px; color: #445066; cursor: pointer; }
.qc-perm-pltab:hover { color: var(--color-primary); }
.qc-perm-pltab.on { color: var(--color-primary); font-weight: 500; }
.qc-perm-pltabn { margin-left: 6px; font-size: 12px; font-weight: 400; color: #8b92a1; }
.qc-perm-plnamerow { display: flex; align-items: center; }
.qc-perm-plname { font-size: 13px; font-weight: 500; color: var(--color-text-1); }
.qc-perm-pldepts { margin-top: 2px; font-size: 11px; color: #8b92a1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.qc-perm-pllvl { margin-left: 6px; font-size: 11px; color: #8b92a1; background: #f2f4f8; border-radius: 5px; padding: 1px 6px; }
.qc-perm-builtin { margin-left: 6px; font-size: 11px; color: #8b92a1; background: #f2f4f8; border-radius: 5px; padding: 1px 6px; }
.qc-perm-plbase { font-size: 13px; color: var(--color-text-2); }
.qc-perm-plsum { font-size: 12px; color: var(--color-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.qc-perm-pltbl .qc-au-ops a { white-space: nowrap; }

.qc-perm-cfghd { display: flex; flex-direction: column; gap: 6px; }
.qc-perm-back { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; border: 0; background: none; padding: 0; font-size: 12px; color: #8b92a1; cursor: pointer; }
.qc-perm-back:hover { color: var(--color-primary); }
.qc-perm-cfgtitle { display: flex; align-items: center; gap: 8px; }
.qc-perm-cfgname { font-size: 16px; font-weight: 600; color: var(--color-text-1); }
.qc-perm-cfgtag { font-size: 12px; border-radius: 6px; padding: 2px 8px; }
.qc-perm-cfgdesc { margin: 0; font-size: 12px; color: #8b92a1; }
.qc-perm-cfgdepts { display: flex; align-items: center; gap: 10px; margin-top: 2px; }
.qc-perm-cfgdeptslabel { flex: none; font-size: 12px; color: #8b92a1; }
.qc-perm-deptsel { width: 320px; }

.qc-perm-cfgcols, .qc-perm-leafrow { display: grid; grid-template-columns: 200px 150px 150px 1fr; gap: 12px; align-items: center; }
.qc-perm-cfgcols { padding: 0 12px; font-size: 12px; color: #8b92a1; }
.qc-perm-mod { border: 1px solid #eef1f6; border-radius: 10px; overflow: hidden; background: #fff; }
.qc-perm-modhd { padding: 8px 12px; background: #f8fafc; border-bottom: 1px solid #eef1f6; font-size: 13px; font-weight: 600; color: var(--color-text-1); }
.qc-perm-leafrow { padding: 8px 12px; }
.qc-perm-leafrow + .qc-perm-leafrow { border-top: 1px solid #f2f4f8; }
.qc-perm-leafname { font-size: 13px; color: var(--color-text-2); }
.qc-perm-leafdom { margin-left: 6px; font-size: 11px; color: #8b92a1; background: #eef1f6; border-radius: 5px; padding: 1px 6px; }
.qc-perm-gscope { font-size: 12px; color: #8b92a1; }
.span2 { grid-column: span 2; }
.qc-perm-acts { display: flex; flex-wrap: wrap; gap: 6px 18px; }
.qc-perm-actgrp { display: inline-flex; align-items: center; gap: 6px; }
.qc-perm-acttag { flex: none; font-style: normal; font-size: 11px; color: #8b92a1; }
.qc-perm-act { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--color-text-2); background: #f5f7fa; border-radius: 6px; padding: 3px 8px; cursor: pointer; }
.qc-perm-act.on { background: #eef4ff; color: var(--color-primary); }
.qc-perm-act.ro { cursor: not-allowed; opacity: .8; }
.qc-perm-act input { accent-color: var(--color-primary); }
.qc-perm-scopesel { width: 130px; }
.qc-perm-cfgfoot { display: flex; align-items: center; gap: 10px; padding-top: 14px; border-top: 1px solid #f2f4f8; }
.qc-perm-rohint { font-size: 12px; color: #8b92a1; }
</style>
