<script setup lang="ts">
/* 停投策略：参数实时生效（直接驱动投放数据页智能建议）＋决策日志审计 */
import { computed, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import { beeState, judge, resetStrategy, fmtIdle, fmtMoney, type AdviceKind } from './beeV2Data';

const s = beeState.strategy;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const stepIdle = (d: number) => { s.idleStopHours = clamp(Math.round((s.idleStopHours + d) * 2) / 2, 0.5, 12); };
const stepSpend = (d: number) => { s.minSpend = clamp(s.minSpend + d, 10, 200); };

const KINDS: { kind: AdviceKind; label: string; color: string }[] = [
  { kind: 'stop', label: '建议止损', color: '#f53f3f' },
  { kind: 'watch', label: '观察', color: '#ff7d00' },
  { kind: 'keep', label: '继续投放', color: '#00b42a' },
  { kind: 'na', label: '非投放中', color: '#c9cdd4' },
];

const judged = computed(() => beeState.plans.map((p) => ({ p, adv: judge(p, s, beeState.topics) })));
const counts = computed(() => KINDS.map((k) => ({ ...k, n: judged.value.filter((j) => j.adv.kind === k.kind).length })));
const total = computed(() => judged.value.length || 1);
const affected = computed(() => {
  const order: Record<AdviceKind, number> = { stop: 0, watch: 1, keep: 2, na: 3 };
  return [...judged.value].sort((a, b) => order[a.adv.kind] - order[b.adv.kind]);
});
const tab = ref<'all' | AdviceKind>('all');
const pvQ = ref('');
const pvSearchOpen = ref(false);
const shown = computed(() => {
  const base = tab.value === 'all' ? affected.value : affected.value.filter((j) => j.adv.kind === tab.value);
  const q = pvQ.value.trim().toLowerCase();
  return q ? base.filter((j) => j.p.name.toLowerCase().includes(q) || j.p.id.includes(q)) : base;
});
const colorOf = (k: AdviceKind) => KINDS.find((x) => x.kind === k)!.color;

/* 决策日志：动作筛选 + 搜索 + 分页，数据增多时仍可定位 */
const logAction = ref('全部动作');
const logQ = ref('');
const logSearchOpen = ref(false);
const logActions = computed(() => ['全部动作', ...new Set(beeState.log.map((l) => l.action))]);
const logFiltered = computed(() => beeState.log.filter((l) => {
  if (logAction.value !== '全部动作' && l.action !== logAction.value) return false;
  const q = logQ.value.trim().toLowerCase();
  return !q || l.plan.toLowerCase().includes(q) || l.detail.toLowerCase().includes(q);
}));
const logPage = ref(1);
const logPageSize = ref(10);
const logPageCount = computed(() => Math.max(1, Math.ceil(logFiltered.value.length / logPageSize.value)));
const logPaged = computed(() => logFiltered.value.slice((logPage.value - 1) * logPageSize.value, logPage.value * logPageSize.value));
const logPageList = computed(() => Array.from({ length: logPageCount.value }, (_, i) => i + 1));
const onLogAction = (v: string) => { logAction.value = v; logPage.value = 1; };
const onLogPageSize = (v: string) => { logPageSize.value = parseInt(v); logPage.value = 1; };

const onReset = () => { resetStrategy(); pushToast('停投策略已恢复默认'); };
const actClass = (a: string) => (a.includes('停投') || a.includes('止损') ? 'danger' : a === '恢复投放' || a === '计划复投' || a === '创建计划' ? 'green' : '');
</script>

<template>
  <div>
    <div class="b2-head">
      <span class="b2-title">停投策略</span>
      <div class="b2-headacts">
        <button type="button" class="b2-btn" @click="onReset">恢复默认</button>
      </div>
    </div>

    <div class="b2-strategy">
      <!-- 参数 -->
      <div class="b2-card">
        <div class="b2-card-t">判定参数</div>

        <div class="b2-param">
          <div class="b2-param-h">
            <span class="b2-param-name">自动停投</span>
            <button type="button" class="b2-switch" :class="{ on: s.autoStop }" @click="s.autoStop = !s.autoStop"><i /></button>
          </div>
          <div class="b2-param-d">开启后命中止损条件（毛利ROI 低于止损线 / 无消耗超阈值 / 日预算撞线）的计划在投放数据页横幅提示，可一键执行停投；关闭时仅展示建议不提示执行。</div>
        </div>

        <div class="b2-param">
          <div class="b2-param-h"><span class="b2-param-name">止损系数</span><span class="b2-param-val">{{ s.stopCoef.toFixed(2) }}</span></div>
          <div class="b2-param-ctl">
            <input v-model.number="s.stopCoef" type="range" class="b2-range" min="0.5" max="1" step="0.05">
          </div>
          <div class="b2-param-d">毛利ROI &lt; 保本ROI × 止损系数 → 建议止损。系数越高，止损触发越早。</div>
        </div>

        <div class="b2-param">
          <div class="b2-param-h"><span class="b2-param-name">目标利润率</span><span class="b2-param-val">{{ (s.targetProfit * 100).toFixed(0) }}%</span></div>
          <div class="b2-param-ctl">
            <input v-model.number="s.targetProfit" type="range" class="b2-range" min="0" max="0.5" step="0.05">
          </div>
          <div class="b2-param-d">毛利ROI ≥ 保本ROI ×（1 + 目标利润率）→ 继续投放；介于止损线与目标线之间 → 观察。</div>
        </div>

        <div class="b2-param">
          <div class="b2-param-h"><span class="b2-param-name">无消耗停投时长</span><span class="b2-param-val">{{ fmtIdle(s.idleStopHours) }}</span></div>
          <div class="b2-param-ctl">
            <div class="b2-step">
              <button type="button" @click="stepIdle(-0.5)">−</button>
              <span class="val">{{ fmtIdle(s.idleStopHours) }}</span>
              <button type="button" @click="stepIdle(0.5)">＋</button>
            </div>
          </div>
          <div class="b2-param-d">投放中计划连续无消耗达到阈值 → 建议止损；流量已断，不受热点窗口保护。</div>
        </div>

        <div class="b2-param">
          <div class="b2-param-h"><span class="b2-param-name">最低消耗门槛</span><span class="b2-param-val">{{ fmtMoney(s.minSpend) }}</span></div>
          <div class="b2-param-ctl">
            <div class="b2-step">
              <button type="button" @click="stepSpend(-10)">−</button>
              <span class="val">{{ fmtMoney(s.minSpend) }}</span>
              <button type="button" @click="stepSpend(10)">＋</button>
            </div>
          </div>
          <div class="b2-param-d">消耗低于门槛时样本不足，仅观察不判定止损，避免误杀起量期计划。</div>
        </div>

        <div class="b2-param">
          <div class="b2-param-h">
            <span class="b2-param-name">热点窗口保护</span>
            <button type="button" class="b2-switch" :class="{ on: s.hotProtect }" @click="s.hotProtect = !s.hotProtect"><i /></button>
          </div>
          <div class="b2-param-d">命中生效热点类目的计划，止损降级为观察，等待窗口流量红利；热点风向页可按话题启停。</div>
        </div>

        <div class="b2-param">
          <div class="b2-param-h">
            <span class="b2-param-name">私域LTV计入判定</span>
            <button type="button" class="b2-switch" :class="{ on: s.ltvJudge }" @click="s.ltvJudge = !s.ltvJudge"><i /></button>
          </div>
          <div class="b2-param-d">开启后，企微私域链路计划按「首单毛利 + 私域复购毛利」两层口径判定止损/目标线。首单常保本微亏，利润赚在私域复购，避免误杀私域型计划；默认关闭，仅按首单毛利判定。</div>
        </div>
      </div>

      <!-- 实时影响 -->
      <div class="b2-card b2-pv-card">
        <div class="b2-pv-head">
          <div class="b2-card-t">实时影响预览</div>
          <div class="b2-isearch" :class="{ open: pvSearchOpen }">
            <button v-if="!pvSearchOpen" type="button" title="搜索计划" @click="pvSearchOpen = true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
            </button>
            <template v-else>
              <input v-model="pvQ" class="b2-input" placeholder="计划名称 / ID" autofocus>
              <button type="button" class="clr" title="清除并收起" @click="pvQ = ''; pvSearchOpen = false">×</button>
            </template>
          </div>
        </div>
        <div class="b2-pv-dist">
          <button
            v-for="c in counts" :key="c.kind" type="button"
            :class="{ dim: tab !== 'all' && tab !== c.kind }"
            :style="{ width: `${(c.n / total) * 100}%`, background: c.color }"
            :title="`${c.label} ${c.n} 个 · 点击只看该判定`"
            @click="tab = c.kind"
          />
        </div>
        <div class="b2-pv-tabs">
          <button type="button" class="b2-pv-tab" :class="{ on: tab === 'all' }" @click="tab = 'all'">全部 <b>{{ judged.length }}</b></button>
          <button v-for="c in counts" :key="c.kind" type="button" class="b2-pv-tab" :class="{ on: tab === c.kind }" @click="tab = c.kind">
            <i :style="{ background: c.color }" />{{ c.label }} <b>{{ c.n }}</b>
          </button>
        </div>
        <div class="b2-pv-list">
          <div v-for="j in shown" :key="j.p.id" class="b2-pv-row" :class="`k-${j.adv.kind}`" :title="j.adv.reason">
            <span class="nm"><i :style="{ background: colorOf(j.adv.kind) }" /><span class="t">{{ j.p.name }}</span></span>
            <span class="b2-pv-evs">
              <span v-for="(e, i) in j.adv.ev" :key="i" class="b2-ev" :class="`ev-${e.tone}`"><em>{{ e.k }}</em>{{ e.v }}</span>
            </span>
            <span class="b2-adv" :class="`adv-${j.adv.kind}`">{{ j.adv.label }}</span>
          </div>
          <div v-if="!shown.length" class="b2-pv-empty">{{ pvQ.trim() ? '未找到匹配的计划 · 换个关键词试试' : '当前参数下暂无该判定的计划 · 调整左侧参数实时刷新' }}</div>
        </div>
      </div>
    </div>

    <!-- 决策日志 -->
    <div class="b2-card b2-log">
      <div class="b2-card-t">决策日志</div>
      <div v-if="!beeState.log.length" class="b2-empty">暂无决策记录 · 毛利编辑 / 停投恢复 / 策略调整 / 热点启停均会留痕</div>
      <template v-else>
        <div class="b2-log-bar">
          <BubbleSelect class-name="sg-select" :value="logAction" :options="logActions" @change="onLogAction" />
          <div class="b2-isearch" :class="{ open: logSearchOpen }">
            <button v-if="!logSearchOpen" type="button" title="搜索日志" @click="logSearchOpen = true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></svg>
            </button>
            <template v-else>
              <input v-model="logQ" class="b2-input" placeholder="计划 / 依据关键词" autofocus @input="logPage = 1">
              <button type="button" class="clr" title="清除并收起" @click="logQ = ''; logSearchOpen = false; logPage = 1">×</button>
            </template>
          </div>
        </div>
        <table>
          <thead><tr><th style="width:170px">时间</th><th style="width:200px">计划 / 对象</th><th style="width:120px">动作</th><th>依据</th></tr></thead>
          <tbody>
            <tr v-for="l in logPaged" :key="l.id">
              <td>{{ l.time }}</td>
              <td>{{ l.plan }}</td>
              <td><span class="act" :class="actClass(l.action)">{{ l.action }}</span></td>
              <td>{{ l.detail }}</td>
            </tr>
            <tr v-if="!logPaged.length"><td colspan="4"><div class="b2-empty">未找到匹配的决策记录</div></td></tr>
          </tbody>
        </table>
        <div class="ib-pagination">
          <div class="ib-pageinfo">共 {{ logFiltered.length }} 条</div>
          <BubbleSelect class-name="ib-page-size" :value="`${logPageSize}条/页`" :options="['10条/页', '20条/页', '50条/页']" @change="onLogPageSize" />
          <div class="ib-pages">
            <button class="ib-pagebtn nav" :disabled="logPage <= 1" @click="logPage--">‹</button>
            <template v-for="p in logPageList" :key="p">
              <button class="ib-pagebtn" :class="p === logPage ? 'active' : ''" @click="logPage = p">{{ p }}</button>
            </template>
            <button class="ib-pagebtn nav" :disabled="logPage >= logPageCount" @click="logPage++">›</button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>