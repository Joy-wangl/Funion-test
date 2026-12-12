<script setup lang="ts">
/* ---------- 店铺违规稽查（命中问题管理 · 第二 tab）：违规类型 × 处理结果 部门配置
 * 场景配置 V2 同构左右卡布局：左=违规类型卡栏（搜索＋配置状态筛选＋命中数排序＋卡头⋮编辑责任部门，类型名不可改）；
 * 右=类型头＋处理结果卡（启停/口径提示/责任部门空心标恒与大类一致＋关注部门标/编辑弹窗）；
 * 编辑弹窗同命中问题管理：责任部门只读随大类，关注部门多选可改；
 * 类型与档位沿用违规监控归一口径（10 大类 × 7 档），命中数同源 QC_VIOLATIONS，配置本地持久化 ---------- */
import { computed, ref } from 'vue';
import { DEPT_COLOR, QC_DEPTS } from './qcCenterData';
import { VIO_SEVERITY, VIO_TYPES } from './qcViolationData';
import { loadVioCfg, saveVioCfg, vioResHits, vioTypeConfigured, vioTypeHits, VIO_RES_DESC, VIO_TYPE_DESC, type VioCfgMap } from './qcViolationCfgData';
import { pushToast } from '../../components/toast';
import MultiSelect from '../../components/MultiSelect.vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import Modal from '../../components/Modal.vue';
import MoreActions, { type MoreActionItem } from '../../components/MoreActions.vue';
/* 复用知识库共享样式与场景配置 V2 左右卡布局（同商品信息稽查 tab） */
import '../knowledge/KbForm.css';
import '../knowledge/Knowledge.css';
import '../knowledge/SceneConfig.css';
import '../knowledge/SceneConfigV2.css';

const cfg = ref<VioCfgMap>(loadVioCfg());
const persist = () => saveVioCfg(cfg.value);
const active = ref<string>(VIO_TYPES[0]);
const curCfg = computed(() => cfg.value[active.value]!);

/* 左栏：类型搜索（名称/责任部门/关注部门）＋配置状态筛选＋命中数排序 */
const typeQ = ref('');
const CFG_FILTERS = ['全部', '已配置', '未配置'] as const;
type CfgFilter = (typeof CFG_FILTERS)[number];
const fCfg = ref<CfgFilter>('全部');
const SORTS = ['命中数 ↓', '命中数 ↑'] as const;
const sort = ref<string>(SORTS[0]);
const typeDeptsOf = (t: string): string[] => {
  const c = cfg.value[t]!;
  return [...new Set([...c.depts, ...VIO_SEVERITY.flatMap((s) => c.res[s]!.watch)])];
};
const visibleTypes = computed(() => {
  const kw = typeQ.value.trim();
  const list = VIO_TYPES.filter((t) => {
    const c = cfg.value[t]!;
    if (fCfg.value !== '全部' && vioTypeConfigured(c) !== (fCfg.value === '已配置')) return false;
    return !kw || t.includes(kw) || typeDeptsOf(t).some((d) => d.includes(kw));
  });
  const dir = sort.value === SORTS[1] ? -1 : 1;
  return [...list].sort((a, b) => dir * ((vioTypeHits[b] ?? 0) - (vioTypeHits[a] ?? 0)) || VIO_TYPES.indexOf(a) - VIO_TYPES.indexOf(b));
});

/* 右栏：处理结果搜索＋部门筛选＋启停筛选 */
const resQ = ref('');
const DEPT_ALL = '全部部门';
const fDept = ref(DEPT_ALL);
const ON_FILTERS = ['全部', '启用', '停用'] as const;
type OnFilter = (typeof ON_FILTERS)[number];
const fOn = ref<OnFilter>('全部');
/** 结果生效部门＝责任部门（恒与大类一致）＋关注部门 */
const resultDepts = (sev: string): string[] => [...new Set([...curCfg.value.depts, ...curCfg.value.res[sev]!.watch])];
/** 关注部门标与责任部门标去重：已在责任部门展示的关注部门不重复出标 */
const watchExtra = (sev: string): string[] => curCfg.value.res[sev]!.watch.filter((d) => !curCfg.value.depts.includes(d));
const visibleRes = computed(() => {
  const kw = resQ.value.trim();
  return VIO_SEVERITY.filter((s) => {
    const r = curCfg.value.res[s]!;
    if (fOn.value !== '全部' && (fOn.value === '启用') !== r.on) return false;
    if (fDept.value !== DEPT_ALL && !resultDepts(s).includes(fDept.value)) return false;
    return !kw || s.includes(kw) || (VIO_RES_DESC[s] ?? '').includes(kw);
  });
});
const typeHits = computed(() => vioTypeHits[active.value] ?? 0);

