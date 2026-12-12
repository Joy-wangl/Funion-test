<script setup lang="ts">
/* 计划包：按包聚合成员计划消耗/结算/毛利（与投放数据页同源），预算撞线进度可视化 */
import { computed, reactive, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import {
  beeState, aggPlans, packageMembers, savePackage, removePackage,
  fmtMoney, fmtRoi, type BeePackage,
} from './beeV2Data';

const q = ref('');
const searchOpen = ref(false);
const rows = computed(() => beeState.packages
  .filter((pk) => !q.value.trim() || pk.name.includes(q.value.trim()))
  .map((pk) => {
    const members = packageMembers(pk.id);
    return { pk, members, a: aggPlans(members) };
  }));

const sortKey = ref<'created' | 'roiG' | 'roiDeal'>('created');
const sortDesc = ref(true);
const onSort = (k: 'created' | 'roiG' | 'roiDeal') => {
  if (sortKey.value === k) sortDesc.value = !sortDesc.value;
  else { sortKey.value = k; sortDesc.value = true; }
};
const sortArrow = (k: string) => (sortKey.value !== k ? '↕' : sortDesc.value ? '↓' : '↑');
const sorted = computed(() => [...rows.value].sort((x, y) => {
  const d = sortKey.value === 'created'
    ? x.pk.createdAt.localeCompare(y.pk.createdAt)
    : x.a[sortKey.value] - y.a[sortKey.value];
  return (sortDesc.value ? -1 : 1) * d;
}));

const page = ref(1);
const pageSize = ref(10);
const pageCount = computed(() => Math.max(1, Math.ceil(sorted.value.length / pageSize.value)));
const paged = computed(() => sorted.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed(() => Array.from({ length: pageCount.value }, (_, i) => i + 1));
const onPageSize = (v: string) => { pageSize.value = parseInt(v); page.value = 1; };

const pctOf = (a: { spend: number; budget: number }) => (a.budget > 0 ? Math.min(100, (a.spend / a.budget) * 100) : 0);
const progColor = (pct: number) => (pct >= 100 ? '#f53f3f' : pct >= 80 ? '#ff7d00' : '#4f7cff');

/* 创建 / 编辑 */
const editOpen = ref(false);
const editId = ref<string | null>(null);
const form = reactive({ name: '', dailyBudget: 300 });
const openCreate = () => { editId.value = null; Object.assign(form, { name: '', dailyBudget: 300 }); editOpen.value = true; };
const openEdit = (pk: BeePackage) => { editId.value = pk.id; Object.assign(form, { name: pk.name, dailyBudget: pk.dailyBudget }); editOpen.value = true; };
const saveForm = () => {
  const name = form.name.trim();
  if (!name) return pushToast('请填写计划包名称', 'error');
  if (beeState.packages.some((x) => x.name === name && x.id !== editId.value)) return pushToast('计划包名称已存在', 'error');
  if (!(form.dailyBudget > 0)) return pushToast('每日消耗预算需大于 0', 'error');
  savePackage(editId.value, name, form.dailyBudget);
  pushToast(editId.value ? `计划包「${name}」已更新` : `计划包「${name}」已创建，可在创建计划时归属`);
  editOpen.value = false;
};

/* 删除（解除成员归属，计划不受影响） */
const delId = ref('');
const delPkg = computed(() => beeState.packages.find((x) => x.id === delId.value) ?? null);
const delCount = computed(() => (delPkg.value ? packageMembers(delPkg.value.id).length : 0));
const confirmDel = () => {
  if (!delPkg.value) return;
  const name = delPkg.value.name;
  removePackage(delPkg.value.id);
  pushToast(`计划包「${name}」已删除，${delCount.value} 个计划已解除归属`);
  delId.value = '';
};

/* 详情抽屉 */
const drawerId = ref('');
const drawer = computed(() => rows.value.find((r) => r.pk.id === drawerId.value) ?? null);
const openDrawer = (id: string) => { drawerId.value = id; document.getSelection()?.removeAllRanges(); };

const onRefresh = () => pushToast('计划包数据已同步，指标按成员计划实时重算', 'info');
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">计划包</span>
      <div class="b2-headacts">
        <div class="b2-isearch" :class="{ open: searchOpen }">
          <button v-if="!searchOpen" type="button" title="搜索计划包" @click="searchOpen = true">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
          </button>
          <template v-else>
            <input v-model="q" class="b2-input" placeholder="计划包名称" autofocus>
            <button type="button" class="clr" title="清除并收起" @click="q = ''; searchOpen = false">×</button>
          </template>
        </div>
        <button type="button" class="b2-btn" @click="onRefresh">刷新</button>
        <button type="button" class="b2-btn primary" @click="openCreate">创建计划包</button>
      </div>
    </div>

    <div class="b2-tablecard">
      <div class="b2-tblwrap">
        <table class="b2-table b2-pkg-table">
          <colgroup><col style="width:160px"><col style="width:110px"><col style="width:170px"><col style="width:100px"><col style="width:90px"><col style="width:84px"><col style="width:84px"><col style="width:70px"><col style="width:140px"><col style="width:120px"></colgroup>
          <thead>
            <tr>
              <th>计划包名称</th><th class="num">每日消耗预算</th><th>消耗进度</th><th class="num">结算成交</th><th class="num">毛利额</th>
              <th class="sortable" @click="onSort('roiG')">毛利ROI <span class="b2-sort" :class="{ on: sortKey === 'roiG' }">{{ sortArrow('roiG') }}</span></th>
              <th class="sortable" @click="onSort('roiDeal')">成交ROI <span class="b2-sort" :class="{ on: sortKey === 'roiDeal' }">{{ sortArrow('roiDeal') }}</span></th>
              <th>计划数</th>
              <th class="sortable" @click="onSort('created')">创建时间 <span class="b2-sort" :class="{ on: sortKey === 'created' }">{{ sortArrow('created') }}</span></th>
              <th class="col-act">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="{ pk, members, a } in paged" :key="pk.id" @dblclick.prevent="openDrawer(pk.id)">
              <td><b class="b2-pkg-name" :title="pk.name">{{ pk.name }}</b></td>
              <td class="num">{{ pk.dailyBudget.toFixed(1) }}</td>
              <td>
                <div v-if="members.length" class="b2-pkg-prog" :title="`累计消耗 ${fmtMoney(a.spend)} / 成员日预算合计 ${fmtMoney(a.budget)}`">
                  <div class="bar"><i :style="{ width: `${pctOf(a)}%`, background: progColor(pctOf(a)) }" /></div>
                  <span class="tx">{{ a.spend.toFixed(1) }} / {{ a.budget.toFixed(1) }}</span>
                </div>
                <span v-else class="b2-pkg-none">暂无成员计划</span>
              </td>
              <td class="num">{{ a.settled.toFixed(1) }}</td>
              <td class="num">{{ a.gross.toFixed(1) }}</td>
              <td><span class="b2-ht-heat" :style="{ color: a.roiG >= 1 ? '#00b42a' : '#f53f3f' }">{{ members.length ? fmtRoi(a.roiG) : '—' }}</span></td>
              <td>{{ members.length ? fmtRoi(a.roiDeal) : '—' }}</td>
              <td>{{ members.length }}</td>
              <td class="b2-tm">{{ pk.createdAt }}</td>
              <td class="col-act"><div class="b2-ops"><span class="b2-lnk" @click="openDrawer(pk.id)">详情</span><span class="b2-lnk" @click="openEdit(pk)">编辑</span><span class="b2-lnk danger" @click="delId = pk.id">删除</span></div></td>
            </tr>
            <tr v-if="!paged.length"><td colspan="10"><div class="b2-empty">暂无符合条件的计划包</div></td></tr>
          </tbody>
        </table>
      </div>
      <div class="ib-pagination">
        <div class="ib-pageinfo">共 {{ sorted.length }} 条</div>
        <BubbleSelect class-name="ib-page-size" :value="`${pageSize}条/页`" :options="['10条/页', '20条/页', '50条/页']" @change="onPageSize" />
        <div class="ib-pages">
          <button class="ib-pagebtn nav" :disabled="page <= 1" @click="page--">‹</button>
          <template v-for="p in pageList" :key="p">
            <button class="ib-pagebtn" :class="p === page ? 'active' : ''" @click="page = p">{{ p }}</button>
          </template>
          <button class="ib-pagebtn nav" :disabled="page >= pageCount" @click="page++">›</button>
        </div>
      </div>
    </div>

    <!-- 详情抽屉 -->
    <div v-if="drawer" class="b2-mask" @click.self="drawerId = ''">
      <aside class="b2-drawer">
        <div class="hd"><span class="tt">计划包详情</span><button type="button" class="x" @click="drawerId = ''">×</button></div>
        <div class="bd">
          <div class="b2-sec">
            <div class="b2-sec-t">概览</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">计划包名称</span><span class="b2-fv">{{ drawer.pk.name }}</span></div>
              <div class="b2-frow"><span class="b2-fl">每日消耗预算</span><span class="b2-fv">{{ fmtMoney(drawer.pk.dailyBudget) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">创建时间</span><span class="b2-fv">{{ drawer.pk.createdAt }}</span></div>
              <div class="b2-frow"><span class="b2-fl">成员计划</span><span class="b2-fv">{{ drawer.members.length }} 个</span></div>
            </div>
          </div>
          <div class="b2-sec">
            <div class="b2-sec-t">消耗与毛利</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">累计消耗</span><span class="b2-fv">{{ fmtMoney(drawer.a.spend) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">结算成交</span><span class="b2-fv">{{ fmtMoney(drawer.a.settled) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">毛利额</span><span class="b2-fv">{{ fmtMoney(drawer.a.gross) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">盈亏</span><span class="b2-fv" :style="{ color: drawer.a.pnl >= 0 ? '#00b42a' : '#f53f3f' }">{{ drawer.a.pnl >= 0 ? '+' : '' }}{{ fmtMoney(drawer.a.pnl) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">成交ROI</span><span class="b2-fv">{{ drawer.members.length ? fmtRoi(drawer.a.roiDeal) : '—' }}</span></div>
              <div class="b2-frow"><span class="b2-fl">毛利ROI</span><span class="b2-fv">{{ drawer.members.length ? fmtRoi(drawer.a.roiG) : '—' }}</span></div>
            </div>
          </div>
          <div class="b2-sec">
            <div class="b2-sec-t">成员计划</div>
            <div v-if="drawer.members.length" class="b2-ht-plans">
              <div v-for="p in drawer.members" :key="p.id" class="p">
                <span class="nm">{{ p.name }}</span>
                <span class="v">消耗 {{ fmtMoney(p.spend) }}</span>
                <span class="v" :style="{ color: p.status === '投放中' ? '#4f7cff' : '#8b92a1' }">{{ p.status }}</span>
              </div>
            </div>
            <div v-else class="b2-empty">暂无成员计划 · 创建计划时选择归属本包</div>
            <div class="b2-tip">包指标＝成员计划实时聚合：结算成交扣退款，毛利＝结算成交×毛利率；消耗进度按成员日预算合计计算，撞线计划触发自动关停。删除计划包仅解除归属，不影响计划投放。</div>
          </div>
        </div>
        <div class="ft"><button type="button" class="b2-btn" @click="drawerId = ''">关闭</button><button type="button" class="b2-btn primary" @click="openEdit(drawer.pk); drawerId = ''">编辑</button></div>
      </aside>
    </div>

    <!-- 创建 / 编辑 -->
    <div v-if="editOpen" class="b2-modal-mask" @click.self="editOpen = false">
      <div class="b2-modal">
        <div class="hd"><span class="tt">{{ editId ? '编辑计划包' : '创建计划包' }}</span><button type="button" class="x" @click="editOpen = false">×</button></div>
        <div class="bd">
          <div class="b2-fm"><span class="b2-fm-l">计划包名称</span><div class="b2-fm-v"><input v-model="form.name" class="b2-input" placeholder="如：保暖防护组合"></div></div>
          <div class="b2-fm"><span class="b2-fm-l">每日消耗预算</span><div class="b2-fm-v"><input v-model.number="form.dailyBudget" type="number" class="b2-input" min="1" step="10"></div></div>
          <div class="b2-tip">计划包用于归组同商品/同系列计划，创建计划时可选择归属；包内消耗与毛利按成员计划实时聚合。</div>
        </div>
        <div class="ft"><button type="button" class="b2-btn" @click="editOpen = false">取消</button><button type="button" class="b2-btn primary" @click="saveForm">{{ editId ? '保存' : '创建' }}</button></div>
      </div>
    </div>

    <!-- 删除确认 -->
    <div v-if="delPkg" class="b2-modal-mask" @click.self="delId = ''">
      <div class="b2-modal">
        <div class="hd"><span class="tt">删除计划包</span><button type="button" class="x" @click="delId = ''">×</button></div>
        <div class="bd">
          <div class="b2-tip">将删除计划包「{{ delPkg.name }}」，解除 {{ delCount }} 个成员计划的归属。计划本身与消耗数据不受影响，删除留痕决策日志。</div>
        </div>
        <div class="ft"><button type="button" class="b2-btn" @click="delId = ''">取消</button><button type="button" class="b2-btn danger" @click="confirmDel">删除</button></div>
      </div>
    </div>
  </div>
</template>