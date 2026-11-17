<script setup lang="ts">
/* ---------- 黑品库 · 平台二级路由复用页 ----------
   平台维度由二级路由下发 prop：清单/计数/检索/新增按平台隔离；
   加白店铺列＝豁免清单：编辑时选中的店铺加白不受限，未选中的本平台店铺全部受限；
   加白仅可选本平台店铺（选店弹窗不再带平台切换）；全部店铺受限档＝无加白店铺；
   双维度 tab（下划线式，同商品策略）：系列编码（含品牌/品类标识） / 母链接（商品ID，同店铺级母链接口径）；
   两 tab 布局一致＝tab 切换 → 查询条件卡 → 列表；
   系列编码档：限制标识＝系列编码（多行录入＋每系列限制整系列/指定编码）／品牌／品类（chip 点选多选，整品牌·整品类限制死无编码档）；编码信息列前置实心类型标签（系列/品牌/品类）与名称垂直居中，区分标签统一浅灰底；
   母链接：输入检索带×标签入列，无限制编码范围；
   两维度第二步均为加白店铺（全部店铺受限/指定加白店铺双档＋选店弹窗）。 */
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import Ellipsis from '../../components/Ellipsis.vue';
import Modal from '../../components/Modal.vue';
import { pushToast } from '../../components/toast';
import { PLATFORM_LOGO } from './data';
import { mvShops } from './moveData';
import { shopBlSeriesOf, shopBlSeriesOptions } from '../permission/shopBlacklistData';
import {
  addPlatBl, addPlatGl, platBlCount, platBlSearch, platGlCount, platGlGoodsOptions, platGlSearch,
  removePlatBl, removePlatGl, savePlatBlEntry, savePlatGlEntry,
  BL_BRAND_OPTS, BL_CAT_OPTS, BL_PLAT_GROUP,
  type PlatBlEntry, type PlatBlGoodsEntry, type PlatBlGoodsRef, type PlatBlSeriesScope,
} from './platformBlacklistData';

/* 限制标识类型：系列编码 / 品牌 / 品类（品牌、品类＝系列编码的大分类，整品牌·整品类限制死，无指定编码档） */
type BlKind = 'series' | 'brand' | 'cat';
const KIND_LABEL: Record<BlKind, string> = { series: '系列', brand: '品牌', cat: '品类' };

/* 当前平台（黑品库二级路由）：店铺口径与清单隔离均以此为准 */
const props = defineProps<{ platform: string }>();

/* 淘系＝淘宝+天猫合并路由：路由内顶部 tab 切换子平台，清单/计数/检索/新增均按当前子平台隔离；
   其余路由单平台（subPlats 长度 1，不渲染 tab），effPlat 即路由名本身 */
const subPlats = computed(() => BL_PLAT_GROUP[props.platform] ?? [props.platform]);
const blPlatSub = ref(subPlats.value[0]);
const effPlat = computed(() => (subPlats.value.length > 1 ? blPlatSub.value : props.platform));

/* ---------- 维度 tab：系列编码 / 母链接 ---------- */
const dim = ref<'series' | 'goods'>('series');

/* ---------- 查询条件（两 tab 各自草稿/已应用；清除钮即时重查） ---------- */
const mkF = () => ({ kw: '', shop: '', by: '' });
const fSeries = reactive(mkF());
const aSeries = reactive(mkF());
const fGoods = reactive(mkF());
const aGoods = reactive(mkF());
const curF = () => (dim.value === 'series' ? fSeries : fGoods);
const curA = () => (dim.value === 'series' ? aSeries : aGoods);
const doSearch = () => { Object.assign(curA(), curF()); };
const doReset = () => { Object.assign(curF(), mkF()); Object.assign(curA(), mkF()); };
const clearKw = () => { curF().kw = ''; curA().kw = ''; };
const clearBy = () => { curF().by = ''; curA().by = ''; };
const clearShop = () => { curF().shop = ''; curA().shop = ''; };
/* 切换平台二级路由：重置子平台 tab 与两 tab 筛选草稿/已应用条件，并收起抽屉/选店弹窗防跨平台残留 */
watch(() => props.platform, () => { blPlatSub.value = subPlats.value[0]; doReset(); pickOpen.value = false; closeDr(); });
/* 淘系内切换子平台 tab（淘宝↔天猫）：同样重置筛选与收起浮层，防跨子平台残留 */
watch(blPlatSub, () => { doReset(); pickOpen.value = false; closeDr(); });

const shopOf = (id: string) => mvShops.find((s) => s.id === id);
const logoOf = (id: string) => PLATFORM_LOGO[shopOf(id)?.platform ?? '淘宝'];
const shopTitle = (e: { shops: string[]; shopScope?: 'all' | 'part' }) => (e.shopScope === 'all' ? '全部店铺受限' : e.shops.map((id) => shopOf(id)?.name ?? id).join('、'));
/* 加白店铺筛选：输入店铺名模糊匹配加白清单；全部店铺受限档无加白店铺，任何店铺检索均不命中 */
const matchOf = (a: ReturnType<typeof mkF>) => (e: { shops: string[]; shopScope?: 'all' | 'part'; createdBy: string }) => {
  const q = a.shop.trim();
  if (q && !(e.shopScope !== 'all' && e.shops.some((id) => (shopOf(id)?.name ?? '').includes(q)))) return false;
  if (a.by.trim() && !e.createdBy.includes(a.by.trim())) return false;
  return true;
};
const seriesRows = computed(() => platBlSearch(effPlat.value, aSeries.kw).filter(matchOf(aSeries)));
const goodsRows = computed(() => platGlSearch(effPlat.value, aGoods.kw).filter(matchOf(aGoods)));
/* 每个标识独立成行：条目与标识一对一摊平（系列/品牌/品类同列），五列各自完整，不做 rowspan 合并 */
interface BlRow { e: PlatBlEntry; kind: BlKind; name: string; scope: 'all' | 'part'; codes: string[] }
const seriesFlat = computed<BlRow[]>(() => seriesRows.value.flatMap((e) => [
  ...e.series.map((s) => ({ e, kind: 'series' as BlKind, name: s.name, scope: s.scope, codes: s.codes })),
  ...e.brands.map((b) => ({ e, kind: 'brand' as BlKind, name: b, scope: 'all' as const, codes: [] as string[] })),
  ...e.cats.map((c) => ({ e, kind: 'cat' as BlKind, name: c, scope: 'all' as const, codes: [] as string[] })),
]));
const goodsFlat = computed(() => goodsRows.value.flatMap((e) => e.goods.map((g) => ({ e, g }))));
/* 区分标签：系列＝全系列/指定编码：N；品牌＝全品牌；品类＝全品类（后两者整类限制死，无指定档） */
const scopeLabel = (r: BlRow) => (r.kind === 'series'
  ? (r.scope === 'all' ? '全系列' : `指定编码：${r.codes.length}`)
  : r.kind === 'brand' ? '全品牌' : '全品类');
const namesOf = (e: PlatBlEntry) => [...e.series.map((s) => s.name), ...e.brands, ...e.cats].join('、');
const gnamesOf = (e: PlatBlGoodsEntry) => e.goods.map((g) => g.name).join('、');
/* 母链接缩略图：同店铺级黑品按 goodsId 哈希取固定素材 */
const BL_THUMBS = ['/products/main.png', '/products/serum.png', '/products/hairpin.png'];
const thumbOf = (goodsId: string) => {
  const n = Number(goodsId);
  return goodsId && Number.isFinite(n) ? BL_THUMBS[Math.abs(n) % BL_THUMBS.length] : '';
};

