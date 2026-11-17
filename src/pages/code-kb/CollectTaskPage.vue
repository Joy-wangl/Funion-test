<script setup lang="ts">
/* ---------- 系列编码知识库 · 采集任务管理（2026-11-15 新增） ----------
   列表页：查询卡（系列编码/执行状态/审核状态）＋任务列表（新建任务入口＋十一列＋分页）；
   新建任务/详情为后续迭代入口，本期仅列表 */
import { computed, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import {
  CT_EXEC_OPTIONS, CT_FILTER_ALL, CT_REVIEW_OPTIONS, collectTasks, ctRows,
  type CollectTask, type CtExec, type CtReview,
} from './collectTaskData';

const filter = ref<CtFilterLike>({ ...CT_FILTER_ALL });
type CtFilterLike = typeof CT_FILTER_ALL;
const applied = ref<CtFilterLike>({ ...CT_FILTER_ALL });
const doSearch = () => { applied.value = { ...filter.value }; page.value = 1; };
const doReset = () => { filter.value = { ...CT_FILTER_ALL }; applied.value = { ...CT_FILTER_ALL }; page.value = 1; };

const rows = computed(() => ctRows(applied.value));

/* 分页：与素材库同语言，另带前往跳页（参考真实客户端分页条） */
const page = ref(1);
const pageSize = ref(10);
const totalPages = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)));
const pagedRows = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const goPage = (n: number) => { page.value = Math.min(Math.max(1, n), totalPages.value); };
const onPageSize = (v: string) => { const n = parseInt(v, 10); if (n) { pageSize.value = n; page.value = 1; } };
const jumpVal = ref('1');
const onJump = () => {
  const n = parseInt(jumpVal.value, 10);
  if (!Number.isNaN(n)) page.value = Math.min(Math.max(1, n), totalPages.value);
  jumpVal.value = String(page.value);
};
watch(page, (v) => { jumpVal.value = String(v); });
watch(totalPages, (t) => { if (page.value > t) page.value = t; });

/* 状态圆点色档：执行＝待执行黄/执行中蓝/已完成灰（同自动化中心执行态）；审核＝待审核黄/已通过绿/已驳回红 */
const execDot = (s: CtExec) => (s === '执行中' ? 'ct-dot-blue' : s === '待执行' ? 'ct-dot-yellow' : 'ct-dot-gray');
const reviewDot = (s: CtReview) => (s === '已通过' ? 'ct-dot-green' : s === '已驳回' ? 'ct-dot-red' : 'ct-dot-yellow');

const onCreate = () => pushToast('新建任务功能待后续迭代');
const onDetail = (t: CollectTask) => pushToast(`任务 ${t.id} 详情待后续迭代`);
</script>