/* 责任部门标：左栏类型卡实心、右栏结果卡元信息行空心（色档同概览 DEPT_COLOR） */
const deptColor = (d: string) => DEPT_COLOR[d] ?? '#65758b';
const deptSolid = (d: string) => ({ background: `${deptColor(d)}1a`, color: deptColor(d) });
const deptHollow = (d: string) => ({ background: '#fff', border: `1px solid ${deptColor(d)}`, color: deptColor(d) });

/* ---------- 类型⋮编辑：仅责任部门可改（类型名不可更改），保存静默持久＋toast ---------- */
const typeEdit = ref<string | null>(null);
const typeDeptsDraft = ref<string[]>([]);
const openTypeEdit = (t: string) => {
  typeEdit.value = t;
  typeDeptsDraft.value = [...cfg.value[t]!.depts];
};
const saveTypeEdit = () => {
  if (!typeEdit.value) return;
  cfg.value[typeEdit.value]!.depts = [...typeDeptsDraft.value];
  persist();
  pushToast(`已保存 ${typeEdit.value} 责任部门`);
  typeEdit.value = null;
};
const typeMenu = (t: string): MoreActionItem[] => [{ label: '编辑', onClick: () => openTypeEdit(t) }];

/* ---------- 结果编辑弹窗：责任部门只读随大类；关注部门多选可改 ---------- */
const resEdit = ref<string | null>(null);
const watchDraft = ref<string[]>([]);
const openResEdit = (sev: string) => {
  resEdit.value = sev;
  watchDraft.value = [...curCfg.value.res[sev]!.watch];
};
const saveResEdit = () => {
  if (!resEdit.value) return;
  curCfg.value.res[resEdit.value]!.watch = [...watchDraft.value];
  persist();
  pushToast(`已保存「${resEdit.value}」关注部门`);
  resEdit.value = null;
};
const toggleRes = (sev: string) => {
  const r = curCfg.value.res[sev]!;
  r.on = !r.on;
  persist();
  pushToast(r.on ? `已启用 ${sev}` : `已停用 ${sev}`);
};
</script>

