<script setup lang="ts">
/* ---------- 设置 · 全平台黑品管理V2 ----------
   配置与清单分离（用户 2026-11-14 定稿）：页面主体＝等级筛选＋编码等级评分清单（商品编码/系列编码/等级/实测值/推送时间），
   进页直接看各编码评分；每个评级的指标配置收进右端「等级配置」抽屉（S~D 行式条件组＋保存），不占页面主体。 */
import { computed, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import {
  BL_GRADES, BL_GRADE_COLOR, BL_METRIC_NAMES,
  blGradeHits, blMetricMeta, blRuleOf, blSaveRule, blRow,
  type BlCondRow, type BlGrade,
} from './platformBlacklistData';

/* 等级筛选：全部＋S~D（计数＝该档推送命中数）；清单按档顺序平铺，等级列同色芯片 */
const filterGrade = ref<BlGrade | 'all'>('all');
const allHits = computed(() => BL_GRADES.flatMap((g) => blGradeHits(g).map((h) => ({ ...h, grade: g }))));
const shownHits = computed(() => (filterGrade.value === 'all' ? allHits.value : allHits.value.filter((h) => h.grade === filterGrade.value)));
const hitCount = (g: BlGrade) => blGradeHits(g).length;

/* 等级配置抽屉：每档行式条件组（当/且或 + 指标 + 运算符 + 阈值/单位 + 删除 + 添加条件），切档重置未保存编辑 */
const cfgOpen = ref(false);
const grade = ref<BlGrade>('S');
const rows = ref<BlCondRow[]>(blRuleOf(grade.value).rows.map((r) => ({ ...r })));
const savedAt = computed(() => blRuleOf(grade.value).savedAt);
const dirty = computed(() => JSON.stringify(rows.value) !== JSON.stringify(blRuleOf(grade.value).rows));
const openCfg = () => {
  cfgOpen.value = true;
  rows.value = blRuleOf(grade.value).rows.map((r) => ({ ...r }));
};
const switchGrade = (g: BlGrade) => {
  grade.value = g;
  rows.value = blRuleOf(g).rows.map((r) => ({ ...r }));
};
const setMetric = (r: BlCondRow, v: string) => {
  r.metric = v;
  const meta = blMetricMeta(v);
  if (v === '近X日内') r.op = '';
  else if (!meta.ops.includes(r.op)) r.op = meta.ops[0];
};
const addRow = () => { rows.value.push(blRow('且', BL_METRIC_NAMES[0], '大于', '')); };
const save = () => {
  if (rows.value.some((r) => !r.v1.trim())) { pushToast('请完整填写条件阈值', 'error'); return; }
  blSaveRule(grade.value, rows.value);
  pushToast(`已保存 ${grade.value} 档配置`);
};
</script>

<template>
  <div class="pm-page pbl2-page">
    <div class="smg-set-card">
      <!-- 顶行：等级筛选（全部＋S~D 色点计数）＋右端等级配置入口 -->
      <div class="smg-bl-bar">
        <div class="smg-bl-seg pbl2-seg">
          <button type="button" :class="{ on: filterGrade === 'all' }" @click="filterGrade = 'all'">全部({{ allHits.length }})</button>
          <button v-for="g in BL_GRADES" :key="g" type="button" :class="{ on: filterGrade === g }" @click="filterGrade = g">
            <i class="pbl2-dot" :style="{ background: BL_GRADE_COLOR[g] }" />{{ g }} 档({{ hitCount(g) }})
          </button>
        </div>
        <button type="button" class="sg-btn" @click="openCfg">等级配置</button>
      </div>

      <!-- 编码等级评分清单：品控每日推送归档，进页直接看各编码等级与实测值 -->
      <div class="pbl2-sec-title">命中垃圾编码</div>
      <table class="sg-table pbl2-table">
        <thead>
          <tr>
            <th>商品编码</th>
            <th>系列编码</th>
            <th>等级</th>
            <th>订单数量</th>
            <th>评价数量</th>
            <th>差评率</th>
            <th>推送时间</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="h in shownHits" :key="h.grade + h.code">
            <td class="pbl2-code">{{ h.code }}</td>
            <td>{{ h.series }}</td>
            <td><span class="pbl2-grade" :style="{ background: `${BL_GRADE_COLOR[h.grade]}1a`, color: BL_GRADE_COLOR[h.grade] }">{{ h.grade }} 档</span></td>
            <td>{{ h.orders }}</td>
            <td>{{ h.reviews }}</td>
            <td>{{ h.badRate }}</td>
            <td class="ib-meta">{{ h.pushTime }}</td>
          </tr>
          <tr v-if="!shownHits.length"><td colspan="7" class="smg-cat-empty">该等级暂无命中编码</td></tr>
        </tbody>
      </table>
    </div>

    <!-- 等级配置抽屉：S~D 档条件组编辑，保存即时生效 -->
    <div v-if="cfgOpen" class="mv-drawer-mask" @click.self="cfgOpen = false">
      <div class="mv-drawer pbl2-drawer">
        <div class="mv-dr-head">
          <span class="mv-dr-title">等级配置</span>
          <span class="mv-dr-x" @click="cfgOpen = false">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        </div>
        <div class="mv-dr-body">
          <div class="smg-bl-bar">
            <div class="smg-bl-seg pbl2-seg">
              <button v-for="g in BL_GRADES" :key="g" type="button" :class="{ on: grade === g }" @click="switchGrade(g)">
                <i class="pbl2-dot" :style="{ background: BL_GRADE_COLOR[g] }" />{{ g }} 档({{ hitCount(g) }})
              </button>
            </div>
            <div class="pbl2-saved">保存于 {{ savedAt }}</div>
          </div>
          <div class="sg-field">
            <label>垃圾编码命中条件<span class="mv-req">*</span></label>
            <div class="mv-cond-rows">
              <div v-for="(r, i) in rows" :key="r.key" class="mv-cond-row">
                <span v-if="i === 0" class="mv-cond-when">当</span>
                <BubbleSelect v-else class-name="sg-select" :options="['且', '或']" :value="r.conj" class="mv-cond-conj" @change="(v: string) => (r.conj = v as '且' | '或')" />
                <BubbleSelect class-name="sg-select" :options="BL_METRIC_NAMES" :value="r.metric" class="mv-cond-metric" @change="(v: string) => setMetric(r, v)" />
                <BubbleSelect v-if="r.metric !== '近X日内'" class-name="sg-select" :options="blMetricMeta(r.metric).ops" :value="r.op" class="mv-cond-op" @change="(v: string) => (r.op = v)" />
                <div class="mv-cond-val">
                  <input v-model="r.v1" inputmode="decimal" placeholder="阈值" />
                  <span class="mv-cond-unit">{{ blMetricMeta(r.metric).unit }}</span>
                </div>
                <button type="button" class="mv-cond-del" aria-label="删除条件" @click="rows.splice(i, 1)">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6" /></svg>
                </button>
              </div>
              <div>
                <button type="button" class="mv-cond-add" @click="addRow">添加条件</button>
              </div>
            </div>
          </div>
        </div>
        <div class="mv-dr-foot">
          <button type="button" class="sg-btn" @click="cfgOpen = false">关闭</button>
          <button type="button" class="sg-btn primary" :disabled="!dirty" @click="save">保存配置</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
/* 等级分段胶囊：色点+档名+命中数 */
.pbl2-page .smg-bl-seg button { display: inline-flex; align-items: center; }
.pbl2-page .pbl2-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 6px; }
.pbl2-page .pbl2-saved { font-size: var(--fs-aux); color: var(--color-text-3); }
.pbl2-page .pbl2-sec-title { margin: 20px 0 10px; font-size: var(--fs-base); font-weight: 600; color: #232b3a; }
.pbl2-page .sg-btn[disabled] { opacity: 0.5; cursor: not-allowed; }
/* 等级芯片：同筛选色点同色 tint 底 */
.pbl2-page .pbl2-grade { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: var(--fs-aux); font-weight: 500; }
/* 评分清单七列均分偏置：编码/系列略宽、推送时间最宽 */
.ops-center .pbl2-table { table-layout: fixed; }
.ops-center .pbl2-table th:nth-child(1) { width: 15%; }
.ops-center .pbl2-table th:nth-child(2) { width: 15%; }
.ops-center .pbl2-table th:nth-child(3) { width: 9%; }
.ops-center .pbl2-table th:nth-child(4) { width: 12%; }
.ops-center .pbl2-table th:nth-child(5) { width: 12%; }
.ops-center .pbl2-table th:nth-child(6) { width: 12%; }
.ops-center .pbl2-table th:nth-child(7) { width: 25%; }
.pbl2-page .pbl2-code { font-family: var(--font-mono, monospace); }
/* 配置抽屉内顶行：档胶囊＋保存时间（seg 按钮样式原作用域仅 .smg-set-card，抽屉内须同规格镜像） */
.pbl2-drawer .smg-bl-seg button { height: 26px; padding: 0 12px; border: 0; border-radius: 6px; background: none; font-size: var(--fs-aux); color: var(--color-text-2); cursor: pointer; white-space: nowrap; }
.pbl2-drawer .smg-bl-seg button.on { background: var(--color-primary-light); color: var(--color-primary); font-weight: var(--fw-medium); }
.pbl2-drawer .smg-bl-bar { margin-bottom: 16px; }
</style>
