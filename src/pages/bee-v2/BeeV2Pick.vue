<script setup lang="ts">
/* 投流推荐：候选池联动运营中心·上品推荐，五维推荐值（毛利空间/选品分/售后/热点/人群）判断是否适合投流；
   抽屉承载商品画像（卖点/客户画像）＋投放店铺人群画像＋适合度拆解＋投放建议，一键创建带入投放数据页。
   交互规范对齐品控-线上：sg-filter 四列栅格 + BubbleSelect + ib-pagination + 竖排操作链接 + 标题行搜索 icon 展开。 */
import { computed, inject, nextTick, reactive, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import { createPreset } from './beeV2Data';
import {
  pickRows, PICK_TIER_OPTS, PICK_CAT_OPTS, PICK_STORE_OPTS, PICK_HOT_OPTS,
  TIER_LABEL, AGE_BANDS, audienceOf, REC_ASOF, recReasons,
  type PickRow, type StoreAudience,
} from './beeV2PickData';

const emit = defineEmits<{ (e: 'goto', key: 'data' | 'pick' | 'strategy' | 'hot'): void }>();
const goApp = inject<(key: string) => void>('goApp', () => {});

/* ---------- 筛选（草稿/应用分离；搜索在标题行 icon 展开，Enter 生效、清除即查） ---------- */
interface Filters { q: string; tier: string; store: string; cat: string; hot: string }
const emptyFilters = (): Filters => ({ q: '', tier: '全部档位', store: '全部店铺', cat: '全部类目', hot: '全部' });
const draft = reactive(emptyFilters());
const applied = ref(emptyFilters());
const page = ref(1);
const pageSize = ref(20);

const searchOpen = ref(false);
const searchRef = ref<HTMLInputElement | null>(null);
const openSearch = () => { searchOpen.value = true; nextTick(() => searchRef.value?.focus()); };
const onSearchBlur = () => { if (!draft.q.trim()) searchOpen.value = false; };
const clearSearch = () => { draft.q = ''; applyQuery(); };

const applyQuery = () => { applied.value = { ...draft }; page.value = 1; };
const resetQuery = () => { Object.assign(draft, emptyFilters()); applyQuery(); };

const filtered = computed(() => pickRows.value.filter((r) => {
  const f = applied.value;
  if (f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    if (![r.rec.name, r.rec.goodsId, r.profile.shortName].some((s) => s.toLowerCase().includes(q))) return false;
  }
  if (f.tier !== '全部档位' && TIER_LABEL[r.score.tier] !== f.tier) return false;
  if (f.store !== '全部店铺' && r.profile.store !== f.store) return false;
  if (f.cat !== '全部类目' && r.profile.cat !== f.cat) return false;
  if (f.hot === '命中热点' && !r.score.hot) return false;
  if (f.hot === '未命中' && r.score.hot) return false;
  return true;
}));

/* ---------- 分页（品控 ib-pagination 同构） ---------- */
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)));
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pageList = computed((): (number | 'gap')[] => {
  const total = pageCount.value;
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const cur = page.value;
  if (cur <= 6) return [1, 2, 3, 4, 5, 6, 'gap', total];
  if (cur >= total - 5) return [1, 'gap', total - 5, total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'gap', cur - 1, cur, cur + 1, 'gap', total];
});
const jumpVal = ref('1');
const onPageSize = (v: string) => { pageSize.value = parseInt(v, 10) || 20; page.value = 1; };
const onJump = () => {
  const n = parseInt(jumpVal.value, 10);
  if (!Number.isNaN(n)) page.value = Math.min(Math.max(1, n), pageCount.value);
  jumpVal.value = String(page.value);
};

/* ---------- KPI（随筛选联动；档位口径走 hover 说明） ---------- */
const kpi = computed(() => ({
  total: filtered.value.length,
  go: filtered.value.filter((r) => r.score.tier === 'go').length,
  careful: filtered.value.filter((r) => r.score.tier === 'careful').length,
  no: filtered.value.filter((r) => r.score.tier === 'no').length,
}));

/* ---------- 行内派生 ---------- */
const tierAdv = (t: string) => (t === 'go' ? 'adv-keep' : t === 'careful' ? 'adv-watch' : 'adv-stop');
const tierText = (t: string) => (t === 'go' ? 'pk-go' : t === 'careful' ? 'pk-careful' : 'pk-no');
const AGE_START = [18, 25, 35, 45, 55];
const AGE_END = ['24', '34', '44', '54', '+'];
const ageTopOf = (a: StoreAudience) => {
  const idx = a.agePct.map((v, i) => ({ v, i })).sort((x, y) => y.v - x.v).slice(0, 2).map((x) => x.i).sort((x, y) => x - y);
  return idx.length === 2 && idx[1] === idx[0] + 1 ? `${AGE_START[idx[0]]}–${AGE_END[idx[1]]}` : idx.map((i) => AGE_BANDS[i]).join('、');
};
const dimColor = (d: { score: number; weight: number }) => {
  const r = d.score / d.weight;
  return r < 0.4 ? '#f53f3f' : r < 0.7 ? '#ff7d00' : '#00b42a';
};