<template>
  <div class="qc-hm-wrap">
    <!-- 左栏：违规类型卡（名称+命中数＋⋮编辑部门＋口径摘要＋责任部门实心标/未配置灰标） -->
    <aside class="sc2-rail">
      <div class="sc2-rail-head">
        <span class="kb-kwwrap" style="flex: 1; min-width: 0;">
          <input v-model="typeQ" class="kb-input" placeholder="搜索违规类型 / 责任部门">
          <button v-if="typeQ" type="button" class="kb-clear" title="清除" @click="typeQ = ''">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div class="vc-rail-filter">
        <button
          v-for="f in CFG_FILTERS" :key="f" type="button"
          class="sc2-fchip" :class="{ active: fCfg === f }"
          @click="fCfg = f"
        >{{ f }}</button>
        <BubbleSelect class-name="vc-sort" :value="sort" :options="[...SORTS]" @change="(v: string) => (sort = v)" />
      </div>
      <div class="sc2-rail-list">
        <div
          v-for="t in visibleTypes" :key="t"
          class="sc2-type-card" :class="{ active: active === t }"
          @click="active = t"
        >
          <div class="sc2-tc-head">
            <b :title="t">{{ t }}</b>
            <span class="sc2-tc-count">命中 {{ (vioTypeHits[t] ?? 0).toLocaleString() }}</span>
            <MoreActions dot vertical :items="typeMenu(t)" />
          </div>
          <p class="qc-hm-cat-desc">{{ VIO_TYPE_DESC[t] }}</p>
          <div class="sc2-tc-chips">
            <em v-for="d in cfg[t]!.depts" :key="d" class="qc-hm-dept" :style="deptSolid(d)" :title="`责任部门：${d}`">{{ d }}</em>
            <em v-if="!cfg[t]!.depts.length" class="qc-hm-dept vc-dept-none">未配置</em>
          </div>
        </div>
        <div v-if="!visibleTypes.length" class="kb-empty">无匹配违规类型</div>
      </div>
    </aside>

    <!-- 右栏：类型头＋处理结果归属头＋状态筛选＋结果卡流（编辑弹窗维护关注部门） -->
    <main class="sc2-main">
      <div class="sc2-main-head">
        <div>
          <b>{{ active }}</b>
          <span class="s">同步自平台违规记录 · 共 {{ VIO_SEVERITY.length }} 档处理结果 · 命中 {{ typeHits.toLocaleString() }}</span>
        </div>
      </div>
      <div class="vc-res-head">
        <span class="vc-res-title">处理结果归属</span>
        <span class="vc-res-count">{{ visibleRes.length }}/{{ VIO_SEVERITY.length }}</span>
        <BubbleSelect class-name="vc-res-dept" :value="fDept" :options="[DEPT_ALL, ...QC_DEPTS]" @change="(v: string) => (fDept = v)" />
        <span class="kb-kwwrap vc-res-search">
          <input v-model="resQ" class="kb-input" placeholder="搜索处理结果">
          <button v-if="resQ" type="button" class="kb-clear" title="清除" @click="resQ = ''">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </span>
      </div>
      <div class="sc2-filter">
        <span>状态</span>
        <button
          v-for="f in ON_FILTERS" :key="f" type="button"
          class="sc2-fchip" :class="{ active: fOn === f }"
          @click="fOn = f"
        >{{ f }}</button>
      </div>
      <div class="sc2-cards">
        <section v-for="s in visibleRes" :key="s" class="sc2-sub-card" :class="{ off: !curCfg.res[s]!.on }">
          <div class="sc2-sc-head">
            <b :title="s">{{ s }}</b>
            <span class="sc-switch" :class="{ on: curCfg.res[s]!.on }" :title="curCfg.res[s]!.on ? '停用' : '启用'" @click="toggleRes(s)"><i /></span>
            <span class="sc2-sc-ops">
              <a class="kb-link" href="#" @click.prevent="openResEdit(s)">编辑</a>
            </span>
          </div>
          <div class="sc2-sc-qa">
            <p class="qc-hm-ai">{{ VIO_RES_DESC[s] }}</p>
          </div>
          <div class="sc2-sc-meta">
            <em v-for="d in curCfg.depts" :key="d" class="qc-hm-dept" :style="deptHollow(d)" :title="`责任部门：${d}（与大类一致）`">{{ d }}</em>
            <em v-if="!curCfg.depts.length" class="qc-hm-dept vc-dept-none">未配置</em>
            <template v-if="watchExtra(s).length">
              <i class="vc-watch-lb">关注</i>
              <em v-for="d in watchExtra(s)" :key="`w-${d}`" class="qc-hm-dept" :style="deptHollow(d)" :title="`关注部门：${d}`">{{ d }}</em>
            </template>
            <i>命中 {{ vioResHits(active, s).toLocaleString() }}</i>
          </div>
        </section>
        <div v-if="!visibleRes.length" class="kb-empty">该条件下暂无匹配处理结果</div>
      </div>
    </main>
  </div>

  <!-- 类型编辑：名称不可更改，仅责任部门多选可改；各处理结果责任部门随之联动 -->
  <Modal v-if="typeEdit" title="编辑违规类型" :sub="typeEdit" size="md" @close="typeEdit = null">
    <div class="opt-form">
      <div class="sg-field">
        <label>违规类型</label>
        <input class="sg-input" :value="typeEdit" disabled>
      </div>
      <div class="sg-field">
        <label>责任部门</label>
        <MultiSelect class-name="sg-select" :value="typeDeptsDraft" :options="QC_DEPTS" placeholder="选择责任部门（可多选）" @change="(v: string[]) => (typeDeptsDraft = v)" />
        <p class="qc-hm-audit-tip">各处理结果的责任部门与该部门保持一致</p>
      </div>
    </div>
    <template #foot>
      <button class="btn" @click="typeEdit = null">取消</button>
      <button class="btn primary" @click="saveTypeEdit">保存</button>
    </template>
  </Modal>

  <!-- 处理结果编辑：责任部门只读（与大类一致）＋关注部门多选可改 -->
  <Modal v-if="resEdit" title="编辑处理结果" :sub="`${active} · ${resEdit}`" size="md" @close="resEdit = null">
    <div class="opt-form">
      <div class="sg-field">
        <label>处理结果</label>
        <input class="sg-input" :value="resEdit" disabled>
      </div>
      <div class="sg-field">
        <label>责任部门</label>
        <div class="vc-readonly-depts">
          <em v-for="d in curCfg.depts" :key="d" class="qc-hm-dept" :style="deptHollow(d)" :title="`责任部门：${d}`">{{ d }}</em>
          <em v-if="!curCfg.depts.length" class="qc-hm-dept vc-dept-none">未配置</em>
        </div>
        <p class="qc-hm-audit-tip">与大类责任部门一致，不可单独修改</p>
      </div>
      <div class="sg-field">
        <label>关注部门</label>
        <MultiSelect class-name="sg-select" :value="watchDraft" :options="QC_DEPTS" placeholder="选择关注部门（可多选）" @change="(v: string[]) => (watchDraft = v)" />
      </div>
    </div>
    <template #foot>
      <button class="btn" @click="resEdit = null">取消</button>
      <button class="btn primary" @click="saveResEdit">保存</button>
    </template>
  </Modal>
</template>