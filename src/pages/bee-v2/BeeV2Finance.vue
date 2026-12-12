<script setup lang="ts">
/* 财务日报：按日×部门汇总消耗/结算/毛利/盈亏；今日行＝投放中计划实时聚合，与投放数据页对账 */
import { computed, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import QcRangeToggle from '../quality/QcRangeToggle.vue';
import type { DateRange, RangeKey } from '../quality/qcCenterData';
import { pushToast } from '../../components/toast';
import {
  financeRowsOf, rangeWindowOf, DEPTS, TODAY, MIN_DATE, B2_RANGE_LABELS,
  fmtMoney, fmtRoi,
} from './beeV2Data';

const rangeKey = ref<RangeKey>('7d');
const custom = ref<DateRange>({ start: '2026-11-18', end: TODAY });
const dept = ref('全部');
const rows = computed(() => {
  const w = rangeWindowOf(rangeKey.value, custom.value);
  return financeRowsOf(w.start, w.end, dept.value);
});

const sum = computed(() => {
  const s = rows.value.reduce((a, r) => ({ spend: a.spend + r.spend, settled: a.settled + r.settled, gross: a.gross + r.gross, pnl: a.pnl + r.pnl, refund: a.refund + r.refund, budget: a.budget + r.budget }), { spend: 0, settled: 0, gross: 0, pnl: 0, refund: 0, budget: 0 });
  return { ...s, roiG: s.spend > 0 ? s.gross / s.spend : 0 };
});

const page = ref(1);
const pageSize = ref(10);
const pageCount = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)));
const paged = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed(() => Array.from({ length: pageCount.value }, (_, i) => i + 1));
const onPageSize = (v: string) => { pageSize.value = parseInt(v); page.value = 1; };
const onRange = (r: RangeKey) => { rangeKey.value = r; page.value = 1; };
const onCustom = (d: DateRange) => { custom.value = d; page.value = 1; };
const onDept = (v: string) => { dept.value = v; page.value = 1; };

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const onExport = () => {
  const head = ['日期', '部门', '日预算', '消耗金额', '成交金额', '退款金额', '结算成交金额', '毛利额', '盈亏', '成交ROI', '毛利ROI', '转化成本'];
  const lines = rows.value.map((r) => [r.date, r.dept, r.budget.toFixed(1), r.spend.toFixed(1), r.gmv.toFixed(1), r.refund.toFixed(1), r.settled.toFixed(1), r.gross.toFixed(1), r.pnl.toFixed(1), fmtRoi(r.roiDeal), fmtRoi(r.roiG), r.dealOrders > 0 ? r.convCost.toFixed(1) : '—'].map(csvCell).join(','));
  const blob = new Blob([`\ufeff${[head.join(','), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '蜜蜂投流v2-财务日报.csv';
  a.click();
  URL.revokeObjectURL(url);
  pushToast(`已导出 ${rows.value.length} 条财务日报`);
};
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">财务日报</span>
      <div class="b2-headacts">
        <button type="button" class="b2-btn" @click="onExport">导出</button>
      </div>
    </div>

    <div class="b2-kcards five">
      <div class="b2-kcard"><div class="k"><i style="background:#4f7cff" />消耗金额</div><div class="v">{{ fmtMoney(sum.spend) }}</div><div class="sub">日预算合计 {{ fmtMoney(sum.budget) }}</div></div>
      <div class="b2-kcard"><div class="k"><i style="background:#14c9c9" />结算成交</div><div class="v">{{ fmtMoney(sum.settled) }}</div><div class="sub">已扣退款 {{ fmtMoney(sum.refund) }}</div></div>
      <div class="b2-kcard"><div class="k"><i style="background:#722ed1" />毛利额</div><div class="v">{{ fmtMoney(sum.gross) }}</div><div class="sub">结算成交 × 毛利率</div></div>
      <div class="b2-kcard"><div class="k"><i style="background:#00b42a" />盈亏</div><div class="v" :class="sum.pnl >= 0 ? 'pos' : 'neg'">{{ sum.pnl >= 0 ? '+' : '' }}{{ fmtMoney(sum.pnl) }}</div><div class="sub">毛利额 − 消耗</div></div>
      <div class="b2-kcard"><div class="k"><i style="background:#ff7d00" />毛利ROI</div><div class="v">{{ fmtRoi(sum.roiG) }}</div><div class="sub">毛利额 / 消耗</div></div>
    </div>

    <div class="b2-fin-bar">
      <QcRangeToggle
        :value="rangeKey"
        :custom="custom"
        :labels="B2_RANGE_LABELS"
        :on-change="onRange"
        :on-custom="onCustom"
        :min="MIN_DATE"
        :max="TODAY"
      />
      <BubbleSelect class-name="sg-select" :value="dept" :options="['全部', ...DEPTS]" @change="onDept" />
    </div>

    <div class="b2-tablecard">
      <div class="b2-tblwrap">
        <table class="b2-table b2-fin-table">
          <colgroup><col style="width:96px"><col style="width:140px"><col style="width:96px"><col style="width:88px"><col style="width:92px"><col style="width:80px"><col style="width:92px"><col style="width:84px"><col style="width:88px"><col style="width:76px"><col style="width:76px"><col style="width:84px"></colgroup>
          <thead>
            <tr>
              <th>日期</th><th>部门</th><th class="num">日预算</th><th class="num">消耗金额</th><th class="num">成交金额</th><th class="num">退款金额</th><th class="num">结算成交</th><th class="num">毛利额</th><th class="num">盈亏</th><th>成交ROI</th><th>毛利ROI</th><th class="num">转化成本</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in paged" :key="`${r.date}:${r.dept}`">
              <td><span class="b2-fin-date">{{ r.date }}<em v-if="r.date === TODAY" class="today">今日</em></span></td>
              <td>{{ r.dept }}</td>
              <td class="num">{{ r.budget.toFixed(1) }}</td>
              <td class="num">{{ r.spend.toFixed(1) }}</td>
              <td class="num">{{ r.gmv.toFixed(1) }}</td>
              <td class="num">{{ r.refund.toFixed(1) }}</td>
              <td class="num">{{ r.settled.toFixed(1) }}</td>
              <td class="num">{{ r.gross.toFixed(1) }}</td>
              <td class="num"><span :class="r.pnl >= 0 ? 'pnl-pos' : 'pnl-neg'">{{ r.pnl >= 0 ? '+' : '' }}{{ r.pnl.toFixed(1) }}</span></td>
              <td>{{ fmtRoi(r.roiDeal) }}</td>
              <td><span class="b2-ht-heat" :style="{ color: r.roiG >= 1 ? '#00b42a' : '#f53f3f' }">{{ fmtRoi(r.roiG) }}</span></td>
              <td class="num">{{ r.dealOrders > 0 ? r.convCost.toFixed(1) : '—' }}</td>
            </tr>
            <tr v-if="!paged.length"><td colspan="12"><div class="b2-empty">所选区间暂无财务数据</div></td></tr>
          </tbody>
        </table>
      </div>
      <div class="ib-pagination">
        <div class="ib-pageinfo">共 {{ rows.length }} 条</div>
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
  </div>
</template>