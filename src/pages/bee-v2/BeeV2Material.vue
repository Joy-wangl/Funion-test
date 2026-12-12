<script setup lang="ts">
/* 素材数据：单素材消耗/结算/毛利口径，指标由关联计划实时聚合（与投放数据页同源） */
import { computed, onMounted, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import {
  beeState, matMetrics, removeMaterial, DEPTS, convCostOf, ctrOf,
  fmtMoney, fmtRoi, fmtPct, materialPreset,
} from './beeV2Data';

/* 投放数据页「换素材」跨页预填：按商品名过滤素材 */
onMounted(() => {
  const pre = materialPreset.value;
  if (pre) { materialPreset.value = null; q.value = pre; searchOpen.value = true; }
});

const tab = ref<'全部' | '视频' | '图片'>('全部');
const q = ref('');
const dept = ref('全部');
const searchOpen = ref(false);
const rows = computed(() => beeState.materials
  .filter((m) => (tab.value === '全部' || m.type === tab.value))
  .filter((m) => (dept.value === '全部' || m.author === dept.value))
  .filter((m) => !q.value.trim() || m.title.includes(q.value.trim()) || m.goodsName.includes(q.value.trim()))
  .map((m) => ({ m, a: matMetrics(m) })));
const tabCount = (t: '视频' | '图片') => beeState.materials.filter((m) => m.type === t).length;

const sortKey = ref<'roiG' | 'roiDeal' | 'convCost'>('roiG');
const sortDesc = ref(true);
const onSort = (k: 'roiG' | 'roiDeal' | 'convCost') => {
  if (sortKey.value === k) sortDesc.value = !sortDesc.value;
  else { sortKey.value = k; sortDesc.value = true; }
};
const sortArrow = (k: string) => (sortKey.value !== k ? '↕' : sortDesc.value ? '↓' : '↑');
const sortVal = (a: ReturnType<typeof matMetrics>) =>
  sortKey.value === 'convCost' ? (a.dealOrders > 0 ? a.spend / a.dealOrders : 0) : a[sortKey.value];
const sorted = computed(() => [...rows.value].sort((x, y) => (sortDesc.value ? -1 : 1) * (sortVal(x.a) - sortVal(y.a))));

const page = ref(1);
const pageSize = ref(10);
const pageCount = computed(() => Math.max(1, Math.ceil(sorted.value.length / pageSize.value)));
const paged = computed(() => sorted.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed(() => Array.from({ length: pageCount.value }, (_, i) => i + 1));
const onPageSize = (v: string) => { pageSize.value = parseInt(v); page.value = 1; };

const sel = ref<string[]>([]);
const toggleSel = (id: string) => { sel.value = sel.value.includes(id) ? sel.value.filter((x) => x !== id) : [...sel.value, id]; };
const allChecked = computed(() => paged.value.length > 0 && paged.value.every((r) => sel.value.includes(r.m.id)));
const toggleAll = () => { sel.value = allChecked.value ? sel.value.filter((id) => !paged.value.some((r) => r.m.id === id)) : [...new Set([...sel.value, ...paged.value.map((r) => r.m.id)])]; };

const delFor = ref<'single' | 'bulk' | null>(null);
const delId = ref('');
const askDel = (id: string) => { delId.value = id; delFor.value = 'single'; };
const askBulk = () => {
  if (!sel.value.length) return pushToast('请先勾选素材', 'error');
  delFor.value = 'bulk';
};
const delNames = computed(() => (delFor.value === 'bulk' ? sel.value : [delId.value]).map((id) => beeState.materials.find((m) => m.id === id)?.title ?? '').filter(Boolean));
const confirmDel = () => {
  const ids = delFor.value === 'bulk' ? [...sel.value] : [delId.value];
  ids.forEach((id) => removeMaterial(id));
  sel.value = sel.value.filter((id) => !ids.includes(id));
  pushToast(`已删除 ${ids.length} 个素材，关联计划不受影响`);
  delFor.value = null;
};

const drawerId = ref('');
const drawer = computed(() => beeState.materials.find((m) => m.id === drawerId.value) ?? null);
const drawerA = computed(() => (drawer.value ? matMetrics(drawer.value) : null));
const openDrawer = (id: string) => { drawerId.value = id; document.getSelection()?.removeAllRanges(); };

/* 迭代建议：素材是最大杠杆，按毛利ROI/点击率给出形式赛马或衍生迭代动作 */
const iterAdvice = (m: (typeof beeState.materials)[number], a: ReturnType<typeof matMetrics>) => {
  const ctr = ctrOf(a);
  if (a.roiG < 1) return { title: '建议更换素材形式', detail: `毛利ROI ${fmtRoi(a.roiG)} 低于 1，当前「${m.form}」转化承接弱：把核心卖点放进黄金 3 秒做可视化呈现，用口播 / 场景剧两种形式赛马，跑赢者放量。` };
  if (ctr < 0.05) return { title: '建议优化前 3 秒留人', detail: `点击率 ${fmtPct(ctr)} 低于 5%，流量进得来留不住：前 3 秒改用痛点提问或效果对比开场，可试口播 / 场景剧替换当前「${m.form}」。` };
  return { title: `沿用「${m.form}」做衍生迭代`, detail: `毛利ROI ${fmtRoi(a.roiG)}、点击率 ${fmtPct(ctr)} 表现健康：保留当前形式，换开场 / 换卖点角度做衍生版本；连投 7 天后关注疲劳衰减，及时上新。` };
};
const drawerAdvice = computed(() => (drawer.value && drawerA.value ? iterAdvice(drawer.value, drawerA.value) : null));

const onRefresh = () => pushToast('素材数据已同步，指标按关联计划实时重算', 'info');
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const onExport = () => {
  const head = ['素材标题', '素材类型', '素材形式', '商品', '作者', '关联计划数', '消耗金额', '结算成交金额', '毛利额', '盈亏', '成交ROI', '毛利ROI', '点击率', '组件点击次数', '转化成本', '创建时间'];
  const lines = sorted.value.map(({ m, a }) => [m.title, m.type, m.form, m.goodsName, m.author, String(m.planIds.length), a.spend.toFixed(1), a.settled.toFixed(1), a.gross.toFixed(1), a.pnl.toFixed(1), fmtRoi(a.roiDeal), fmtRoi(a.roiG), fmtPct(ctrOf(a)), String(m.compClicks), a.dealOrders > 0 ? convCostOf({ spend: a.spend, dealOrders: a.dealOrders }).toFixed(1) : '—', m.createdAt].map(csvCell).join(','));
  const blob = new Blob([`\ufeff${[head.join(','), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '蜜蜂投流v2-素材数据.csv';
  a.click();
  URL.revokeObjectURL(url);
  pushToast(`已导出 ${sorted.value.length} 条素材数据`);
};
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">素材数据</span>
      <div class="b2-headacts">
        <div class="b2-isearch" :class="{ open: searchOpen }">
          <button v-if="!searchOpen" type="button" title="搜索素材" @click="searchOpen = true">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
          </button>
          <template v-else>
            <input v-model="q" class="b2-input" placeholder="素材标题 / 商品" autofocus>
            <button type="button" class="clr" title="清除并收起" @click="q = ''; searchOpen = false">×</button>
          </template>
        </div>
        <button type="button" class="b2-btn" @click="onRefresh">刷新</button>
        <button type="button" class="b2-btn" @click="onExport">导出</button>
      </div>
    </div>

    <div class="b2-pv-tabs b2-mt-tabs">
      <button type="button" class="b2-pv-tab" :class="{ on: tab === '全部' }" @click="tab = '全部'; page = 1">全部 <b>{{ beeState.materials.length }}</b></button>
      <button type="button" class="b2-pv-tab" :class="{ on: tab === '视频' }" @click="tab = '视频'; page = 1"><i style="background:#4f7cff" />视频 <b>{{ tabCount('视频') }}</b></button>
      <button type="button" class="b2-pv-tab" :class="{ on: tab === '图片' }" @click="tab = '图片'; page = 1"><i style="background:#722ed1" />图片 <b>{{ tabCount('图片') }}</b></button>
      <div class="b2-mt-dept">
        <BubbleSelect class-name="sg-select" :value="dept" :options="['全部', ...DEPTS]" @change="(v: string) => { dept = v; page = 1; }" />
      </div>
    </div>

    <div v-if="sel.length" class="b2-bulkbar">已选 <b>{{ sel.length }}</b> 个素材<button type="button" class="b2-btn danger" @click="askBulk">批量删除</button><button type="button" class="b2-btn" @click="sel = []">取消选择</button></div>

    <div class="b2-tablecard">
      <div class="b2-tblwrap">
        <table class="b2-table b2-mt-table">
          <colgroup><col style="width:40px"><col style="width:236px"><col style="width:64px"><col style="width:84px"><col style="width:92px"><col style="width:84px"><col style="width:80px"><col style="width:80px"><col style="width:68px"><col style="width:84px"><col style="width:176px"><col style="width:96px"></colgroup>
          <thead>
            <tr>
              <th><input type="checkbox" :checked="allChecked" @change="toggleAll"></th>
              <th>素材信息</th><th>计划数</th><th class="num">消耗金额</th><th class="num">结算成交</th><th class="num">毛利额</th>
              <th class="sortable" @click="onSort('roiG')">毛利ROI <span class="b2-sort" :class="{ on: sortKey === 'roiG' }">{{ sortArrow('roiG') }}</span></th>
              <th class="sortable" @click="onSort('roiDeal')">成交ROI <span class="b2-sort" :class="{ on: sortKey === 'roiDeal' }">{{ sortArrow('roiDeal') }}</span></th>
              <th>点击率</th>
              <th class="sortable num" @click="onSort('convCost')">转化成本 <span class="b2-sort" :class="{ on: sortKey === 'convCost' }">{{ sortArrow('convCost') }}</span></th>
              <th>创建时间</th><th class="col-act">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="{ m, a } in paged" :key="m.id" @dblclick.prevent="openDrawer(m.id)">
              <td><input type="checkbox" :checked="sel.includes(m.id)" @change="toggleSel(m.id)"></td>
              <td>
                <div class="b2-mprod">
                  <span class="b2-mthumb" :class="{ img: m.type === '图片' }">
                    <svg v-if="m.type === '视频'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9.5l5 2.5-5 2.5z" /></svg>
                    <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M5 17l5-4 3 2 4-3 2 2" /></svg>
                  </span>
                  <span class="tx"><b :title="m.title">{{ m.title }}</b><em>{{ m.type }} · {{ m.form }} · {{ m.goodsName }}</em></span>
                </div>
              </td>
              <td>{{ m.planIds.length }}</td>
              <td class="num">{{ a.spend.toFixed(1) }}</td>
              <td class="num">{{ a.settled.toFixed(1) }}</td>
              <td class="num">{{ a.gross.toFixed(1) }}</td>
              <td><span class="b2-ht-heat" :style="{ color: a.roiG >= 1 ? '#00b42a' : '#f53f3f' }">{{ fmtRoi(a.roiG) }}</span></td>
              <td>{{ fmtRoi(a.roiDeal) }}</td>
              <td>{{ fmtPct(ctrOf(a)) }}</td>
              <td class="num">{{ a.dealOrders > 0 ? convCostOf({ spend: a.spend, dealOrders: a.dealOrders }).toFixed(1) : '—' }}</td>
              <td class="b2-tm">{{ m.createdAt }}</td>
              <td class="col-act"><div class="b2-ops"><span class="b2-lnk" @click="openDrawer(m.id)">数据</span><span class="b2-lnk danger" @click="askDel(m.id)">删除</span></div></td>
            </tr>
            <tr v-if="!paged.length"><td colspan="12"><div class="b2-empty">暂无符合条件的素材</div></td></tr>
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

    <!-- 素材详情抽屉 -->
    <div v-if="drawer" class="b2-mask" @click.self="drawerId = ''">
      <aside class="b2-drawer">
        <div class="hd"><span class="tt">素材数据详情</span><button type="button" class="x" @click="drawerId = ''">×</button></div>
        <div class="bd">
          <div class="b2-sec">
            <div class="b2-sec-t">素材概览</div>
            <div class="b2-mhero">
              <span class="b2-mthumb lg" :class="{ img: drawer.type === '图片' }">
                <svg v-if="drawer.type === '视频'" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9.5l5 2.5-5 2.5z" /></svg>
                <svg v-else width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M5 17l5-4 3 2 4-3 2 2" /></svg>
              </span>
              <div class="tx"><b>{{ drawer.title }}</b><em>{{ drawer.type }}素材 · {{ drawer.form }} · {{ drawer.goodsName }}</em></div>
            </div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">作者 / 部门</span><span class="b2-fv">{{ drawer.author }}</span></div>
              <div class="b2-frow"><span class="b2-fl">素材形式</span><span class="b2-fv">{{ drawer.form }}</span></div>
              <div class="b2-frow"><span class="b2-fl">创建时间</span><span class="b2-fv">{{ drawer.createdAt }}</span></div>
              <div class="b2-frow"><span class="b2-fl">关联计划</span><span class="b2-fv">{{ drawer.planIds.length }} 个</span></div>
              <div class="b2-frow"><span class="b2-fl">统计口径</span><span class="b2-fv">按创建时间 · 拆分单素材</span></div>
            </div>
          </div>
          <div class="b2-sec" v-if="drawerA">
            <div class="b2-sec-t">成交与毛利</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">消耗金额</span><span class="b2-fv">{{ fmtMoney(drawerA.spend) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">结算成交</span><span class="b2-fv">{{ fmtMoney(drawerA.settled) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">毛利额</span><span class="b2-fv">{{ fmtMoney(drawerA.gross) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">盈亏</span><span class="b2-fv" :style="{ color: drawerA.pnl >= 0 ? '#00b42a' : '#f53f3f' }">{{ drawerA.pnl >= 0 ? '+' : '' }}{{ fmtMoney(drawerA.pnl) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">成交ROI</span><span class="b2-fv">{{ fmtRoi(drawerA.roiDeal) }}</span></div>
              <div class="b2-frow"><span class="b2-fl">毛利ROI</span><span class="b2-fv">{{ fmtRoi(drawerA.roiG) }}</span></div>
            </div>
          </div>
          <div class="b2-sec">
            <div class="b2-sec-t">互动与组件</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">点赞 / 评论</span><span class="b2-fv">{{ drawer.likes }} / {{ drawer.comments }}</span></div>
              <div class="b2-frow"><span class="b2-fl">转发 / 关注</span><span class="b2-fv">{{ drawer.shares }} / {{ drawer.follows }}</span></div>
              <div class="b2-frow"><span class="b2-fl">组件点击次数</span><span class="b2-fv">{{ drawer.compClicks }}</span></div>
              <div class="b2-frow"><span class="b2-fl">组件点击人数</span><span class="b2-fv">{{ drawer.compUsers }}</span></div>
              <div class="b2-frow"><span class="b2-fl">直播预约人数</span><span class="b2-fv">{{ drawer.reserves }}</span></div>
            </div>
          </div>
          <div class="b2-sec" v-if="drawerAdvice">
            <div class="b2-sec-t">迭代建议</div>
            <div class="b2-calc">
              <div><b>{{ drawerAdvice.title }}</b></div>
              <div>{{ drawerAdvice.detail }}</div>
            </div>
            <div class="b2-tip" style="margin-top:8px">素材是投放最大杠杆：同品同出价下，素材形式决定点击率与转化成本；以 7 天为周期做形式赛马与疲劳迭代。</div>
          </div>
          <div class="b2-sec" v-if="drawerA">
            <div class="b2-sec-t">关联投放中计划</div>
            <div class="b2-ht-plans">
              <div v-for="p in drawerA.plans" :key="p.id" class="p">
                <span class="nm">{{ p.name }}</span>
                <span class="v">消耗 {{ fmtMoney(p.spend) }}</span>
                <span class="v" :style="{ color: p.status === '投放中' ? '#4f7cff' : '#8b92a1' }">{{ p.status }}</span>
              </div>
            </div>
            <div class="b2-tip">素材指标＝关联计划实时聚合：结算成交扣退款，毛利＝结算成交×毛利率；删除素材不影响计划投放。</div>
          </div>
        </div>
        <div class="ft"><button type="button" class="b2-btn" @click="drawerId = ''">关闭</button><button type="button" class="b2-btn danger" @click="askDel(drawer.id); drawerId = ''">删除素材</button></div>
      </aside>
    </div>

    <!-- 删除确认 -->
    <div v-if="delFor" class="b2-modal-mask" @click.self="delFor = null">
      <div class="b2-modal">
        <div class="hd"><span class="tt">删除素材</span><button type="button" class="x" @click="delFor = null">×</button></div>
        <div class="bd">
          <div class="b2-tip">将删除 {{ delNames.length }} 个素材：{{ delNames.join('、') }}。关联计划与消耗数据不受影响，删除留痕决策日志。</div>
        </div>
        <div class="ft"><button type="button" class="b2-btn" @click="delFor = null">取消</button><button type="button" class="b2-btn danger" @click="confirmDel">删除</button></div>
      </div>
    </div>
  </div>
</template>