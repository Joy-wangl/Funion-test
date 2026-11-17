<script setup lang="ts">
/* JST-商品库：中间聚水潭嵌入区（占位）＋右侧「发布到」向导面板（1 选择策略 / 2 选择店铺）；
   右侧面板可收起为悬浮球，收起后中间嵌入区占满全屏 */
import { computed, ref } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import { pushToast } from '../../components/toast';
import { PUB_NO_STRATEGY, PUB_ROUTE_PLATFORMS, PUB_SHOPS, PUB_STRATEGIES, PLATFORM_LOGO, type PubShop } from './data';

const pubOpen = ref(true);
const step = ref<1 | 2>(1);

interface PubSel {
  name: string;
  method: string;
  shopQ: string;
  platform: string;
  groupOpen: boolean;
  shops: number[];
}
const sel = ref<PubSel[]>([]);
const platforms = PUB_ROUTE_PLATFORMS.tb;
const strategies = computed(() => PUB_STRATEGIES.filter((s) => platforms.includes(s.platform)));
const newSel = (name: string): PubSel => ({ name, method: '', shopQ: '', platform: platforms[0], groupOpen: false, shops: [] });
const selOf = (name: string) => sel.value.find((g) => g.name === name);
const noStrat = computed(() => selOf(PUB_NO_STRATEGY));
/* 与商品创建「发布到」抽屉同口径：不使用策略与具体策略互斥 */
const toggleStrat = (name: string, on: boolean) => {
  if (name === PUB_NO_STRATEGY) {
    sel.value = on ? [newSel(PUB_NO_STRATEGY)] : sel.value.filter((g) => g.name !== PUB_NO_STRATEGY);
  } else {
    const filtered = sel.value.filter((g) => g.name !== PUB_NO_STRATEGY);
    sel.value = on ? [...filtered, newSel(name)] : filtered.filter((g) => g.name !== name);
  }
};
const infoOf = (name: string) => PUB_STRATEGIES.find((s) => s.name === name) ?? null;
/* 店铺互斥：记录每个店铺被哪个策略选中，其他策略内禁用并提示 */
const takenBy = computed(() => {
  const m = new Map<number, string>();
  sel.value.forEach((g) => g.shops.forEach((id) => m.set(id, g.name)));
  return m;
});
const shopsVisible = (g: PubSel) => {
  const q = g.shopQ.trim();
  return PUB_SHOPS.filter((s) => s.platform === g.platform && (!q || s.name.includes(q) || '未分组店铺'.includes(q)));
};
const selectable = (g: PubSel) => shopsVisible(g).filter((s) => !takenBy.value.has(s.id) || g.shops.includes(s.id));
const allChecked = (g: PubSel) => {
  const opts = selectable(g);
  return opts.length > 0 && opts.every((s) => g.shops.includes(s.id));
};
const toggleShop = (g: PubSel, id: number, on: boolean) => {
  g.shops = on ? [...g.shops, id] : g.shops.filter((x) => x !== id);
};
const toggleAll = (g: PubSel, on: boolean) => {
  const ids = selectable(g).map((s) => s.id);
  g.shops = on ? [...new Set([...g.shops, ...ids])] : g.shops.filter((x) => !ids.includes(x));
};
const logoOf = (s: PubShop) => PLATFORM_LOGO[s.platform] ?? '/logos/taobao.png';
/* 步骤门槛：第一步已选策略（不使用策略须填上架方式）；第二步每个策略至少选一店 */
const next1 = computed(() => sel.value.length > 0 && sel.value.every((g) => !!infoOf(g.name) || g.method !== ''));
const next2 = computed(() => sel.value.length > 0 && sel.value.every((g) => g.shops.length > 0));
const footInfo = computed(() => `${sel.value.length} 个策略 · 共 ${sel.value.reduce((n, g) => n + g.shops.length, 0)} 个店铺`);
const submit = () => {
  pushToast(`发布任务已创建：${footInfo.value}`);
  sel.value = [];
  step.value = 1;
};
</script>