<template>
  <div class="sg-page ct-page">
    <div class="ct-head">
      <span class="ct-head-t">采集任务管理</span>
    </div>

    <!-- 查询条件：系列编码输入（带快捷清除）＋执行/审核状态下拉 -->
    <div class="sg-filter">
      <div class="sg-grid ct-grid">
        <div class="sg-field">
          <label>系列编码</label>
          <span class="sg-inputwrap">
            <input
              class="sg-input"
              placeholder="请输入系列编码"
              :value="filter.kw"
              @input="filter.kw = ($event.target as HTMLInputElement).value"
              @keyup.enter="doSearch"
            >
            <button v-if="filter.kw" type="button" class="sg-clear" title="清除" @click="filter.kw = ''">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
          </span>
        </div>
        <div class="sg-field">
          <label>执行状态</label>
          <BubbleSelect class-name="sg-select" :value="filter.exec" :options="CT_EXEC_OPTIONS" @change="(v: string) => (filter.exec = v)" />
        </div>
        <div class="sg-field">
          <label>审核状态</label>
          <BubbleSelect class-name="sg-select" :value="filter.review" :options="CT_REVIEW_OPTIONS" @change="(v: string) => (filter.review = v)" />
        </div>
        <div class="sg-actions">
          <button class="sg-btn" @click="doReset">重置</button>
          <button class="sg-btn primary" @click="doSearch">查询</button>
        </div>
      </div>
    </div>

    <!-- 任务列表 -->
    <div class="sg-card">
      <div class="ct-card-head">
        <span class="ct-card-t">任务列表</span>
        <button class="sg-btn primary" @click="onCreate">新建任务</button>
      </div>
      <div :style="{ overflow: 'auto' }">
        <table class="sg-table ct-table">
          <thead>
            <tr>
              <th style="width: 100px">系列编码</th>
              <th style="width: 240px">商品名称</th>
              <th style="width: 72px">样品间图片</th>
              <th style="width: 80px">每人指标</th>
              <th style="width: 92px">领取/达标</th>
              <th style="width: 80px">通过视频</th>
              <th style="width: 124px">截止时间</th>
              <th style="width: 88px">执行状态</th>
              <th style="width: 88px">审核状态</th>
              <th style="width: 124px">创建人/时间</th>
              <th style="width: 64px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in pagedRows" :key="t.id">
              <td><span class="ct-code">{{ t.seriesId }}</span></td>
              <td><div class="ct-gname" :title="t.goodsName">{{ t.goodsName }}</div></td>
              <td><img class="ct-thumb" :src="t.thumb" :alt="t.goodsName"></td>
              <td class="ct-num">{{ t.perTarget }}</td>
              <td class="ct-num ct-pair">
                <div><span class="ct-lb">领取</span>{{ t.received }}</div>
                <div><span class="ct-lb">达标</span>{{ t.reached }}</div>
              </td>
              <td class="ct-num">{{ t.passedVideo }}</td>
              <td class="ct-num ct-time">{{ t.deadline }}</td>
              <td><span class="ct-state"><i class="sg-dot" :class="execDot(t.exec)" />{{ t.exec }}</span></td>
              <td><span class="ct-state"><i class="sg-dot" :class="reviewDot(t.review)" />{{ t.review }}</span></td>
              <td>
                <div class="ct-who">{{ t.creator }}</div>
                <div class="ct-when">{{ t.createdAt }}</div>
              </td>
              <td><a class="sg-link" href="javascript:void(0)" @click="onDetail(t)">详情</a></td>
            </tr>
          </tbody>
        </table>
        <div v-if="!rows.length" class="sg-empty">
          <div class="sg-empty-wrap"><div class="sg-empty-icon">◌</div><div>{{ collectTasks.length ? '暂无匹配的采集任务' : '暂无素材采集任务，请新建任务' }}</div></div>
        </div>
      </div>
      <div class="ib-pagination">
        <div class="ib-pageinfo">共 {{ rows.length }} 条</div>
        <BubbleSelect class-name="ib-page-size" :default-value="pageSize + '条/页'" :options="['10条/页', '20条/页', '50条/页']" @change="onPageSize" />
        <div class="ib-pages">
          <button class="ib-pagebtn nav" :disabled="page === 1" @click="goPage(page - 1)">‹</button>
          <button v-for="n in totalPages" :key="n" class="ib-pagebtn" :class="page === n ? 'active' : ''" @click="goPage(n)">{{ n }}</button>
          <button class="ib-pagebtn nav" :disabled="page === totalPages" @click="goPage(page + 1)">›</button>
        </div>
        <div class="ib-jump">
          <span>前往</span>
          <input v-model="jumpVal" class="ib-jump-input" @keyup.enter="onJump">
          <span>页</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ct-page { padding: 0; }
/* 页标题：同素材库头语言（蓝色竖条＋16px/600），不挂说明副标 */
.ct-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.ct-head-t { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600; color: #202532; }
.ct-head-t::before { content: ''; width: 3px; height: 14px; background: #4f7cff; border-radius: 2px; }

/* 查询卡三列＋动作行右对齐（同素材库筛选栅格） */
.sg-grid.ct-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.sg-grid.ct-grid .sg-actions { grid-column: 1 / -1; justify-content: flex-end; }

/* 任务列表卡头：标题左＋新建任务右 */
.ct-card-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; border-bottom: 1px solid #edf0f5; }
.ct-card-t { font-size: 14px; font-weight: 600; color: #202532; }

.ct-table tbody tr:hover { background: #f7f9ff; }
.ct-code { font-family: 'SF Mono', Consolas, monospace; font-size: 12px; color: #4f7cff; font-weight: 600; }
.ct-gname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ct-thumb { display: block; width: 40px; height: 40px; border-radius: 6px; object-fit: cover; background: #eef0f5; }
.ct-num { font-variant-numeric: tabular-nums; color: #202532; }
/* 领取/达标复合列：标签行独立、标签定宽贴最长标签 */
.ct-pair > div { display: flex; align-items: center; gap: 6px; line-height: 20px; }
.ct-lb { flex: none; width: 26px; font-size: 12px; white-space: nowrap; color: #8891a2; }
.ct-time { white-space: nowrap; color: #445066; }
.ct-state { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
/* 圆点色档提权压 .ops-center .sg-dot 同序基础（仅着色，尺寸沿用基础） */
.ct-page i.ct-dot-yellow { background: var(--color-warning); }
.ct-page i.ct-dot-blue { background: var(--color-primary); }
.ct-page i.ct-dot-gray { background: var(--color-text-4); }
.ct-page i.ct-dot-green { background: var(--color-success); }
.ct-page i.ct-dot-red { background: var(--color-danger); }
.ct-who { font-size: 12px; font-weight: 500; color: #202532; line-height: 20px; }
.ct-when { font-size: 12px; color: #8b92a1; line-height: 18px; }
</style>