/* ---------- 第一步标识录入：多行文本框（回车换行＝新增一条，高度跟随内容至上限后内部滚动）＋文件批量导入 ---------- */
/* 限制类型（第一步先选）：系列编码 / 品牌 / 品类；品牌、品类整类限制死无编码范围，录入交互同系列编码 */
const blType = ref<'series' | 'brand' | 'cat'>('series');
const BL_TYPE_OPTS = ['系列编码', '品牌', '品类'];
const blTypeLabel = () => (blType.value === 'series' ? '系列编码' : blType.value === 'brand' ? '品牌' : '品类');
const setBlType = (v: string) => { blType.value = v === '品牌' ? 'brand' : v === '品类' ? 'cat' : 'series'; };
type BlInputKind = 'series' | 'brand' | 'cat' | 'goods';
const activeKind = (): BlInputKind => (dim.value === 'goods' ? 'goods' : blType.value);
const seriesText = ref('');
const goodsText = ref('');
const brandText = ref('');
const catText = ref('');
const detailSeries = ref<PlatBlSeriesScope[]>([]);
const detailGoods = ref<PlatBlGoodsRef[]>([]);
const detailBrands = ref<string[]>([]);
const detailCats = ref<string[]>([]);
const seriesTaRef = ref<HTMLTextAreaElement | null>(null);
const goodsTaRef = ref<HTMLTextAreaElement | null>(null);
const brandTaRef = ref<HTMLTextAreaElement | null>(null);
const catTaRef = ref<HTMLTextAreaElement | null>(null);
const fileRef = ref<HTMLInputElement | null>(null);
const seriesOptions = computed(() => shopBlSeriesOptions().map((o) => o.label));
const goodsOptions = computed(() => platGlGoodsOptions());
const curText = () => {
  const k = activeKind();
  return k === 'goods' ? goodsText : k === 'brand' ? brandText : k === 'cat' ? catText : seriesText;
};
/* 末行＝录入中，回车补 \n 后才计入清单，避免打字过程反复增删条目 */
const tailOf = (t: string) => t.slice(t.lastIndexOf('\n') + 1).trim();
const linesOf = (t: string) => {
  const body = t.endsWith('\n') ? t : t.slice(0, t.lastIndexOf('\n') + 1);
  const out: string[] = [];
  body.split('\n').forEach((raw) => { const v = raw.trim(); if (v && !out.includes(v)) out.push(v); });
  return out;
};
const writeLines = (target: typeof seriesText, lines: string[]) => { target.value = lines.length ? `${lines.join('\n')}\n` : ''; };
/* 手输容错：先精确后模糊命中候选，未命中按原文录入 */
const matchSeries = (v: string) => seriesOptions.value.find((o) => o === v) ?? seriesOptions.value.find((o) => o.includes(v)) ?? v;
const matchGoods = (v: string): PlatBlGoodsRef => {
  const k = v.toLowerCase();
  const hit = goodsOptions.value.find((o) => o.id === v || o.name === v)
    ?? goodsOptions.value.find((o) => o.id.toLowerCase().includes(k) || o.name.includes(v));
  return hit ?? { id: v, name: v };
};
const matchBrand = (v: string) => BL_BRAND_OPTS.find((o) => o === v) ?? BL_BRAND_OPTS.find((o) => o.includes(v)) ?? v;
const matchCat = (v: string) => BL_CAT_OPTS.find((o) => o === v) ?? BL_CAT_OPTS.find((o) => o.includes(v)) ?? v;
const seriesLines = computed(() => {
  const out: string[] = [];
  linesOf(seriesText.value).forEach((l) => { const n = matchSeries(l); if (!out.includes(n)) out.push(n); });
  return out;
});
const goodsLines = computed(() => {
  const out: PlatBlGoodsRef[] = [];
  linesOf(goodsText.value).forEach((l) => { const g = matchGoods(l); if (!out.some((x) => x.id === g.id)) out.push(g); });
  return out;
});
const brandLines = computed(() => {
  const out: string[] = [];
  linesOf(brandText.value).forEach((l) => { const n = matchBrand(l); if (!out.includes(n)) out.push(n); });
  return out;
});
const catLines = computed(() => {
  const out: string[] = [];
  linesOf(catText.value).forEach((l) => { const n = matchCat(l); if (!out.includes(n)) out.push(n); });
  return out;
});
/* 文本为唯一真源：行变化即重算已录清单（同步生效，提交节点校验不受刷新时序影响），已配的限制范围/受限编码按名称保留 */
watch(seriesLines, (names) => {
  detailSeries.value = names.map((n) => detailSeries.value.find((x) => x.name === n) ?? { name: n, scope: 'all', codes: [] });
}, { flush: 'sync' });
watch(goodsLines, (list) => { detailGoods.value = list.map((g) => ({ ...g })); }, { flush: 'sync' });
watch(brandLines, (names) => { detailBrands.value = [...names]; }, { flush: 'sync' });
watch(catLines, (names) => { detailCats.value = [...names]; }, { flush: 'sync' });
/* 当前录入类型的标识键/展示名（母链接键=id 展示=名称，其余键=展示=匹配后名称） */
const lineKey = (k: BlInputKind, l: string) => (k === 'goods' ? matchGoods(l).id : k === 'brand' ? matchBrand(l) : k === 'cat' ? matchCat(l) : matchSeries(l));
const lineLabel = (k: BlInputKind, l: string) => (k === 'goods' ? matchGoods(l).name : lineKey(k, l));
/* 相同标识不支持重复添加：本平台清单已存在即在提交节点剔除并提示（编辑态排除本条目自身标识） */
const pruneDupes = () => {
  const k = activeKind();
  const target = curText();
  const lines = linesOf(target.value);
  const existing = k === 'goods' ? existingGoodsIds.value : k === 'brand' ? existingBrandNames.value : k === 'cat' ? existingCatNames.value : existingSeriesNames.value;
  const bad = lines.filter((l) => existing.includes(lineKey(k, l)));
  if (!bad.length) return;
  writeLines(target, lines.filter((l) => !bad.includes(l)));
  pushToast(`${headOf()}「${bad.map((l) => lineLabel(k, l)).join('、')}」已存在，不支持重复添加`, 'error');
};
/* 失焦/回车/下一步均视为提交：末行补齐换行后剔除重复 */
const commitLines = () => {
  const target = curText();
  if (tailOf(target.value)) target.value += '\n';
  pruneDupes();
};
const dropSeriesTag = (name: string) => {
  writeLines(seriesText, linesOf(seriesText.value).filter((l) => matchSeries(l) !== name));
};
const dropGoodsTag = (id: string) => {
  writeLines(goodsText, linesOf(goodsText.value).filter((l) => matchGoods(l).id !== id));
};
const dropBrandTag = (name: string) => {
  writeLines(brandText, linesOf(brandText.value).filter((l) => matchBrand(l) !== name));
};
const dropCatTag = (name: string) => {
  writeLines(catText, linesOf(catText.value).filter((l) => matchCat(l) !== name));
};
/* 高度跟随行数增长，超出 .pbl-lines 上限后由 max-height 收口内部滚动 */
const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
};
const growAll = () => { grow(seriesTaRef.value); grow(goodsTaRef.value); grow(brandTaRef.value); grow(catTaRef.value); };