<template>
  <div class="jst-page" :class="{ 'pub-collapsed': !pubOpen }">
    <div class="jst-main">
      <div class="jst-embed"><span>聚水潭页面嵌入区</span></div>
    </div>

    <aside class="jst-pub">
      <div class="jst-pub-in">
        <div class="cp-pub-head jst-pub-head">
          <span>发布到</span>
          <div class="jst-steps">
            <span :class="{ active: step === 1 }"><i>1</i>选择策略</span>
            <em />
            <span :class="{ active: step === 2 }"><i>2</i>选择店铺</span>
          </div>
        </div>

        <div class="cp-pub-body jst-pub-body">
          <template v-if="step === 1">
            <div class="jst-idrow">
              <span class="jst-idlabel">宝贝ID<i>*</i></span>
              <span class="jst-idlinks">
                <a href="#" @click.prevent>导出商品</a>
                <a href="#" @click.prevent>导入模板<svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 L6 8 L9.5 4.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></svg></a>
                <span class="jst-idcount">共0个</span>
                <a href="#" @click.prevent>清空</a>
              </span>
            </div>
            <div class="jst-idbox" />
            <p class="jst-idnote">宝贝ID 在别处选择后在此展示，点击 X 可移除，不支持直接编辑</p>

            <label class="cp-pub-strat" :class="noStrat ? 'on' : ''">
              <input
                type="checkbox"
                class="ib-check"
                :checked="!!noStrat"
                @change="toggleStrat(PUB_NO_STRATEGY, ($event.target as HTMLInputElement).checked)"
              />
              <span class="cp-pub-strat-main"><b>{{ PUB_NO_STRATEGY }}</b></span>
            </label>
            <label
              v-for="s in strategies"
              :key="s.name"
              class="cp-pub-strat"
              :class="selOf(s.name) ? 'on' : ''"
            >
              <input
                type="checkbox"
                class="ib-check"
                :checked="!!selOf(s.name)"
                @change="toggleStrat(s.name, ($event.target as HTMLInputElement).checked)"
              />
              <span class="cp-pub-strat-main">
                <b>{{ s.name }}</b>
                <span class="cp-pub-strat-meta">上架方式：{{ s.pubMethod }} · 控利：{{ s.profitMode }} {{ s.profitRate }}</span>
              </span>
            </label>
            <div v-if="noStrat" class="cp-pub-nostrat">
              <div class="cp-pub-label">上架方式<i>*</i></div>
              <div class="cp-pub-radios">
                <label><input type="radio" name="jst-nostrat-m" value="直接上架" :checked="noStrat.method === '直接上架'" @change="noStrat.method = '直接上架'" />直接上架</label>
                <label><input type="radio" name="jst-nostrat-m" value="放入仓库" :checked="noStrat.method === '放入仓库'" @change="noStrat.method = '放入仓库'" />放入仓库</label>
              </div>
            </div>
          </template>

          <template v-else>
            <div v-for="g in sel" :key="g.name" class="cp-pubg">
              <div class="cp-pubg-head">
                <b>{{ g.name }}</b>
                <span v-if="infoOf(g.name)" class="cp-pubg-meta">上架方式：{{ infoOf(g.name)!.pubMethod }}</span>
                <span v-else class="cp-pubg-meta">上架方式：{{ g.method }}</span>
              </div>
              <div class="cp-pubg-body">
                <div class="cp-pub-shopbar">
                  <div class="cp-pub-search">
                    <input v-model="g.shopQ" class="ib-input" placeholder="店铺名称/分组名称" />
                    <button v-if="g.shopQ" type="button" class="cp-pub-clear" title="清除" @click="g.shopQ = ''">
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
                    </button>
                  </div>
                  <BubbleSelect
                    class-name="ib-select cp-pub-plat"
                    :value="g.platform"
                    :options="platforms"
                    @change="(v: string) => (g.platform = v)"
                  />
                </div>
                <div class="cp-pub-group-head">
                  <label>
                    <input
                      type="checkbox"
                      class="ib-check"
                      :checked="allChecked(g)"
                      @change="toggleAll(g, ($event.target as HTMLInputElement).checked)"
                    />
                    <b>未分组店铺</b>
                  </label>
                  <button type="button" class="cp-pub-caret" @click="g.groupOpen = !g.groupOpen">{{ g.groupOpen ? '▼' : '►' }}</button>
                </div>
                <template v-if="g.groupOpen">
                  <label
                    v-for="s in shopsVisible(g)"
                    :key="s.id"
                    class="cp-pub-shop"
                    :class="takenBy.has(s.id) && takenBy.get(s.id) !== g.name ? 'taken' : ''"
                  >
                    <input
                      type="checkbox"
                      class="ib-check"
                      :checked="g.shops.includes(s.id)"
                      :disabled="takenBy.has(s.id) && takenBy.get(s.id) !== g.name"
                      @change="toggleShop(g, s.id, ($event.target as HTMLInputElement).checked)"
                    />
                    <img :src="logoOf(s)" alt="" />
                    <span class="cp-pub-shop-txt">
                      <span class="plat">{{ s.platform }}</span>
                      <span class="name">{{ s.name }}</span>
                    </span>
                    <span v-if="takenBy.has(s.id) && takenBy.get(s.id) !== g.name" class="cp-pub-taken">已被 {{ takenBy.get(s.id) }} 选择</span>
                  </label>
                  <div v-if="shopsVisible(g).length === 0" class="cp-pub-empty">暂无店铺</div>
                </template>
              </div>
            </div>
          </template>
        </div>

        <div class="cp-pub-foot">
          <span v-if="step === 2" class="cp-pub-footinfo">{{ footInfo }}</span>
          <template v-if="step === 1">
            <button class="cp-btn primary" :disabled="!next1" @click="step = 2">下一步</button>
          </template>
          <template v-else>
            <button class="cp-btn" @click="step = 1">上一步</button>
            <button class="cp-btn primary" :disabled="!next2" @click="submit">确认发布</button>
          </template>
        </div>
      </div>
    </aside>

    <!-- 悬浮球：展开态骑在分隔线上＝收起右侧；收起态贴右缘＝展开右侧（中间嵌入区随之全屏） -->
    <button
      type="button"
      class="jst-ball"
      :title="pubOpen ? '收起发布到' : '展开发布到'"
      @click="pubOpen = !pubOpen"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m13 6 6 6-6 6" />
        <path d="m7 6 6 6-6 6" />
      </svg>
    </button>
  </div>