/* ---------- 画像抽屉 ---------- */
const drawerId = ref<string | null>(null);
const drawerRow = computed(() => pickRows.value.find((r) => r.rec.id === drawerId.value));
const drawerAudience = computed(() => (drawerRow.value ? audienceOf(drawerRow.value.profile.store) : null));
const drawerReasons = computed(() => (drawerRow.value ? recReasons(drawerRow.value.rec.id) : []));
const ageMax = computed(() => (drawerAudience.value ? Math.max(...drawerAudience.value.agePct) : 1));

/* ---------- 一键创建（推荐参数跨页带入投放数据页创建弹窗） ---------- */
const createFrom = (r: PickRow) => {
  if (r.score.tier === 'no') return;
  createPreset.value = {
    goodsName: r.profile.shortName, store: r.profile.store, target: r.profile.target,
    budget: r.profile.budgetSug, marginPct: Math.round(r.score.margin * 100),
    accType: '视频号', bid: r.profile.bidSug, category: r.profile.cat,
    convLink: r.profile.linkSug, privRate: r.profile.privSug?.rate, ltvGross: r.profile.privSug?.ltv,
  };
  drawerId.value = null;
  emit('goto', 'data');
  pushToast(`已带入「${r.profile.shortName}」推荐参数，请确认后创建`);
};
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">投流推荐</span>
      <div class="b2-headacts">
        <span class="b2-pick-search">
          <button v-if="!searchOpen" type="button" class="b2-ps-fold" title="搜索商品名称 / 商品ID" @click="openSearch">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
          </button>
          <span v-else class="sg-inputwrap b2-ps-box">
            <input ref="searchRef" v-model="draft.q" class="b2-input" placeholder="商品名称 / 商品ID" @keyup.enter="applyQuery" @blur="onSearchBlur">
            <button v-if="draft.q" type="button" class="sg-clear" title="清除" @click="clearSearch">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
            <svg class="b2-ps-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
          </span>
        </span>
        <button type="button" class="b2-btn" title="前往运营中心 · 商机中心 · 上品推荐查看完整候选池" @click="goApp('ops-center')">运营中心 · 上品推荐</button>
      </div>
    </div>

    <!-- 查询条件 -->
    <div class="b2-filter">
      <div class="b2-grid">
        <div class="b2-field"><label>推荐档位</label>
          <BubbleSelect class-name="sg-select" :value="draft.tier" :options="PICK_TIER_OPTS" @change="(v: string) => (draft.tier = v)" />
        </div>
        <div class="b2-field"><label>投放店铺</label>
          <BubbleSelect class-name="sg-select" :value="draft.store" :options="PICK_STORE_OPTS" @change="(v: string) => (draft.store = v)" />
        </div>
        <div class="b2-field"><label>商品类目</label>
          <BubbleSelect class-name="sg-select" :value="draft.cat" :options="PICK_CAT_OPTS" @change="(v: string) => (draft.cat = v)" />
        </div>
        <div class="b2-field"><label>热点命中</label>
          <BubbleSelect class-name="sg-select" :value="draft.hot" :options="PICK_HOT_OPTS" @change="(v: string) => (draft.hot = v)" />
        </div>
        <div class="b2-actions">
          <button type="button" class="b2-btn" @click="resetQuery">重置</button>
          <button type="button" class="b2-btn primary" @click="applyQuery">查询</button>
        </div>
      </div>
    </div>

    <!-- KPI -->
    <div class="b2-kcards">
      <div class="b2-kcard" title="候选池来自运营中心·上品推荐，随筛选联动"><span class="k"><i style="background:#4f7cff" />候选商品</span><div class="v">{{ kpi.total }}</div></div>
      <div class="b2-kcard" title="推荐值 ≥75：毛利空间30 + 选品推荐分25 + 售后健康20 + 热点窗口15 + 人群匹配10"><span class="k"><i style="background:#00b42a" />推荐投流</span><div class="v pos">{{ kpi.go }}</div></div>
      <div class="b2-kcard" title="推荐值 55–74：可小预算试投，盯紧毛利ROI 达保本线后再放量"><span class="k"><i style="background:#ff7d00" />谨慎投流</span><div class="v" style="color:#ff7d00">{{ kpi.careful }}</div></div>
      <div class="b2-kcard" title="推荐值 <55：毛利结构或热点窗口不足，暂不建议创建计划"><span class="k"><i style="background:#f53f3f" />不建议投流</span><div class="v neg">{{ kpi.no }}</div></div>
    </div>

    <!-- 候选表 -->
    <div class="b2-tablecard">
      <div class="b2-tblwrap">
        <table class="b2-table b2-pick-table">
          <colgroup>
            <col style="width:220px"><col style="width:172px"><col style="width:152px"><col style="width:104px">
            <col style="width:72px"><col style="width:72px"><col style="width:120px"><col style="width:152px"><col style="width:96px">
          </colgroup>
          <thead>
            <tr>
              <th>商品信息</th>
              <th title="卖点与客户画像摘要，详情见抽屉">商品画像摘要</th>
              <th title="按人群契合度挑选的公司投放店铺">投放店铺与人群</th>
              <th class="num" title="毛利率 =（售价 − 成本）/ 售价；小字为售价 / 成本">毛利空间</th>
              <th class="num" title="运营中心·上品推荐分（0–100），折算权重 25">选品分</th>
              <th class="num" title="近30天退款率，来自运营中心选品池">退款率</th>
              <th title="命中生效热点窗口（热点风向页可启停）">热点窗口</th>
              <th class="num" title="五维加权：毛利空间30 + 选品推荐分25 + 售后健康20 + 热点窗口15 + 人群匹配10">推荐值</th>
              <th class="col-act">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in paged" :key="r.rec.id">
              <td>
                <div class="b2-pk-prod">
                  <img :src="r.rec.img" alt="">
                  <div class="b2-name">
                    <div class="nm" :title="r.rec.name">{{ r.rec.name }}</div>
                    <div class="tm" :title="`商品ID ${r.rec.goodsId} · 来源：运营中心·上品推荐`">{{ r.rec.plat }} · {{ r.rec.store }}</div>
                  </div>
                </div>
              </td>
              <td>
                <div class="b2-pk-tags"><span v-for="pt in r.profile.points.slice(0, 2)" :key="pt" class="b2-pk-point">{{ pt }}</span></div>
                <div class="b2-pk-desc" :title="r.profile.desc">{{ r.profile.desc }}</div>
              </td>
              <td>
                <div class="b2-store" :title="r.profile.store">{{ r.profile.store }}</div>
                <div class="b2-pk-sub">女 {{ audienceOf(r.profile.store).femalePct }}% · {{ ageTopOf(audienceOf(r.profile.store)) }}岁主力</div>
              </td>
              <td class="num">
                <div>{{ Math.round(r.score.margin * 100) }}%</div>
                <div class="b2-pk-sub" title="售价 / 成本">￥{{ r.profile.price }} / ￥{{ r.profile.cost }}</div>
              </td>
              <td class="num">{{ (r.rec.score * 100).toFixed(1) }}</td>
              <td class="num">{{ r.rec.refund }}%</td>
              <td>
                <span v-if="r.score.hot" class="b2-hot" :title="`${r.score.hot.name} · 窗口 ${r.score.hot.windowStart} → ${r.score.hot.windowEnd}`">{{ r.score.hot.name }}</span>
                <span v-else class="b2-hot none">—</span>
              </td>
              <td class="num">
                <div class="b2-pk-score" :class="`t-${r.score.tier}`" :title="r.score.summary">
                  <div class="top"><b :class="tierText(r.score.tier)">{{ r.score.total.toFixed(1) }}</b><span class="b2-adv" :class="tierAdv(r.score.tier)">{{ TIER_LABEL[r.score.tier] }}</span></div>
                  <div class="tr"><i :style="{ width: `${r.score.total}%` }" /></div>
                </div>
              </td>
              <td class="col-act">
                <div class="b2-ops">
                  <span class="b2-lnk" @click="drawerId = r.rec.id">详情</span>
                  <span class="b2-lnk" :class="{ disabled: r.score.tier === 'no' }" :title="r.score.tier === 'no' ? '推荐值低于 55，不建议创建投流计划' : '按推荐参数创建计划'" @click="createFrom(r)">创建计划</span>
                </div>
              </td>
            </tr>
            <tr v-if="!paged.length"><td colspan="9"><div class="b2-empty">暂无符合条件的候选商品</div></td></tr>
          </tbody>
        </table>
      </div>
      <div class="ib-pagination">
        <div class="ib-pageinfo">共 {{ filtered.length }} 条</div>
        <BubbleSelect class-name="ib-page-size" :value="`${pageSize}条/页`" :options="['10条/页', '20条/页', '50条/页']" @change="onPageSize" />
        <div class="ib-pages">
          <button class="ib-pagebtn nav" :disabled="page <= 1" @click="page--">‹</button>
          <template v-for="(p, i) in pageList" :key="i">
            <span v-if="p === 'gap'" class="ib-pagedots">…</span>
            <button v-else class="ib-pagebtn" :class="p === page ? 'active' : ''" @click="page = p">{{ p }}</button>
          </template>
          <button class="ib-pagebtn nav" :disabled="page >= pageCount" @click="page++">›</button>
        </div>
        <div class="ib-jump">
          <span>前往</span>
          <input v-model="jumpVal" class="ib-jump-input" @keyup.enter="onJump">
          <span>页</span>
        </div>
      </div>
    </div>

    <!-- 画像抽屉 -->
    <template v-if="drawerRow">
      <div class="b2-mask" @click="drawerId = null" />
      <div class="b2-drawer">
        <div class="hd"><span class="tt">投流推荐 · {{ drawerRow.profile.shortName }}</span><button type="button" class="x" @click="drawerId = null">×</button></div>
        <div class="bd">
          <div class="b2-sec">
            <div class="b2-sec-t">商品画像</div>
            <div class="b2-pk-hero">
              <img :src="drawerRow.rec.img" alt="">
              <div class="info">
                <div class="nm">{{ drawerRow.rec.name }}</div>
                <div class="meta"><span class="b2-pk-point lg">{{ drawerRow.profile.cat }}</span><span class="b2-pk-point lg">{{ drawerRow.rec.plat }}</span><span class="b2-pk-point lg">{{ drawerRow.rec.season }}</span></div>
              </div>
            </div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">商品ID</span><span class="b2-fv">{{ drawerRow.rec.goodsId }}</span></div>
              <div class="b2-frow"><span class="b2-fl">来源店铺</span><span class="b2-fv" :title="drawerRow.rec.store">{{ drawerRow.rec.store }}</span></div>
              <div class="b2-frow"><span class="b2-fl">售价 / 成本</span><span class="b2-fv">￥{{ drawerRow.profile.price }} / ￥{{ drawerRow.profile.cost }}</span></div>
              <div class="b2-frow"><span class="b2-fl">毛利率</span><span class="b2-fv">{{ Math.round(drawerRow.score.margin * 100) }}%</span></div>
            </div>
            <div class="b2-pk-block">
              <span class="b2-fl">卖点</span>
              <div class="b2-pk-points"><span v-for="pt in drawerRow.profile.points" :key="pt" class="b2-pk-point lg">{{ pt }}</span></div>
            </div>
            <div class="b2-pk-block">
              <span class="b2-fl">客户画像</span>
              <div class="b2-pk-descfull">{{ drawerRow.profile.desc }}</div>
              <div class="b2-pk-sub" style="margin-top:4px">买家：女 {{ drawerRow.profile.femalePct }}% · {{ drawerRow.profile.ageBand.join('、') }}岁 · {{ drawerRow.profile.regions.join(' / ') }}</div>
              <div class="b2-pk-sub" style="margin-top:4px">决策方式：{{ drawerRow.profile.decide }} · 建议链路：{{ drawerRow.profile.linkSug }}<template v-if="drawerRow.profile.privSug">（沉淀 {{ drawerRow.profile.privSug.rate }}% · 单客复购毛利 ￥{{ drawerRow.profile.privSug.ltv }}）</template></div>
              <div class="b2-pk-points" style="margin-top:6px"><span v-for="it in drawerRow.profile.interests" :key="it" class="b2-pk-point">{{ it }}</span></div>
            </div>
            <div class="b2-pk-block">
              <span class="b2-fl">选品依据（运营中心）</span>
              <div v-for="rs in drawerReasons" :key="rs.tag" class="b2-pk-reason">
                <span class="b2-pk-point lg">{{ rs.tag }}</span>
                <span class="ds">{{ rs.desc }}</span>
              </div>
            </div>
            <div class="b2-tip">选品来源：运营中心 · 上品推荐 · 数据截至 {{ REC_ASOF.data }} · 评分更新于 {{ REC_ASOF.score }}</div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">投放店铺人群画像 · {{ drawerRow.profile.store }}</div>
            <template v-if="drawerAudience">
              <div class="b2-pk-block">
                <span class="b2-fl">年龄分布</span>
                <div class="b2-pk-ages">
                  <div v-for="(v, i) in drawerAudience.agePct" :key="AGE_BANDS[i]" class="col">
                    <span class="pct">{{ v }}%</span>
                    <i class="bar" :style="{ height: `${(v / ageMax) * 52}px` }" />
                    <span class="band">{{ AGE_BANDS[i] }}</span>
                  </div>
                </div>
              </div>
              <div class="b2-pk-block">
                <span class="b2-fl">决策方式</span>
                <div class="b2-pk-points"><span class="b2-pk-point lg">{{ drawerAudience.decide }}</span></div>
                <div class="b2-pk-descfull" style="margin-top:4px">{{ drawerAudience.decideDesc }}</div>
                <div class="b2-tip" style="margin-top:6px">年龄与信任比性别/地域更关键：先看主力年龄与决策方式，再定素材口吻与转化链路。</div>
              </div>
              <div class="b2-frows">
                <div class="b2-frow"><span class="b2-fl">消费力</span><span class="b2-fv">{{ drawerAudience.consume }}</span></div>
                <div class="b2-frow"><span class="b2-fl">复购率</span><span class="b2-fv">{{ drawerAudience.repurchase }}%</span></div>
                <div class="b2-frow full"><span class="b2-fl">活跃时段</span><span class="b2-fv">{{ drawerAudience.activeHours }}</span></div>
              </div>
              <div class="b2-pk-block">
                <span class="b2-fl">性别结构</span>
                <div class="b2-pk-gender">
                  <i class="f" :style="{ width: `${drawerAudience.femalePct}%` }" />
                  <i class="m" :style="{ width: `${100 - drawerAudience.femalePct}%` }" />
                </div>
                <div class="b2-pk-gender-lbl"><span>女 {{ drawerAudience.femalePct }}%</span><span>男 {{ 100 - drawerAudience.femalePct }}%</span></div>
              </div>
              <div class="b2-pk-block">
                <span class="b2-fl">地域分布</span>
                <div class="b2-pk-points"><span v-for="rg in drawerAudience.regions" :key="rg" class="b2-pk-region">{{ rg }}</span></div>
              </div>
            </template>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">适合度拆解（推荐值）</div>
            <div v-for="d in drawerRow.score.dims" :key="d.name" class="b2-pk-dim">
              <div class="h">
                <span class="nm">{{ d.name }}</span>
                <span class="w">权重 {{ d.weight }}</span>
                <span class="sc">{{ d.score.toFixed(1) }} / {{ d.weight }}</span>
              </div>
              <div class="tr"><i :style="{ width: `${(d.score / d.weight) * 100}%`, background: dimColor(d) }" /></div>
              <div class="ev">{{ d.evidence }}</div>
            </div>
            <div class="b2-pk-total">
              <span class="v" :class="tierText(drawerRow.score.tier)">{{ drawerRow.score.total.toFixed(1) }}</span>
              <span class="of">/ 100</span>
              <span class="b2-adv" :class="tierAdv(drawerRow.score.tier)" style="margin-left:auto">{{ TIER_LABEL[drawerRow.score.tier] }}</span>
            </div>
          </div>

          <div class="b2-sec">
            <div class="b2-sec-t">投放建议</div>
            <div class="b2-frows">
              <div class="b2-frow"><span class="b2-fl">优化目标</span><span class="b2-fv">{{ drawerRow.profile.target }}</span></div>
              <div class="b2-frow"><span class="b2-fl">建议出价</span><span class="b2-fv">￥{{ drawerRow.profile.bidSug }}</span></div>
              <div class="b2-frow"><span class="b2-fl">建议日预算</span><span class="b2-fv">￥{{ drawerRow.profile.budgetSug }}</span></div>
              <div class="b2-frow"><span class="b2-fl">保本ROI</span><span class="b2-fv">{{ (1 / drawerRow.score.margin).toFixed(2) }}</span></div>
              <div class="b2-frow full"><span class="b2-fl">建议转化链路</span><span class="b2-fv">{{ drawerRow.profile.linkSug }}<template v-if="drawerRow.profile.privSug"> · 首单保本微亏可接受，利润赚在私域复购</template></span></div>
            </div>
            <div class="b2-pk-advice" :class="drawerRow.score.tier" style="margin-top:10px">{{ drawerRow.score.advice }}</div>
          </div>
        </div>
        <div class="ft">
          <button type="button" class="b2-btn" @click="drawerId = null">关闭</button>
          <button type="button" class="b2-btn primary" :disabled="drawerRow.score.tier === 'no'" :title="drawerRow.score.tier === 'no' ? '推荐值低于 55，不建议创建投流计划' : ''" @click="createFrom(drawerRow)">一键创建计划</button>
        </div>
      </div>
    </template>
  </div>
</template>
