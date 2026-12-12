<script setup lang="ts">
/* 投放记录：批量创建留痕＋支付闭环；计划复投携带原计划参数跳转创建弹窗 */
import { computed, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import { beeState, payRecord, planById, createPreset, fmtMoney, STORES, type BeeRecord, type BeePlan } from './beeV2Data';

const emit = defineEmits<{ (e: 'goto', key: 'data'): void }>();

const tab = ref<'全部' | '已支付' | '待支付'>('全部');
const q = ref('');
const searchOpen = ref(false);
const rows = computed(() => beeState.records
  .filter((r) => (tab.value === '全部' || r.payStatus === tab.value))
  .filter((r) => !q.value.trim() || r.goodsName.includes(q.value.trim()) || r.goodsTitle.includes(q.value.trim()) || r.account.includes(q.value.trim())));
const tabCount = (t: '已支付' | '待支付') => beeState.records.filter((r) => r.payStatus === t).length;

const page = ref(1);
const pageSize = ref(10);
const pageCount = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)));
const paged = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed(() => Array.from({ length: pageCount.value }, (_, i) => i + 1));
const onPageSize = (v: string) => { pageSize.value = parseInt(v); page.value = 1; };

/* 去支付 */
const payId = ref('');
const payFor = computed(() => beeState.records.find((r) => r.id === payId.value) ?? null);
const payLinks = computed(() => (payFor.value?.planIds ?? []).map(planById).filter((p): p is BeePlan => !!p));
const payPaused = computed(() => payLinks.value.filter((p) => p.status === '已暂停'));
const confirmPay = () => {
  if (!payFor.value) return;
  const r = payFor.value;
  const resumed = payRecord(r.id);
  pushToast(resumed.length
    ? `已支付 ${fmtMoney(r.total)}，关联计划「${resumed.join('、')}」恢复投放`
    : `已支付 ${fmtMoney(r.total)}`);
  payId.value = '';
};

/* 计划复投：携带原计划参数预填创建弹窗 */
const relaunch = (r: BeeRecord) => {
  const src = beeState.plans.find((p) => p.goodsName === r.goodsName);
  createPreset.value = {
    goodsName: r.goodsName,
    store: src?.store ?? STORES[0],
    target: src?.target ?? '商品成交',
    budget: src?.budget ?? r.unit,
    marginPct: src ? Math.round(src.margin * 1000) / 10 : 60,
    accType: src?.accType ?? '视频号',
    bid: src?.bid ?? 1.2,
    category: src?.category,
    convLink: src?.convLink,
    privRate: src ? Math.round(src.privRate * 1000) / 10 : undefined,
    ltvGross: src?.ltvGross,
  };
  emit('goto', 'data');
};