</template>

<style>
/* 整页分栏需铺满壳高度并去内容区留白（同素材中心整页模式） */
.ops-center.app:has(.page.show > .jst-page) { height: 100%; min-height: 0; }
.ops-center .content:has(.page.show > .jst-page) { padding: 0; background: #fff; }
.ops-center .main:has(.page.show > .jst-page),
.ops-center .page.show:has(> .jst-page) { min-height: 0; }

.jst-page { position: relative; display: flex; flex: 1; min-height: 0; background: #f2f3f5; overflow: hidden; }
.jst-main { flex: 1; min-width: 0; display: flex; }
.jst-embed { flex: 1; display: flex; align-items: center; justify-content: center; background: #fff; }
.jst-embed > span { font-size: var(--fs-base); color: #c9cdd4; }

/* 右侧发布到面板：定宽 440，收起态宽度归零（内容定宽防挤压变形） */
.jst-pub { flex: none; width: 440px; border-left: 1px solid var(--color-border-2); background: #fff; overflow: hidden; transition: width 0.24s ease, opacity 0.18s ease; }
.jst-page.pub-collapsed .jst-pub { width: 0; opacity: 0; border-left-width: 0; }
.jst-pub-in { width: 440px; height: 100%; display: flex; flex-direction: column; }
.jst-pub-head { flex: none; }
.jst-pub-body { scrollbar-width: none; }
.jst-pub-body::-webkit-scrollbar { display: none; }

/* 步骤指示器：圆形序号徽＋发丝连接线（参考图） */
.jst-steps { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.jst-steps > span { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-aux); font-weight: 400; color: var(--color-text-3); }
.jst-steps > span > i { font-style: normal; width: 18px; height: 18px; border-radius: 50%; background: #f2f3f5; color: #86909c; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; }
.jst-steps > span.active { color: var(--color-text-1); font-weight: var(--fw-medium); }
.jst-steps > span.active > i { background: var(--color-primary); color: #fff; }
.jst-steps > em { width: 40px; height: 1px; background: var(--color-border); }

/* 宝贝ID 区：标签＋右侧操作链接＋空盒＋说明 */
.jst-idrow { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.jst-idlabel { font-size: var(--fs-base); font-weight: 600; color: var(--color-text); }
.jst-idlabel > i { font-style: normal; color: var(--color-danger); margin-left: 4px; }
.jst-idlinks { display: flex; align-items: center; gap: 14px; font-size: var(--fs-aux); }
.jst-idlinks > a { display: inline-flex; align-items: center; gap: 2px; color: var(--color-primary); cursor: pointer; }
.jst-idlinks > a:hover { text-decoration: underline; }
.jst-idcount { color: var(--color-text-2); }
.jst-idbox { height: 150px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: #fff; }
.jst-idnote { margin: 8px 0 14px; font-size: var(--fs-aux); color: var(--color-text-3); }

/* 悬浮球：展开态骑在面板分隔线中点，收起态贴右缘垂直居中 */
.jst-ball { position: absolute; top: 50%; right: 418px; transform: translateY(-50%); z-index: 5; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--color-border-2); background: #fff; box-shadow: 0 4px 14px rgba(26, 34, 56, 0.14); color: var(--color-primary); cursor: pointer; display: flex; align-items: center; justify-content: center; transition: right 0.24s ease, background-color 0.15s; }
.jst-ball:hover { background: var(--color-primary-light-2); }
.jst-ball > svg { transition: transform 0.24s ease; }
.jst-page.pub-collapsed .jst-ball { right: 16px; }
.jst-page.pub-collapsed .jst-ball > svg { transform: rotate(180deg); }
</style>