/* ---------- 文件导入：下载单列模板（首行表头＋两行示例）／上传 csv·txt 逐行并入文本框 ---------- */
const headOf = () => {
  const k = activeKind();
  return k === 'goods' ? '母链接' : k === 'brand' ? '品牌' : k === 'cat' ? '品类' : '系列编码';
};
const downloadTpl = () => {
  const head = headOf();
  const k = activeKind();
  const sample = k === 'series' ? seriesOptions.value.slice(0, 2)
    : k === 'brand' ? BL_BRAND_OPTS.slice(0, 2)
      : k === 'cat' ? BL_CAT_OPTS.slice(0, 2)
        : goodsOptions.value.slice(0, 2).map((o) => o.id);
  const url = URL.createObjectURL(new Blob([`\uFEFF${head}\n${sample.join('\n')}\n`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `黑品导入模板-${effPlat.value}-${head}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  pushToast('模板已下载，每行填一条后上传即可批量导入');
};
const pickFile = () => fileRef.value?.click();
const onFile = (ev: Event) => {
  const inp = ev.target as HTMLInputElement;
  const f = inp.files?.[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    const rows: string[] = [];
    String(rd.result ?? '').replace(/^\uFEFF/, '').split(/[\n\r,，;；\t]+/).forEach((raw) => {
      const v = raw.trim().replace(/^"|"$/g, '');
      if (v && !['系列编码', '母链接', '品牌', '品类'].includes(v) && !rows.includes(v)) rows.push(v);
    });
    inp.value = '';
    if (!rows.length) { pushToast('文件内没有可导入的数据', 'warning'); return; }
    const target = curText();
    const lines = [...linesOf(target.value)];
    const tail = tailOf(target.value);
    if (tail) lines.push(tail);
    writeLines(target, [...new Set([...lines, ...rows])]);
    pruneDupes();
    pushToast(`已导入 ${rows.length} 条${headOf()}`);
  };
  rd.readAsText(f, 'utf-8');
};

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateShopsPos);
  window.removeEventListener('scroll', updateShopsPos, true);
});

/* ---------- 每系列限制类型：限制整系列（父项锁定）/ 指定编码（标签流点选，全部＝选满当前编码） ---------- */
const codesOfSeries = (s: string) => [...(shopBlSeriesOf(s)?.codes ?? [])];
const setScope = (i: number, v: string) => {
  detailSeries.value = detailSeries.value.map((x, k) => (k === i ? { name: x.name, scope: v === '限制整系列' ? 'all' : 'part', codes: [] } : x));
};
const toggleAllCodes = (i: number) => {
  const all = codesOfSeries(detailSeries.value[i].name);
  const on = detailSeries.value[i].codes.length === all.length;
  detailSeries.value = detailSeries.value.map((x, k) => (k === i ? { ...x, codes: on ? [] : [...all] } : x));
};
const toggleCode = (i: number, c: string) => {
  detailSeries.value = detailSeries.value.map((x, k) => (k === i
    ? { ...x, codes: x.codes.includes(c) ? x.codes.filter((v) => v !== c) : [...x.codes, c] }
    : x));
};
/* 进入第二步前校验：按当前限制类型至少一个标识；系列档另校验指定编码不空 */
const firstStepInvalid = (): string => {
  const k = activeKind();
  if (k === 'goods') return detailGoods.value.length ? '' : '请至少添加一个母链接';
  if (k === 'brand') return detailBrands.value.length ? '' : '请至少添加一个品牌';
  if (k === 'cat') return detailCats.value.length ? '' : '请至少添加一个品类';
  if (!detailSeries.value.length) return '请至少添加一个系列编码';
  const bad = detailSeries.value.find((s) => s.scope === 'part' && !s.codes.length);
  return bad ? `请为系列编码「${bad.name}」至少选择一个受限商品编码` : '';
};

/* ---------- 添加/详情共用同一抽屉本体：drMode 区分添加（空表单）/ 详情（回显已添加条目），两步流程 ---------- */
const drOpen = ref(false);
const drMode = ref<'add' | 'edit'>('edit');
const step = ref<1 | 2>(1);
const detail = ref<PlatBlEntry | null>(null);
const detailG = ref<PlatBlGoodsEntry | null>(null);
const detailShops = ref<string[]>([]);
const detailShopScope = ref<'all' | 'part'>('part');
const openDetail = (e: PlatBlEntry) => {
  detail.value = e;
  detailG.value = null;
  detailSeries.value = e.series.map((s) => ({ ...s, codes: [...s.codes] }));
  detailShops.value = [...e.shops];
  detailShopScope.value = e.shopScope === 'all' ? 'all' : 'part';
  drMode.value = 'edit';
  step.value = 1;
  goodsText.value = '';
  /* 限制类型回显＝条目唯一标识所属类型，文本框按类型回显（同步 watch 重算已录清单） */
  if (e.brands.length) {
    blType.value = 'brand';
    seriesText.value = ''; catText.value = '';
    brandText.value = `${e.brands.join('\n')}\n`;
  } else if (e.cats.length) {
    blType.value = 'cat';
    seriesText.value = ''; brandText.value = '';
    catText.value = `${e.cats.join('\n')}\n`;
  } else {
    blType.value = 'series';
    brandText.value = ''; catText.value = '';
    seriesText.value = e.series.length ? `${e.series.map((s) => s.name).join('\n')}\n` : '';
  }
  drOpen.value = true;
};
const openDetailG = (e: PlatBlGoodsEntry) => {
  detailG.value = e;
  detail.value = null;
  detailGoods.value = e.goods.map((g) => ({ ...g }));
  detailShops.value = [...e.shops];
  detailShopScope.value = e.shopScope === 'all' ? 'all' : 'part';
  drMode.value = 'edit';
  step.value = 1;
  goodsText.value = e.goods.length ? `${e.goods.map((g) => g.id).join('\n')}\n` : '';
  seriesText.value = '';
  brandText.value = '';
  catText.value = '';
  drOpen.value = true;
};
const openAdd = () => {
  detail.value = null;
  detailG.value = null;
  detailSeries.value = [];
  detailGoods.value = [];
  detailShops.value = [];
  detailShopScope.value = 'part';
  blType.value = 'series';
  seriesText.value = '';
  goodsText.value = '';
  brandText.value = '';
  catText.value = '';
  drMode.value = 'add';
  step.value = 1;
  drOpen.value = true;
};
const closeDr = () => { drOpen.value = false; detail.value = null; detailG.value = null; };
const nextStep = () => {
  commitLines();
  const err = firstStepInvalid();
  if (err) { pushToast(err, drMode.value === 'add' ? 'error' : 'warning'); return; }
  step.value = 2;
};
/* 抽屉内多行框高度：打开/切档/切步/文本变化后重算，随内容增长至上限 */
watch([drOpen, step, dim, blType, seriesText, goodsText, brandText, catText], () => nextTick(growAll), { flush: 'post' });
const shopsInvalid = () => detailShopScope.value === 'part' && !detailShops.value.length;
/* 本平台清单已占用的标识（编辑态排除本条目自身），供重复添加拦截 */
const existingSeriesNames = computed(() => platBlSearch(effPlat.value, '').flatMap((e) => (detail.value && e.id === detail.value.id ? [] : e.series.map((s) => s.name))));
const existingGoodsIds = computed(() => platGlSearch(effPlat.value, '').flatMap((e) => (detailG.value && e.id === detailG.value.id ? [] : e.goods.map((g) => g.id))));
const existingBrandNames = computed(() => platBlSearch(effPlat.value, '').flatMap((e) => (detail.value && e.id === detail.value.id ? [] : e.brands)));
const existingCatNames = computed(() => platBlSearch(effPlat.value, '').flatMap((e) => (detail.value && e.id === detail.value.id ? [] : e.cats)));
const saveDetail = () => {
  if (shopsInvalid()) { pushToast('请至少保留一个加白店铺', 'warning'); return; }
  /* 单条目单标识：当前限制类型下的标识列表，首标识留原条目、其余独立建新条目，保证一行一标识 */
  if (dim.value === 'series' && detail.value) {
    const k = blType.value;
    const ids = k === 'series'
      ? detailSeries.value.map((s) => ({ series: [s], brands: [] as string[], cats: [] as string[] }))
      : k === 'brand'
        ? detailBrands.value.map((b) => ({ series: [] as PlatBlSeriesScope[], brands: [b], cats: [] as string[] }))
        : detailCats.value.map((c) => ({ series: [] as PlatBlSeriesScope[], brands: [] as string[], cats: [c] }));
    if (!ids.length) { pushToast('请至少保留一个限制标识', 'warning'); return; }
    const [first, ...rest] = ids;
    savePlatBlEntry(detail.value.id, { series: first.series, brands: first.brands, cats: first.cats, shops: detailShops.value, shopScope: detailShopScope.value });
    rest.forEach((x) => addPlatBl(effPlat.value, { series: x.series, brands: x.brands, cats: x.cats, shops: detailShops.value, shopScope: detailShopScope.value }));
  } else if (dim.value === 'goods' && detailG.value) {
    const [first, ...rest] = detailGoods.value;
    savePlatGlEntry(detailG.value.id, { goods: [first], shops: detailShops.value, shopScope: detailShopScope.value });
    rest.forEach((g) => addPlatGl(effPlat.value, { goods: [g], shops: detailShops.value, shopScope: detailShopScope.value }));
  } else return;
  pushToast('限制配置已更新');
  closeDr();
};
const submitAdd = () => {
  if (shopsInvalid()) { pushToast('请选择加白店铺', 'error'); return; }
  /* 一次添加多选＝每个标识独立成行：按当前限制类型逐标识建条目，禁止合并条目 */
  if (dim.value === 'series') {
    const k = blType.value;
    if (k === 'series') detailSeries.value.forEach((s) => addPlatBl(effPlat.value, { series: [s], shops: detailShops.value, shopScope: detailShopScope.value }));
    else if (k === 'brand') detailBrands.value.forEach((b) => addPlatBl(effPlat.value, { series: [], brands: [b], shops: detailShops.value, shopScope: detailShopScope.value }));
    else detailCats.value.forEach((c) => addPlatBl(effPlat.value, { series: [], cats: [c], shops: detailShops.value, shopScope: detailShopScope.value }));
  } else {
    detailGoods.value.forEach((g) => addPlatGl(effPlat.value, { goods: [g], shops: detailShops.value, shopScope: detailShopScope.value }));
  }
  pushToast('已添加到黑品');
  closeDr();
};

/* ---------- 选店弹窗（抽屉内加白店铺共用；平台由二级路由定死，仅列本平台店铺） ---------- */
const pickOpen = ref(false);
const pickQuery = ref('');
const pickCur = ref<string[]>([]);
const openPick = () => {
  pickCur.value = [...detailShops.value];
  pickQuery.value = '';
  pickOpen.value = true;
};
const pickShops = computed(() => {
  const k = pickQuery.value.trim();
  return mvShops.filter((s) => s.platform === effPlat.value && (!k || s.name.includes(k)));
});
const togglePick = (id: string) => { pickCur.value = pickCur.value.includes(id) ? pickCur.value.filter((x) => x !== id) : [...pickCur.value, id]; };
const pickAllOn = computed(() => pickShops.value.length > 0 && pickShops.value.every((s) => pickCur.value.includes(s.id)));
const togglePickAll = () => {
  pickCur.value = pickAllOn.value
    ? pickCur.value.filter((id) => !pickShops.value.some((s) => s.id === id))
    : [...new Set([...pickCur.value, ...pickShops.value.map((s) => s.id)])];
};
const confirmPick = () => {
  detailShops.value = [...pickCur.value];
  pickOpen.value = false;
};

/* ---------- 删除确认 ---------- */
const delTarget = ref<PlatBlEntry | null>(null);
const delTargetG = ref<PlatBlGoodsEntry | null>(null);
const confirmDel = () => {
  if (delTarget.value) removePlatBl(delTarget.value.id);
  if (delTargetG.value) removePlatGl(delTargetG.value.id);
  pushToast('已删除该黑品限制');
  delTarget.value = null;
  delTargetG.value = null;
};

/* +N 店铺气泡：Teleport body＋fixed 最高层级，避免被白卡 overflow:hidden 裁剪或被邻列内容透盖 */
const shopsPop = ref<{ ids: string[]; x: number; y: number } | null>(null);
let shopsPopTimer = 0;
let shopsPopAnchor: HTMLElement | null = null;
const updateShopsPos = () => {
  if (!shopsPop.value || !shopsPopAnchor) return;
  const r = shopsPopAnchor.getBoundingClientRect();
  shopsPop.value = { ...shopsPop.value, x: r.left, y: r.bottom + 6 };
};
const openShopsPop = (e: { shops: string[] }, ev: MouseEvent) => {
  shopsPopAnchor = ev.currentTarget as HTMLElement;
  window.clearTimeout(shopsPopTimer);
  shopsPop.value = { ids: e.shops.slice(2), x: 0, y: 0 };
  updateShopsPos();
  window.addEventListener('resize', updateShopsPos);
  window.addEventListener('scroll', updateShopsPos, true);
};
const keepShopsPop = () => {
  window.clearTimeout(shopsPopTimer);
};
const closeShopsPop = () => {
  window.clearTimeout(shopsPopTimer);
  shopsPopTimer = window.setTimeout(() => {
    shopsPop.value = null;
    shopsPopAnchor = null;
    window.removeEventListener('resize', updateShopsPos);
    window.removeEventListener('scroll', updateShopsPos, true);
  }, 80);
};
</script>

<template>
  <div class="pm-page pbl1-page">
    <!-- 淘系路由：平台切换 tab（淘宝 / 天猫）；单平台路由不渲染 -->
    <div v-if="subPlats.length > 1" class="sg-tabs pbl-plat-tabs">
      <button
        v-for="p in subPlats"
        :key="p"
        type="button"
        class="sg-tab"
        :class="{ active: blPlatSub === p }"
        @click="blPlatSub = p"
      >{{ p }}</button>
    </div>

    <!-- 维度 tab：系列编码 / 母链接（分段胶囊，与上方平台切换下划线 tab 区分） -->
    <div class="pbl-dimtabs">
      <button type="button" class="pbl-dimtab" :class="{ active: dim === 'series' }" @click="dim = 'series'">系列编码({{ platBlCount(effPlat) }})</button>
      <button type="button" class="pbl-dimtab" :class="{ active: dim === 'goods' }" @click="dim = 'goods'">母链接({{ platGlCount(effPlat) }})</button>
    </div>

    <!-- 查询条件卡：两 tab 各自条件＋添加黑品/重置/查询 -->
    <div class="sg-filter">
      <div class="sg-grid pbl-grid">
        <div class="sg-field">
          <label>{{ dim === 'series' ? '系列编码' : '母链接 / 商品名称' }}</label>
          <span class="sg-inputwrap">
            <input v-model="curF().kw" class="sg-input" :placeholder="dim === 'series' ? '系列编码' : '请输入商品名称或商品ID'" />
            <button v-if="curF().kw" type="button" class="sg-clear" title="清除" @click="clearKw">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
          </span>
        </div>
        <div class="sg-field">
          <label>加白店铺</label>
          <span class="sg-inputwrap">
            <input v-model="curF().shop" class="sg-input" placeholder="请输入店铺名称" />
            <button v-if="curF().shop" type="button" class="sg-clear" title="清除" @click="clearShop">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
          </span>
        </div>
        <div class="sg-field">
          <label>创建人</label>
          <span class="sg-inputwrap">
            <input v-model="curF().by" class="sg-input" placeholder="创建人" />
            <button v-if="curF().by" type="button" class="sg-clear" title="清除" @click="clearBy">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
          </span>
        </div>
        <div class="sg-actions">
          <button type="button" class="sg-btn primary" @click="openAdd">添加黑品</button>
          <button type="button" class="sg-btn" @click="doReset">重置</button>
          <button type="button" class="sg-btn primary" @click="doSearch">查询</button>
        </div>
      </div>
    </div>

    <!-- 清单：编码信息 / 加白店铺 / 创建信息 / 更新信息 / 操作 -->
    <div class="sg-card">
      <table class="sg-table smg-bl-table pbl1-table">
        <thead>
          <tr>
            <th>编码信息</th>
            <th>加白店铺</th>
            <th>创建信息</th>
            <th>更新信息</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <template v-if="dim === 'series'">
            <!-- 一行一标识：五列各自完整渲染，禁止 rowspan 合并展示 -->
            <tr v-for="r in seriesFlat" :key="`${r.e.id}-${r.kind}-${r.name}`">
              <td>
                <div class="ib-product smg-bl-series">
                  <div class="bl-pinfo">
                    <!-- 上层：实心类型标签（系列/品牌/品类）＋标识名称同行垂直居中；下层：浅灰底区分标签（全系列/指定编码：N/全品牌/全品类） -->
                    <div class="pbl-goods">
                      <span class="pbl-type-tag" :class="r.kind">{{ KIND_LABEL[r.kind] }}</span>
                      <div class="ib-pname"><Ellipsis :text="r.name" /></div>
                    </div>
                    <span class="pbl-scope-tag">{{ scopeLabel(r) }}</span>
                  </div>
                </div>
              </td>
              <td>
                <div class="pbl-shops" :title="shopTitle(r.e)">
                  <span v-if="r.e.shopScope === 'all'" class="mv-chip">全部店铺受限</span>
                  <template v-else>
                    <span v-for="id in r.e.shops.slice(0, 2)" :key="id" class="mv-chip">
                      <span class="store-logo"><img :src="logoOf(id)" alt="" /></span>{{ shopOf(id)?.name }}
                    </span>
                    <span v-if="r.e.shops.length > 2" class="pbl-more" @mouseenter="openShopsPop(r.e, $event)" @mouseleave="closeShopsPop">+{{ r.e.shops.length - 2 }}</span>
                    <span v-if="!r.e.shops.length" class="smg-dash">—</span>
                  </template>
                </div>
              </td>
              <td class="pbl-created">
                <div class="pbl-trace"><span class="pbl-trace-lb">创建时间</span><span class="pbl-trace-v">{{ r.e.createdAt }}</span></div>
                <div class="pbl-trace"><span class="pbl-trace-lb">创建人</span><span class="pbl-trace-v">{{ r.e.createdBy }}</span></div>
              </td>
              <td class="pbl-updated">
                <div class="pbl-trace"><span class="pbl-trace-lb">更新时间</span><span class="pbl-trace-v">{{ r.e.updatedAt }}</span></div>
                <div class="pbl-trace"><span class="pbl-trace-lb">操作人</span><span class="pbl-trace-v">{{ r.e.updatedBy }}</span></div>
              </td>
              <td>
                <a class="sg-link" href="javascript:void(0)" @click.prevent="openDetail(r.e)">详情</a>
                <a class="sg-link danger" href="javascript:void(0)" @click.prevent="delTarget = r.e">删除</a>
              </td>
            </tr>
            <tr v-if="!seriesRows.length"><td colspan="5" class="smg-cat-empty">{{ aSeries.kw.trim() ? '无符合条件的黑品限制' : '暂无黑品限制' }}</td></tr>
          </template>
          <template v-else>
            <!-- 一行一母链接：五列各自完整渲染，禁止 rowspan 合并展示 -->
            <tr v-for="r in goodsFlat" :key="`${r.e.id}-${r.g.id}`">
              <td>
                <!-- 母链接：缩略图＋名称＋母链接ID 副行 -->
                <div class="pbl-ggoods">
                  <img v-if="thumbOf(r.g.id)" class="ib-thumb" :src="thumbOf(r.g.id)" alt="" />
                  <div v-else class="ib-thumb bl-thumb-ph"></div>
                  <div class="bl-pinfo">
                    <div class="ib-pname"><Ellipsis :text="r.g.name" /></div>
                    <div class="ib-meta">母链接：{{ r.g.id }}</div>
                  </div>
                </div>
              </td>
              <td>
                <div class="pbl-shops" :title="shopTitle(r.e)">
                  <span v-if="r.e.shopScope === 'all'" class="mv-chip">全部店铺受限</span>
                  <template v-else>
                    <span v-for="id in r.e.shops.slice(0, 2)" :key="id" class="mv-chip">
                      <span class="store-logo"><img :src="logoOf(id)" alt="" /></span>{{ shopOf(id)?.name }}
                    </span>
                    <span v-if="r.e.shops.length > 2" class="pbl-more" @mouseenter="openShopsPop(r.e, $event)" @mouseleave="closeShopsPop">+{{ r.e.shops.length - 2 }}</span>
                    <span v-if="!r.e.shops.length" class="smg-dash">—</span>
                  </template>
                </div>
              </td>
              <td class="pbl-created">
                <div class="pbl-trace"><span class="pbl-trace-lb">创建时间</span><span class="pbl-trace-v">{{ r.e.createdAt }}</span></div>
                <div class="pbl-trace"><span class="pbl-trace-lb">创建人</span><span class="pbl-trace-v">{{ r.e.createdBy }}</span></div>
              </td>
              <td class="pbl-updated">
                <div class="pbl-trace"><span class="pbl-trace-lb">更新时间</span><span class="pbl-trace-v">{{ r.e.updatedAt }}</span></div>
                <div class="pbl-trace"><span class="pbl-trace-lb">操作人</span><span class="pbl-trace-v">{{ r.e.updatedBy }}</span></div>
              </td>
              <td>
                <a class="sg-link" href="javascript:void(0)" @click.prevent="openDetailG(r.e)">详情</a>
                <a class="sg-link danger" href="javascript:void(0)" @click.prevent="delTargetG = r.e">删除</a>
              </td>
            </tr>
            <tr v-if="!goodsRows.length"><td colspan="5" class="smg-cat-empty">{{ aGoods.kw.trim() ? '无符合条件的黑品限制' : '暂无母链接限制' }}</td></tr>
          </template>
        </tbody>
      </table>
    </div>

    <!-- 添加/详情共用抽屉本体：第一步限制标识，第二步加白店铺 -->
    <div v-if="drOpen" class="mv-drawer-mask" @click.self="closeDr">
      <div class="mv-drawer pbl1-drawer">
        <div class="mv-dr-head">
          <span class="mv-dr-title">{{ drMode === 'add' ? '添加到黑品' : '黑品限制详情' }}</span>
          <span class="mv-dr-x" @click="closeDr">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        </div>
        <div class="mv-dr-body">
          <div class="pbl-steps">
            <span class="pbl-step" :class="{ on: step === 1 }"><i>1</i>{{ dim === 'series' ? '限制标识与范围' : '母链接' }}</span>
            <span class="pbl-step-sep" />
            <span class="pbl-step" :class="{ on: step === 2 }"><i>2</i>加白店铺</span>
          </div>
          <template v-if="step === 1">
            <!-- 文件导入：隐藏原生 file 控件，由「上传文件」文字钮触发（两档共用，按当前维度解析） -->
            <input ref="fileRef" type="file" class="pbl-file" accept=".csv,.txt" @change="onFile" />
            <!-- 先选限制类型（系列编码/品牌/品类），再按类型多行录入；品牌、品类整类限制死无编码范围 -->
            <template v-if="dim === 'series'">
              <div class="sg-field">
                <label>限制类型<span class="mv-req">*</span></label>
                <BubbleSelect
                  class-name="sg-select"
                  :value="blTypeLabel()"
                  :options="BL_TYPE_OPTS"
                  @change="setBlType"
                />
              </div>
              <!-- 系列编码：多行录入（回车换行即新增一条）＋文件导入 ＋ 每系列限制类型 -->
              <template v-if="blType === 'series'">
              <div class="sg-field">
                <label>系列编码<span class="mv-req">*</span></label>
                <textarea
                  ref="seriesTaRef"
                  v-model="seriesText"
                  class="sg-input pbl-lines"
                  rows="1"
                  placeholder="每行一条系列编码，回车换行即新增一条"
                  @keyup.enter="commitLines"
                  @blur="commitLines"
                />
                <div class="pbl-import">
                  <button type="button" class="sg-link" @click="downloadTpl">下载模板</button>
                  <button type="button" class="sg-link" @click="pickFile">上传文件</button>
                </div>
              </div>
              <div v-if="detailSeries.length" class="pbl-series-list">
                <div v-for="(s, i) in detailSeries" :key="s.name" class="pbl-series">
                  <div class="pbl-series-head">
                    <span class="pbl-series-name">{{ s.name }}</span>
                    <button type="button" class="pbl-line-x" title="移除" @click="dropSeriesTag(s.name)">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                    </button>
                  </div>
                  <BubbleSelect
                    class-name="sg-select"
                    :value="s.scope === 'all' ? '限制整系列' : '指定编码'"
                    :options="['限制整系列', '指定编码']"
                    @change="(v: string) => setScope(i, v)"
                  />
                  <div v-if="s.scope === 'part'" class="smg-bl-codes edit pbl-series-codes">
                    <button type="button" class="kb-scene-tag" :class="{ on: s.codes.length === codesOfSeries(s.name).length }" @click="toggleAllCodes(i)">全部</button>
                    <button v-for="c in codesOfSeries(s.name)" :key="c" type="button" class="kb-scene-tag" :class="{ on: s.codes.includes(c) }" @click="toggleCode(i, c)">{{ c }}</button>
                  </div>
                </div>
              </div>
              </template>
              <!-- 品牌：录入过程与系列编码一致（多行＋文件导入＋标签回显），整品牌限制死无编码范围 -->
              <template v-else-if="blType === 'brand'">
                <div class="sg-field">
                  <label>品牌<span class="mv-req">*</span></label>
                  <textarea
                    ref="brandTaRef"
                    v-model="brandText"
                    class="sg-input pbl-lines"
                    rows="1"
                    placeholder="每行一条品牌，回车换行即新增一条"
                    @keyup.enter="commitLines"
                    @blur="commitLines"
                  />
                  <div class="pbl-import">
                    <button type="button" class="sg-link" @click="downloadTpl">下载模板</button>
                    <button type="button" class="sg-link" @click="pickFile">上传文件</button>
                  </div>
                  <div v-if="detailBrands.length" class="pbl-linetags">
                    <span v-for="b in detailBrands" :key="b" class="smg-bl-tag">
                      {{ b }}<button type="button" class="smg-bl-tagx" title="移除" @click="dropBrandTag(b)">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                      </button>
                    </span>
                  </div>
                </div>
              </template>
              <!-- 商品品类：同品牌，整品类限制死无编码范围 -->
              <template v-else>
                <div class="sg-field">
                  <label>商品品类<span class="mv-req">*</span></label>
                  <textarea
                    ref="catTaRef"
                    v-model="catText"
                    class="sg-input pbl-lines"
                    rows="1"
                    placeholder="每行一条商品品类，回车换行即新增一条"
                    @keyup.enter="commitLines"
                    @blur="commitLines"
                  />
                  <div class="pbl-import">
                    <button type="button" class="sg-link" @click="downloadTpl">下载模板</button>
                    <button type="button" class="sg-link" @click="pickFile">上传文件</button>
                  </div>
                  <div v-if="detailCats.length" class="pbl-linetags">
                    <span v-for="c in detailCats" :key="c" class="smg-bl-tag">
                      {{ c }}<button type="button" class="smg-bl-tagx" title="移除" @click="dropCatTag(c)">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                      </button>
                    </span>
                  </div>
                </div>
              </template>
            </template>
            <!-- 母链接档：多行录入＋文件导入，无限制编码范围 -->
            <template v-else>
              <div class="sg-field">
                <label>母链接<span class="mv-req">*</span></label>
                <textarea
                  ref="goodsTaRef"
                  v-model="goodsText"
                  class="sg-input pbl-lines"
                  rows="1"
                  placeholder="每行一条母链接 / 商品名称，回车换行即新增一条"
                  @keyup.enter="commitLines"
                  @blur="commitLines"
                />
                <div class="pbl-import">
                  <button type="button" class="sg-link" @click="downloadTpl">下载模板</button>
                  <button type="button" class="sg-link" @click="pickFile">上传文件</button>
                </div>
                <div v-if="detailGoods.length" class="pbl-linetags">
                  <span v-for="g in detailGoods" :key="g.id" class="smg-bl-tag">
                    {{ g.name }}<button type="button" class="smg-bl-tagx" title="移除" @click="dropGoodsTag(g.id)">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                    </button>
                  </span>
                </div>
              </div>
            </template>
          </template>
          <template v-else>
            <div class="sg-field">
              <label>加白店铺<span class="mv-req">*</span></label>
              <BubbleSelect
                class-name="sg-select"
                :value="detailShopScope === 'all' ? '全部店铺受限' : '指定加白店铺'"
                :options="['全部店铺受限', '指定加白店铺']"
                @change="(v: string) => (detailShopScope = v === '全部店铺受限' ? 'all' : 'part')"
              />
              <div v-if="detailShopScope === 'part'" class="mv-chips pbl-dr-chips">
                <span v-for="id in detailShops" :key="id" class="mv-chip">
                  <span class="store-logo"><img :src="logoOf(id)" alt="" /></span>{{ shopOf(id)?.name }}
                  <span class="mv-chip-x" title="移除" @click="detailShops = detailShops.filter((x) => x !== id)">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                  </span>
                </span>
                <button type="button" class="mv-chip-add" title="选择加白店铺" @click="openPick">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" /></svg>
                </button>
              </div>
            </div>
          </template>
        </div>
        <div class="mv-dr-foot">
          <template v-if="step === 1">
            <button class="sg-btn" @click="closeDr">{{ drMode === 'add' ? '取消' : '关闭' }}</button>
            <button class="sg-btn primary" @click="nextStep">下一步</button>
          </template>
          <template v-else>
            <button class="sg-btn" @click="step = 1">上一步</button>
            <button v-if="drMode === 'add'" class="sg-btn primary" @click="submitAdd">确认添加</button>
            <button v-else class="sg-btn primary" @click="saveDetail">保存修改</button>
          </template>
        </div>
      </div>
    </div>

    <!-- 选店弹窗：搜索 + 多选列表（同被搬店铺选店语言） -->
    <div v-if="pickOpen" class="mv-srcmask" @click.self="pickOpen = false">
      <div class="mv-srcmodal pbl1-pickmodal">
        <div class="mv-src-head">
          <span>选择加白店铺（可多选）</span>
          <span class="mv-dr-x" @click="pickOpen = false">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </span>
        </div>
        <div class="mv-src-body">
          <div class="mv-src-search">
            <input v-model="pickQuery" placeholder="搜索店铺名称" />
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </div>
          <div class="mv-shoplist">
            <div v-if="pickShops.length > 0" class="mv-shopitem mv-shopall" :class="pickAllOn ? 'on' : ''" @click="togglePickAll">
              <input type="checkbox" :checked="pickAllOn" />
              <span>全部店铺</span>
            </div>
            <div
              v-for="s in pickShops"
              :key="s.id"
              class="mv-shopitem"
              :class="pickCur.includes(s.id) ? 'on' : ''"
              @click="togglePick(s.id)"
            >
              <input type="checkbox" :checked="pickCur.includes(s.id)" />
              <span class="store-logo"><img :src="PLATFORM_LOGO[s.platform]" alt="" /></span>
              <span>{{ s.name }}</span>
            </div>
            <div v-if="pickShops.length === 0" class="mv-src-empty">无匹配店铺</div>
          </div>
        </div>
        <div class="mv-src-foot">
          <button class="sg-btn" @click="pickOpen = false">取消</button>
          <button class="sg-btn primary" @click="confirmPick">确认</button>
        </div>
      </div>
    </div>

    <!-- 删除确认 -->
    <Modal v-if="delTarget" title="删除黑品限制" @close="delTarget = null">
      <div class="pbl-del-text">
        确认删除「{{ delTarget ? namesOf(delTarget) : '' }}」的黑品限制？删除后该标识在本平台不再受限。
      </div>
      <template #foot>
        <button class="sg-btn" @click="delTarget = null">取消</button>
        <button class="sg-btn primary" @click="confirmDel">确认删除</button>
      </template>
    </Modal>
    <Modal v-if="delTargetG" title="删除黑品限制" @close="delTargetG = null">
      <div class="pbl-del-text">
        确认删除「{{ delTargetG ? gnamesOf(delTargetG) : '' }}」的黑品限制？删除后该母链接在本平台不再受限。
      </div>
      <template #foot>
        <button class="sg-btn" @click="delTargetG = null">取消</button>
        <button class="sg-btn primary" @click="confirmDel">确认删除</button>
      </template>
    </Modal>

    <!-- +N 店铺气泡：挂 body，层级最高，不被卡片裁剪/邻列透盖 -->
    <Teleport to="body">
      <div
        v-if="shopsPop"
        class="pbl-more-pop"
        :style="{ left: `${shopsPop.x}px`, top: `${shopsPop.y}px` }"
        @mouseenter="keepShopsPop"
        @mouseleave="closeShopsPop"
      >
        <span v-for="id in shopsPop.ids" :key="id" class="pbl-more-item">
          <span class="store-logo"><img :src="logoOf(id)" alt="" /></span>{{ shopOf(id)?.name }}
        </span>
      </div>
    </Teleport>
  </div>
</template>

<style>
/* 五列均分（用户 2026-11-15 定案「我要平均」）：编码信息 / 加白店铺 / 创建信息 / 更新信息 / 操作各 20%，
   双类前缀压 .smg-bl-table 三列定宽；fixed 布局下按声明宽生效 */
.ops-center .smg-bl-table.pbl1-table th { width: 20%; }
/* 淘系路由顶部平台切换 tab（淘宝/天猫）：与下方维度 tab 留出间距 */
.pbl1-page .pbl-plat-tabs { margin-bottom: 8px; }
/* 维度 tab（系列编码/母链接）＝分段胶囊：与上方平台切换的下划线 tab 明确区分（2026-11-15 用户红框「跟上方平台切换的tab样式区分开」）；
   容器浅灰底圆角、选中段白底主色字 medium＋轻投影，未选中透明次级色 */
.pbl1-page .pbl-dimtabs { display: inline-flex; gap: 4px; padding: 3px; margin-bottom: 14px; border-radius: 8px; background: var(--color-fill-2); }
.pbl1-page .pbl-dimtabs .pbl-dimtab { height: 28px; padding: 0 14px; border: 0; border-radius: 6px; background: none; font-size: var(--fs-aux); color: var(--color-text-2); cursor: pointer; white-space: nowrap; }
.pbl1-page .pbl-dimtabs .pbl-dimtab.active { background: #fff; color: var(--color-primary); font-weight: var(--fw-medium); box-shadow: 0 1px 2px rgba(31, 35, 41, 0.08); }
/* 查询卡三条件＋按钮组同排右对齐 */
.pbl1-page .pbl-grid .sg-actions { grid-column: 4 / -1; }
/* 编码信息列上下两层：上层＝实心类型标签（系列/品牌/品类）＋标识名称同行垂直居中；下层＝浅灰底区分标签（全系列/指定编码：N/全品牌/全品类，2026-11-15 用户指令统一浅灰底） */
.pbl1-page .pbl-goods { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pbl1-page .pbl-goods .ib-pname { min-width: 0; margin-bottom: 0; font-size: var(--fs-aux); line-height: 20px; color: var(--color-text); font-weight: 500; }
/* 母链接 tab 名称与系列 tab 同档，禁两 tab 字号不一 */
.pbl1-page .bl-pinfo .ib-pname { font-size: var(--fs-aux); line-height: 20px; }
/* 类型标签与区分标签统一规格（22px 高/辅号字/6 圆角/500 字重），仅底色区分：实心三色 vs 浅灰底，禁大小字号参差 */
.pbl1-page .pbl-type-tag { flex: none; display: inline-flex; align-items: center; height: 20px; padding: 0 6px; border-radius: 4px; font-size: 11px; color: #fff; font-weight: var(--fw-medium); }
.pbl1-page .pbl-type-tag.series { background: #4f7cff; }
.pbl1-page .pbl-type-tag.brand { background: #7c5cff; }
.pbl1-page .pbl-type-tag.cat { background: #19a56f; }
.pbl1-page .pbl-scope-tag { display: inline-flex; align-items: center; height: 20px; margin-top: 6px; padding: 0 6px; border-radius: 4px; background: #f1f2f6; color: #5b6472; font-size: 11px; font-weight: var(--fw-medium); }
/* 母链接行：缩略图＋名称/母链接ID 副行，多母链接竖排 */
.pbl1-page .pbl-ggoods { display: flex; align-items: center; gap: 10px; min-width: 0; }
.pbl1-page .pbl-ggoods .ib-thumb { flex: none; }
/* 创建/更新信息：同列两行带标签，标签与值/首列系列名同正文号（仅靠灰色列区分，禁辅号小字）；标签定宽贴本列最长标签并两端对齐（三字标签撑满同宽，值列起点一致无尾随空白）；时间值不折行 */
.pbl1-page .pbl-trace { display: flex; align-items: baseline; gap: 8px; line-height: 20px; }
.pbl1-page .pbl-trace-lb { flex: none; width: 4em; font-size: var(--fs-aux); color: var(--color-text-3); text-align: justify; text-align-last: justify; text-justify: inter-ideograph; }
.pbl1-page .pbl-trace-v { min-width: 0; font-size: var(--fs-aux); color: var(--color-text-2); white-space: nowrap; }
/* 加白店铺列：只读芯片流（logo+店名），芯片与 +N 统一 24 高不换行错位；超出两枚折 +N，悬浮气泡列出其余店铺 */
.pbl1-page .pbl-shops { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.pbl1-page .pbl-shops .mv-chip { height: 24px; padding: 0 8px; gap: 5px; cursor: default; }
.pbl1-page .pbl-shops .mv-chip .store-logo img { width: 16px; height: 16px; border-radius: 4px; display: block; }
.pbl1-page .pbl-more { flex: none; display: inline-flex; align-items: center; height: 24px; padding: 0 8px; border-radius: 6px; background: #eef1f5; font-size: var(--fs-aux); color: #6b7686; cursor: default; }
.pbl1-page .pbl-more:hover { background: var(--color-primary-light); color: var(--color-primary); }
/* +N 气泡：Teleport body＋fixed，z 取全局最高档（高于抽屉/检索气泡），不再被白卡 overflow 裁剪或邻列透盖；类名裸写（Teleport 出 .pbl1-page 作用域） */
.pbl-more-pop { position: fixed; z-index: 4300; display: flex; flex-direction: column; gap: 8px; width: max-content; max-width: 260px; padding: 10px 12px; background: #fff; border: 1px solid #e8ebf1; border-radius: 10px; box-shadow: 0 10px 30px rgba(26, 34, 56, 0.12); }
.pbl-more-item { display: flex; align-items: center; gap: 6px; font-size: var(--fs-aux); color: var(--color-text-2); white-space: nowrap; }
.pbl-more-item .store-logo img { width: 16px; height: 16px; border-radius: 4px; display: block; }
.pbl-more-item .store-logo { width: 16px; height: 16px; margin: 0; border-radius: 4px; }
.pbl1-page .pbl-del-text { font-size: var(--fs-base); color: var(--color-text-2); line-height: 22px; }
.pbl1-page .mv-drawer { width: 520px; }
/* 两步流程步骤条：序号圆点＋文案，当前步主色；字号同正文 */
.pbl1-page .pbl-steps { display: flex; align-items: center; gap: 10px; margin-bottom: 24px; }
.pbl1-page .pbl-step { display: flex; align-items: center; gap: 8px; font-size: var(--fs-base); color: var(--color-text-3); }
.pbl1-page .pbl-step i { display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: var(--color-fill-2); font-style: normal; font-size: 12px; color: var(--color-text-3); }
.pbl1-page .pbl-step.on { color: var(--color-text-1); font-weight: var(--fw-medium); }
.pbl1-page .pbl-step.on i { background: var(--color-primary); color: #fff; }
.pbl1-page .pbl-step-sep { width: 24px; height: 1px; background: var(--color-border); }
/* 多行录入框：同 .sg-input 规格（40 起高 / 10 圆角 / #fbfcfe / #e4e8ef），高度随行数增长，满 6 行后内部滚动（滚动条隐藏） */
.pbl1-page .pbl-lines { height: auto; min-height: 40px; max-height: 150px; padding: 9px 12px; line-height: 22px; overflow-y: auto; resize: none; scrollbar-width: none; }
.pbl1-page .pbl-lines::-webkit-scrollbar { display: none; }
.pbl1-page .pbl-lines::placeholder { color: var(--color-placeholder); font-weight: 400; }
/* 导入行：下载模板 / 上传文件走 .sg-link 文字钮语言（button 需清 UA 边框底色），紧随录入框 */
.pbl1-page .pbl-import { display: flex; align-items: center; gap: 16px; margin-top: 8px; }
.pbl1-page .pbl-import .sg-link { padding: 0; border: 0; background: none; cursor: pointer; }
.pbl1-page .pbl-file { display: none; }
/* 已录标识（母链接档芯片流）：6 圆角浅主色块 ＋ 圆形×钮，字号同正文 */
.pbl1-page .pbl-linetags { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.pbl1-page .pbl-linetags .smg-bl-tag { height: 26px; gap: 2px; padding: 0 4px 0 10px; border-radius: var(--radius-sm); background: var(--color-primary-light); color: var(--color-primary); font-size: var(--fs-base); font-weight: var(--fw-medium); }
.pbl1-page .pbl-linetags .smg-bl-tagx { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; padding: 0; border-radius: 50%; color: inherit; opacity: .5; }
.pbl1-page .pbl-linetags .smg-bl-tagx:hover { opacity: 1; background: var(--color-primary-10); }
/* 每系列一段（无外框）：系列编码小标题＋移除钮 ＋ 限制类型下拉 ＋ 指定编码标签流 */
.pbl1-page .pbl-series-list { display: flex; flex-direction: column; gap: 20px; }
.pbl1-page .pbl-series-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.pbl1-page .pbl-series-name { font-size: var(--fs-base); font-weight: var(--fw-medium); color: var(--color-text-1); }
.pbl1-page .pbl-line-x { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--color-text-3); cursor: pointer; opacity: .6; }
.pbl1-page .pbl-line-x:hover { opacity: 1; background: var(--color-fill-2); color: var(--color-danger, #e5484d); }
.pbl1-page .pbl-series-codes { margin-top: 12px; gap: 8px; }
/* 抽屉字段间距：字段间 24 / 标签下 8 / 芯片行 12，统一呼吸节奏 */
.pbl1-page .pbl1-drawer .mv-dr-body { padding: 24px; }
.pbl1-page .pbl1-drawer .sg-field { margin-bottom: 24px; }
.pbl1-page .pbl1-drawer .sg-field:last-child { margin-bottom: 0; }
.pbl1-page .pbl1-drawer .sg-field > label { display: block; margin-bottom: 8px; }
.pbl1-page .pbl1-drawer .mv-chips { margin-top: 12px; gap: 8px; }
/* 选店弹窗放大（仅本页修饰类，MoveTaskDrawer 同壳弹窗不受影响） */
.pbl1-page .mv-srcmodal.pbl1-pickmodal { width: 680px; max-height: 86vh; }
</style>