const onRefresh = () => pushToast('投放记录已同步', 'info');
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">投放记录</span>
      <div class="b2-headacts">
        <div class="b2-isearch" :class="{ open: searchOpen }">
          <button v-if="!searchOpen" type="button" title="搜索投放记录" @click="searchOpen = true">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
          </button>
          <template v-else>
            <input v-model="q" class="b2-input" placeholder="商品 / 投放号" autofocus>
            <button type="button" class="clr" title="清除并收起" @click="q = ''; searchOpen = false">×</button>
          </template>
        </div>
        <button type="button" class="b2-btn" @click="onRefresh">刷新</button>
        <button type="button" class="b2-btn primary" @click="emit('goto', 'data')">创建计划</button>
      </div>
    </div>

    <div class="b2-pv-tabs b2-mt-tabs">
      <button type="button" class="b2-pv-tab" :class="{ on: tab === '全部' }" @click="tab = '全部'; page = 1">全部 <b>{{ beeState.records.length }}</b></button>
      <button type="button" class="b2-pv-tab" :class="{ on: tab === '已支付' }" @click="tab = '已支付'; page = 1"><i style="background:#00b42a" />已支付 <b>{{ tabCount('已支付') }}</b></button>
      <button type="button" class="b2-pv-tab" :class="{ on: tab === '待支付' }" @click="tab = '待支付'; page = 1"><i style="background:#ff7d00" />待支付 <b>{{ tabCount('待支付') }}</b></button>
    </div>

    <div class="b2-tablecard">
      <div class="b2-tblwrap">
        <table class="b2-table b2-rc-table">
          <colgroup><col style="width:240px"><col style="width:110px"><col style="width:100px"><col style="width:84px"><col style="width:84px"><col style="width:96px"><col style="width:90px"><col style="width:160px"><col style="width:110px"></colgroup>
          <thead>
            <tr>
              <th>被投商品卡</th><th class="num">投放总金额</th><th class="num">单笔投放金额</th><th>创建成功</th><th>创建失败</th><th>成功支付笔数</th><th>支付状态</th><th>备注</th><th class="col-act">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in paged" :key="r.id">
              <td>
                <div class="b2-mprod">
                  <span class="b2-mthumb goods">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 8h14l-1.2 11a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>
                  </span>
                  <span class="tx"><b :title="r.goodsTitle">{{ r.goodsTitle }}</b><em>{{ r.account }} · {{ r.createdAt }}</em></span>
                </div>
              </td>
              <td class="num">{{ r.total.toFixed(1) }}</td>
              <td class="num">{{ r.unit.toFixed(1) }}</td>
              <td>{{ r.ok }}</td>
              <td><span :style="{ color: r.fail > 0 ? '#f53f3f' : '#8b92a1' }">{{ r.fail }}</span></td>
              <td>{{ r.paid }}</td>
              <td><span class="b2-rc-pay" :class="r.payStatus === '已支付' ? 'paid' : 'unpaid'">{{ r.payStatus }}</span></td>
              <td class="b2-rc-remark" :title="r.remark">{{ r.remark || '—' }}</td>
              <td class="col-act">
                <div class="b2-ops">
                  <span v-if="r.payStatus === '待支付'" class="b2-lnk" @click="payId = r.id">去支付</span>
                  <span class="b2-lnk" @click="relaunch(r)">计划复投</span>
                </div>
              </td>
            </tr>
            <tr v-if="!paged.length"><td colspan="9"><div class="b2-empty">暂无符合条件的投放记录</div></td></tr>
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

    <!-- 去支付确认 -->
    <div v-if="payFor" class="b2-modal-mask" @click.self="payId = ''">
      <div class="b2-modal">
        <div class="hd"><span class="tt">确认支付</span><button type="button" class="x" @click="payId = ''">×</button></div>
        <div class="bd">
          <div class="b2-fm"><span class="b2-fm-l">商品</span><div class="b2-fm-v"><b>{{ payFor.goodsName }}</b></div></div>
          <div class="b2-fm"><span class="b2-fm-l">投放总金额</span><div class="b2-fm-v"><b>{{ fmtMoney(payFor.total) }}</b></div></div>
          <div class="b2-fm"><span class="b2-fm-l">创建成功</span><div class="b2-fm-v">{{ payFor.ok }} 个计划</div></div>
          <div v-if="payLinks.length" class="b2-fm"><span class="b2-fm-l">关联计划</span><div class="b2-fm-v">{{ payLinks.map((p) => `${p.name}（${p.status}）`).join('、') }}</div></div>
          <div class="b2-tip">{{ payPaused.length ? `支付成功后 ${payPaused.length} 个已暂停的关联计划恢复投放，支付动作留痕决策日志。` : `支付成功后 ${payFor.ok} 个计划开始投放，支付动作留痕决策日志。` }}</div>
        </div>
        <div class="ft"><button type="button" class="b2-btn" @click="payId = ''">取消</button><button type="button" class="b2-btn primary" @click="confirmPay">确认支付 {{ fmtMoney(payFor.total) }}</button></div>
      </div>
    </div>
  </div>
</template>