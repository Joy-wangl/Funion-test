<script setup lang="ts">
/* ---------- 系列编码知识库 · 素材发布（2026-11-19 新增） ----------
   列表页规范同组内其它页面：页头＋查询卡＋列表卡（卡头右侧独立「创建素材发布任务」按钮）；
   创建走右侧抽屉：发布平台/素材类型下拉、系列编码输入筛选＋候选多选 → 勾选该类型标签下的商品剪辑视频 →
   选单店铺 → 选店铺内商品（店铺商品目录单选／手动输入ID，商品ID与店铺1V1）→ 发布（走任务中心「素材发布」类型）；
   素材库视频卡「发布到」经 pubCreateRequest 预选系列/素材复用本抽屉（单一本体）；
   素材上传历史与创建同源闭环：状态由明细聚合为待执行/执行中/已完成/已取消/执行失败五档，
   操作列按状态分派（待执行可取消发布、已取消与执行失败可重新发布，其余仅详情）；
   行粒度＝单店铺×素材：商品ID店铺内唯一→每任务仅一家店铺一个商品，同批多素材逐行拆开（状态/取消/重新发布均行级），缩略图每行单素材，点击进全屏暗幕视频预览；平台已上移为页签，列表不再重复平台列；
   首列＝店铺卡（平台logo＋加粗店铺名＋店铺ID子行），商品/编码信息复合列上方商品ID、下方系列编码蓝色标签，操作列竖排。 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import BubbleSelect from '../../components/BubbleSelect.vue';
import MultiSelect from '../../components/MultiSelect.vue';
import Modal from '../../components/Modal.vue';
import { pushToast } from '../../components/toast';
import { cbSeries, cbMaterials, cbMaterialMap, materialsOfSeries, CHANNEL_OPTIONS, type CbMaterial } from './codeKbData';
import { PLATFORM_LOGO } from '../ops-center/data';
import { sgProducts, SG_STATUS_META, type SgProduct, type SgTab } from '../ops-center/shopGoodsData';
import {
  PUB_PLATFORMS, PUB_TYPES_OF, PUB_SHOPS_OF, PUB_SHOP_IDS, PUB_STATUSES, PUB_ALL_TYPES, PUB_TYPE_CHANNEL,
  PUB_GOODS_TYPES, PUB_TITLE_TYPES, PUB_MAX_MATERIALS,
  pubTasks, pubVideosOf, pubVideosAll, pubStatusOf, pubItemStatusOf, createPubTask, cancelPubItem, republishPubItem,
  pubCreateRequest, type PubCreatePreset, type PubInput, type PubPlatform, type PubTask, type PubItem,
} from './materialPubData';

/* ---------- 创建抽屉表单：平台/类型下拉，系列输入筛选多选 ---------- */
const createOpen = ref(false);
const platform = ref<PubPlatform>('淘宝');
const platformTypes = computed(() => PUB_TYPES_OF[platform.value]);
const pubType = ref<string>(PUB_TYPES_OF['淘宝'][0]);
const setPlatform = (v: string) => {
  const p = v as PubPlatform;
  if (platform.value === p) return;
  platform.value = p;
  pubType.value = PUB_TYPES_OF[p][0];
  sel.value = [];
  shops.value = [];
  goodsId.value = '';
  goodsMode.value = 'pick';
  goodsQuery.value = '';
  manualId.value = '';
  manualErr.value = '';
  inputs.value = {};
};
const setType = (t: string) => { pubType.value = t; sel.value = []; inputs.value = {}; };
/* 当前类型对应渠道标签：视频卡标签行高亮命中标签 */
const channelOf = (t: string) => PUB_TYPE_CHANNEL[t];

/* ---------- 发布录入：搜推素材/猜你喜欢/微详情需商品ID；搜推素材的素材标题自动取原素材名称，无需手填 ---------- */
const needsGoods = computed(() => PUB_GOODS_TYPES.includes(pubType.value));
const inputs = ref<Record<string, PubInput>>({});
/* 商品维度入口（店铺商品「发布商品素材」）：商品/店铺/平台已具体，抽屉仅补选素材 */
const goodsLock = ref<{ id: string; title: string } | null>(null);
const shopLocked = ref(false);
const platformLocked = ref(false);
/* 商品ID店铺内唯一：任务粒度只挂一个商品，批内全部素材共用 */
const goodsId = ref('');
const ensureInput = (id: string) => {
  if (!inputs.value[id]) inputs.value[id] = { goodsId: '', title: cbMaterialMap[id]?.name ?? '' };
};
/* 详情抽屉录入回显行：素材标题（商品ID已上移到任务级摘要，不在逐素材行重复） */
const inputLineOf = (t: PubTask, mid: string) => {
  const i = t.inputs[mid];
  if (!i || !PUB_TITLE_TYPES.includes(t.pubType) || !i.title) return '';
  return `素材标题 ${i.title}`;
};

/* ---------- 创建发布任务 ---------- */
const seriesIds = ref<string[]>([]);
/* 系列编码：上方输入框筛选＋下方候选面板点选多选（tag-input 盒，已选芯片内联可删） */
const seriesKw = ref('');
const serPanel = ref(false);
const filteredSeries = computed(() => {
  const k = seriesKw.value.trim().toLowerCase();
  if (!k) return cbSeries;
  return cbSeries.filter((s) => s.id.toLowerCase().includes(k) || s.name.toLowerCase().includes(k));
});
/* 取消某系列时同步移除其下已勾素材与录入 */
const removeSeries = (id: string) => {
  seriesIds.value = seriesIds.value.filter((x) => x !== id);
  const pool = new Set(videos.value.map((m) => m.id));
  sel.value = sel.value.filter((mid) => {
    if (pool.has(mid)) return true;
    delete inputs.value[mid];
    return false;
  });
};
const toggleSeries = (id: string) => {
  if (seriesIds.value.includes(id)) removeSeries(id);
  else seriesIds.value = [...seriesIds.value, id];
};
/* 多系列可发布视频并集（去重后按销量降序，名次徽同口径）；商品维度入口不经系列，取全库该类型标签池 */
const videos = computed(() => {
  if (goodsLock.value) return pubVideosAll(pubType.value);
  const seen = new Set<string>();
  const list: CbMaterial[] = [];
  seriesIds.value.forEach((sid) => pubVideosOf(sid, pubType.value).forEach((m) => {
    if (!seen.has(m.id)) { seen.add(m.id); list.push(m); }
  }));
  return list.sort((a, b) => b.sales - a.sales);
});
const sel = ref<string[]>([]);
/* 单次发布素材数量上限（搜推素材 5，其余类型不限） */
const maxSel = computed(() => PUB_MAX_MATERIALS[pubType.value] ?? 0);
const toggleSel = (id: string) => {
  if (sel.value.includes(id)) {
    sel.value = sel.value.filter((v) => v !== id);
    delete inputs.value[id];
  } else {
    if (maxSel.value && sel.value.length >= maxSel.value) { pushToast(`${pubType.value}单次最多发布 ${maxSel.value} 个素材`); return; }
    sel.value = [...sel.value, id];
    ensureInput(id);
  }
};
const selAll = () => {
  const ids = videos.value.map((m) => m.id);
  sel.value = maxSel.value ? ids.slice(0, maxSel.value) : ids;
  sel.value.forEach(ensureInput);
};
const clearSel = () => { sel.value = []; inputs.value = {}; };

/* ---------- 剪辑成片内联网格：同素材库抽屉「剪辑成片」语言（名次徽＋渠道标签＋末尾上传槽） ----------
   直接铺在「商品剪辑视频」标题下方（不出弹窗）；上传写入 cbMaterials（挂当前系列），素材库同源可见 */
const seriesName = computed(() => seriesIds.value.map((id) => cbSeries.find((s) => s.id === id)?.name ?? id).join('、'));
/* 上传剪辑成片：名称＋可用渠道（默认勾选当前发布类型渠道）＋拖拽/选择文件，保存写入素材库 */
const upOpen = ref(false);
const upName = ref('');
const upChannels = ref<string[]>([]);
const upFiles = ref<{ name: string; size: string }[]>([]);
/* 多选系列时上传归属须显式指定（默认首个选中系列）；单系列时不展示该选择行 */
const upSeries = ref('');
const openUpload = () => {
  if (!seriesIds.value.length) { pushToast('请先选择系列编码'); return; }
  upName.value = '';
  upSeries.value = seriesIds.value[0] ?? '';
  upChannels.value = channelOf(pubType.value) ? [channelOf(pubType.value)] : [];
  upFiles.value = [];
  upOpen.value = true;
};
const fmtSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const upInput = ref<HTMLInputElement | null>(null);
const pickUp = () => upInput.value?.click();
const addUpFiles = (list: FileList | null) => {
  if (!list) return;
  Array.from(list).forEach((f) => {
    upFiles.value.push({ name: f.name, size: fmtSize(f.size) });
    if (!upName.value) upName.value = f.name.replace(/\.[^.]+$/, '');
  });
};
const onUpFile = (e: Event) => {
  const input = e.target as HTMLInputElement;
  addUpFiles(input.files);
  input.value = '';
};
const onUpDrop = (e: DragEvent) => {
  e.preventDefault();
  addUpFiles(e.dataTransfer?.files ?? null);
};
const dropUpFile = (i: number) => { upFiles.value.splice(i, 1); };
const saveUpload = () => {
  if (!upName.value.trim()) { pushToast('请填写素材名称'); return; }
  if (!upFiles.value.length) { pushToast('请上传至少一个视频文件'); return; }
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const at = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  const name = upName.value.trim();
  cbMaterials.push({
    id: `MT-U${Date.now()}`,
    name,
    type: '剪辑成片',
    productId: '',
    seriesId: upSeries.value,
    version: 'v1',
    uploader: '七妮妮',
    uploadedAt: at,
    status: '生效',
    compliance: ['合规'],
    sales: 0,
    thumb: '',
    channels: [...upChannels.value],
    files: upFiles.value.map((f) => ({ ...f })),
    versions: [{ version: 'v1', uploader: '七妮妮', uploadedAt: at, note: '首版' }],
  });
  upOpen.value = false;
  pushToast(`已上传剪辑成片「${name}」`);
};
const shops = ref<string[]>([]);
const shopOpts = computed(() => PUB_SHOPS_OF[platform.value]);
/* ---------- 发布店铺选择：芯片流＋虚线加号瓷砖开选店弹窗（同黑品库加白店铺选店语言） ----------
   商品ID店铺内唯一→任务只挂一家店铺：弹窗单选（点选替换），确认才回写 shops；取消/点遮罩丢弃草稿 */
const shopPickOpen = ref(false);
const shopPickQuery = ref('');
const shopPickCur = ref<string[]>([]);
const openShopPick = () => {
  if (shopLocked.value) return;
  shopPickCur.value = [...shops.value];
  shopPickQuery.value = '';
  shopPickOpen.value = true;
};
const shopPickOpts = computed(() => {
  const k = shopPickQuery.value.trim();
  return shopOpts.value.filter((n) => !k || n.includes(k));
});
const toggleShopPick = (n: string) => { shopPickCur.value = [n]; };
const confirmShopPick = () => {
  const next = [...shopPickCur.value];
  /* 商品ID与店铺1V1：换店即清空已选商品，须重选新店内的商品 */
  if (next[0] !== shops.value[0]) clearGoods();
  shops.value = next;
  shopPickOpen.value = false;
};
const removeShop = (n: string) => { shops.value = shops.value.filter((x) => x !== n); clearGoods(); };
const shopLogo = computed(() => PLATFORM_LOGO[platform.value] ?? '');

/* ---------- 店铺内商品：双模式（选择店铺商品／手动输入ID），商品ID与店铺1V1 ----------
   目录来自店铺商品模块（sgProducts 全页签按ID去重），仅列当前发布店铺＋平台下的商品；
   手动输入的ID若命中其它店铺的商品则拒绝（1V1），未命中目录的ID绑定当前店铺 */
const sgCatalog: SgProduct[] = (() => {
  const seen = new Set<string>();
  const out: SgProduct[] = [];
  (Object.keys(sgProducts) as SgTab[]).forEach((k) => sgProducts[k].forEach((p) => {
    if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
  }));
  return out;
})();
const goodsMode = ref<'pick' | 'manual'>('pick');
const goodsQuery = ref('');
const manualId = ref('');
const manualErr = ref('');
const shopGoods = computed(() => {
  const shop = shops.value[0];
  if (!shop) return [];
  return sgCatalog.filter((p) => p.store === shop && p.storePlatform === platform.value);
});
const filteredShopGoods = computed(() => {
  const k = goodsQuery.value.trim().toLowerCase();
  if (!k) return shopGoods.value;
  return shopGoods.value.filter((p) => p.id.toLowerCase().includes(k) || p.title.toLowerCase().includes(k));
});
const goodsInfo = computed(() => sgCatalog.find((p) => p.id === goodsId.value.trim()) ?? null);
const clearGoods = () => { goodsId.value = ''; manualId.value = ''; manualErr.value = ''; goodsQuery.value = ''; };
const pickGoods = (p: SgProduct) => { goodsId.value = p.id; manualId.value = p.id; manualErr.value = ''; };
const setGoodsMode = (m: 'pick' | 'manual') => {
  goodsMode.value = m;
  if (m === 'manual') { manualId.value = goodsId.value; manualErr.value = ''; }
};
const onManualId = (v: string) => {
  manualId.value = v;
  const id = v.trim();
  if (!id) { goodsId.value = ''; manualErr.value = ''; return; }
  const hit = sgCatalog.find((p) => p.id === id);
  if (hit && (hit.store !== shops.value[0] || hit.storePlatform !== platform.value)) {
    goodsId.value = '';
    manualErr.value = `该商品ID属于店铺「${hit.store}」，商品ID与店铺1V1，请更换为当前店铺内的商品`;
    return;
  }
  manualErr.value = '';
  goodsId.value = id;
};
/* 创建表单单一本体：本页按钮、素材库「发布到」、店铺商品「发布商品素材」共用，入口仅预选禁分叉 */
const openCreateWith = (preset: PubCreatePreset) => {
  platformLocked.value = !!preset.platform;
  shopLocked.value = !!preset.shop;
  goodsLock.value = preset.goods ?? null;
  platform.value = preset.platform ?? '淘宝';
  pubType.value = PUB_TYPES_OF[platform.value][0];
  seriesIds.value = preset.seriesId ? [preset.seriesId] : [];
  seriesKw.value = '';
  serPanel.value = false;
  sel.value = [];
  shops.value = preset.shop ? [preset.shop] : [];
  goodsId.value = preset.goods?.id ?? '';
  goodsMode.value = 'pick';
  goodsQuery.value = '';
  manualId.value = preset.goods?.id ?? '';
  manualErr.value = '';
  inputs.value = {};
  const m = preset.materialId ? cbMaterialMap[preset.materialId] : undefined;
  if (m) {
    const combo = PUB_PLATFORMS.flatMap((p) => PUB_TYPES_OF[p].map((t) => ({ p, t })))
      .find(({ t }) => (m.channels ?? []).includes(PUB_TYPE_CHANNEL[t]));
    if (combo && !platformLocked.value) { platform.value = combo.p; pubType.value = combo.t; }
    if (videos.value.some((v) => v.id === m.id)) { sel.value = [m.id]; ensureInput(m.id); }
  }
  createOpen.value = true;
};
const openCreate = () => openCreateWith({ seriesId: '' });
watch(pubCreateRequest, (r) => { if (r) openCreateWith(r); });
const doPublish = () => {
  /* 商品维度入口：系列由所选素材归属回推，店铺/平台锁定不再校验选择 */
  const taskSeries = goodsLock.value
    ? [...new Set(sel.value.map((id) => cbMaterialMap[id]?.seriesId).filter((s): s is string => !!s))]
    : seriesIds.value;
  if (!goodsLock.value && !seriesIds.value.length) { pushToast('请选择系列编码'); return; }
  if (!sel.value.length) { pushToast('请勾选至少一个剪辑视频'); return; }
  if (maxSel.value && sel.value.length > maxSel.value) { pushToast(`${pubType.value}单次最多发布 ${maxSel.value} 个素材`); return; }
  if (!shops.value.length) { pushToast('请选择发布店铺'); return; }
  /* 商品ID任务级单值：店铺内唯一，批内素材共用；先选店再选/录商品 */
  const gid = (goodsLock.value?.id ?? goodsId.value).trim();
  if (needsGoods.value && !gid) { pushToast('请选择或输入商品ID'); return; }
  const finalInputs = Object.fromEntries(sel.value.map((mid) => [mid, {
    goodsId: gid,
    title: inputs.value[mid]?.title?.trim() || cbMaterialMap[mid]?.name || '',
  }]));
  const t = createPubTask(platform.value, taskSeries, pubType.value, shops.value, sel.value, finalInputs);
  createOpen.value = false;
  sel.value = [];
  inputs.value = {};
  goodsId.value = '';
  manualId.value = '';
  manualErr.value = '';
  goodsQuery.value = '';
  pushToast(`发布任务 ${t.id} 已创建，可在任务中心查看执行进度`);
};

/* ---------- 素材上传历史 ---------- */
const emptyFilter = { plat: '全部', kw: '', type: '全部', status: '全部' };
const filter = ref({ ...emptyFilter });
const applied = ref({ ...emptyFilter });
const doSearch = () => { applied.value = { ...filter.value }; page.value = 1; };
const doReset = () => { filter.value = { ...emptyFilter }; applied.value = { ...emptyFilter }; page.value = 1; };
/* 平台页签：逐平台区分，点击即生效（导航式选择器，不走查询按钮）；视频号无类型条件，切入时清掉类型值避免隐藏条件继续过滤 */
const pickPlat = (p: string) => {
  if (filter.value.plat === p) return;
  filter.value.plat = p;
  if (p === '视频号') filter.value.type = '全部';
  doSearch();
};
/* 行粒度＝单店铺×素材：每任务仅一家店铺一个商品，同批多素材逐行拆开，禁堆叠合并行 */
interface PubRow {
  key: string;
  task: PubTask;
  item: PubItem;
  seriesId: string;
  goodsId: string;
  status: string;
}
const rows = computed<PubRow[]>(() => pubTasks
  .flatMap((t) => t.items.map((item) => ({
    key: `${t.id}|${item.shop}|${item.materialId}`,
    task: t,
    item,
    seriesId: t.seriesIds.find((sid) => materialsOfSeries(sid).some((m) => m.id === item.materialId)) || t.seriesIds[0] || '',
    goodsId: t.inputs[item.materialId]?.goodsId || '—',
    status: pubItemStatusOf(item),
  })))
  .filter((r) => {
    const f = applied.value;
    if (f.plat !== '全部' && r.task.platform !== f.plat) return false;
    const k = f.kw.trim().toLowerCase();
    if (k && !r.seriesId.toLowerCase().includes(k) && !r.task.id.toLowerCase().includes(k)) return false;
    if (f.type !== '全部' && r.task.pubType !== f.type) return false;
    if (f.status !== '全部' && r.status !== f.status) return false;
    return true;
  }));

const page = ref(1);
const pageSize = ref(5);
const totalPages = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)));
const pagedRows = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const goPage = (n: number) => { page.value = Math.min(Math.max(1, n), totalPages.value); };
const onPageSize = (v: string) => { const n = parseInt(v, 10); if (n) { pageSize.value = n; page.value = 1; } };
/* 页数收敛：筛选后越界页回落 */
watch(totalPages, (t) => { if (page.value > t) page.value = t; });

/* 状态圆点色档：待执行橙/执行中蓝/已完成绿/已取消灰/执行失败红（明细行状态同档：发布中蓝、成功绿、失败红） */
const statusDot = (s: string) => (s === '待执行' ? 'mp-dot-orange'
  : s === '执行中' || s === '发布中' ? 'mp-dot-blue'
  : s === '已完成' || s === '成功' ? 'mp-dot-green'
  : s === '已取消' ? 'mp-dot-gray'
  : 'mp-dot-red');

/* ---------- 操作列：行级按状态分派（待执行可取消、已取消/执行失败可重新发布，其余仅详情） ---------- */
const cancelTarget = ref<{ task: PubTask; item: PubItem } | null>(null);
const doCancel = () => {
  const c = cancelTarget.value;
  if (!c) return;
  cancelPubItem(c.task, c.item);
  cancelTarget.value = null;
  pushToast(`已取消发布（${c.task.id} · ${c.item.shop}）`);
};
const doRepublish = (r: PubRow) => {
  republishPubItem(r.task, r.item);
  pushToast(`已重新提交发布（${r.task.id} · ${r.item.shop}）`);
};

/* ---------- 缩略图：点开视频预览层（定位到该行素材，同批可翻页） ---------- */
const pvTask = ref<PubTask | null>(null);
const pvIdx = ref(0);
const pvList = computed(() => {
  const t = pvTask.value;
  if (!t) return [];
  return t.materialIds.map((mid) => cbMaterialMap[mid]).filter((m): m is CbMaterial => !!m);
});
const pvCur = computed(() => pvList.value[pvIdx.value]);
const pvOpen = computed(() => !!pvTask.value && pvList.value.length > 0);
const openPv = (t: PubTask, mid?: string) => {
  pvTask.value = t;
  pvIdx.value = mid ? Math.max(0, t.materialIds.indexOf(mid)) : 0;
};
const closePv = () => { pvTask.value = null; pvIdx.value = 0; };
const pvStep = (d: number) => {
  const n = pvList.value.length;
  if (!n) return;
  pvIdx.value = (pvIdx.value + d + n) % n;
};
const onPvKey = (e: KeyboardEvent) => {
  if (!pvOpen.value) return;
  if (e.key === 'Escape') closePv();
  else if (e.key === 'ArrowLeft') pvStep(-1);
  else if (e.key === 'ArrowRight') pvStep(1);
};
watch(pvOpen, (v) => {
  if (v) document.addEventListener('keydown', onPvKey);
  else document.removeEventListener('keydown', onPvKey);
});
onBeforeUnmount(() => document.removeEventListener('keydown', onPvKey));

/* ---------- 历史详情抽屉：逐素材逐店铺回显发布结果（第一版无发布后动作） ---------- */
const detail = ref<PubTask | null>(null);
const closeDetail = () => { detail.value = null; };
/* 任务级商品ID：单商品口径下批内共用，摘要展示一次 */
const detailGoodsId = computed(() => {
  const t = detail.value;
  if (!t) return '';
  return t.materialIds.map((mid) => t.inputs[mid]?.goodsId?.trim()).find((g) => !!g) ?? '';
});
const detailGroups = computed(() => {
  const t = detail.value;
  if (!t) return [];
  return t.materialIds.map((mid) => ({ mid, items: t.items.filter((i) => i.materialId === mid) }));
});
</script>

<template>
  <div class="sg-page mp-page">
    <div class="mp-head">
      <span class="mp-head-t">素材发布</span>
    </div>

    <!-- 查询条件：平台页签逐平台区分（下划线样式）＋系列批次/素材类型/发布状态 -->
    <div class="sg-filter">
      <div class="mp-plattabs">
        <button
          v-for="p in ['全部', ...PUB_PLATFORMS]"
          :key="p"
          type="button"
          class="mp-platview"
          :class="filter.plat === p ? 'on' : ''"
          @click="pickPlat(p)"
        >{{ p }}</button>
      </div>
      <div class="sg-grid mp-grid">
        <div class="sg-field">
          <label>系列编码/批次</label>
          <span class="sg-inputwrap">
            <input
              class="sg-input"
              placeholder="输入系列编码或任务批次"
              :value="filter.kw"
              @input="filter.kw = ($event.target as HTMLInputElement).value"
              @keyup.enter="doSearch"
            >
            <button v-if="filter.kw" type="button" class="sg-clear" title="清除" @click="filter.kw = ''">
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="m9 9 6 6M15 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
            </button>
          </span>
        </div>
        <!-- 视频号单类型无需选择（同创建抽屉口径）：页签=视频号时隐藏素材类型条件 -->
        <div v-if="filter.plat !== '视频号'" class="sg-field">
          <label>素材类型</label>
          <BubbleSelect class-name="sg-select" :value="filter.type" :options="['全部', ...PUB_ALL_TYPES]" @change="(v: string) => (filter.type = v)" />
        </div>
        <div class="sg-field">
          <label>发布状态</label>
          <BubbleSelect class-name="sg-select" :value="filter.status" :options="['全部', ...PUB_STATUSES]" @change="(v: string) => (filter.status = v)" />
        </div>
        <div class="sg-actions">
          <button class="sg-btn" @click="doReset">重置</button>
          <button class="sg-btn primary" @click="doSearch">查询</button>
          <button class="sg-btn primary" @click="openCreate">创建素材发布任务</button>
        </div>
      </div>
    </div>

    <div class="sg-card">
      <div :style="{ overflow: 'auto' }">
        <table class="sg-table mp-table">
          <thead>
            <tr>
              <th style="width: 220px">发布店铺</th>
              <th style="width: 240px">商品/编码信息</th>
              <th style="width: 90px">素材类型</th>
              <th style="width: 92px">缩略图</th>
              <th style="width: 150px">发布人/时间</th>
              <th style="width: 90px">状态</th>
              <th style="width: 80px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in pagedRows" :key="r.key">
              <!-- 店铺卡：每行单店铺（平台logo＋加粗店铺名＋灰色店铺ID子行） -->
              <td>
                <div class="mp-shoprows">
                  <div class="mp-shoprow">
                    <img v-if="PLATFORM_LOGO[r.task.platform]" class="mp-shoplogo" :src="PLATFORM_LOGO[r.task.platform]" :alt="r.task.platform">
                    <div class="mp-shopinfo">
                      <div class="mp-shopname">{{ r.item.shop }}</div>
                      <div class="mp-shopid">店铺ID：{{ PUB_SHOP_IDS[r.item.shop] || '—' }}</div>
                    </div>
                  </div>
                </div>
              </td>
              <!-- 商品/编码信息：上方商品ID，下方该素材归属系列编码标签 -->
              <td>
                <div class="mp-goodscode">
                  <div class="mp-goodsid">{{ r.goodsId }}</div>
                  <div><span class="mp-sertag">{{ r.seriesId }}</span></div>
                </div>
              </td>
              <td>{{ r.task.pubType }}</td>
              <!-- 缩略图：每行单素材，点击预览视频（定位到该素材） -->
              <td class="mp-thumbs-td">
                <div class="mp-thumbs" title="点击预览视频" @click="openPv(r.task, r.item.materialId)">
                  <span class="mp-th-front">
                    <img v-if="cbMaterialMap[r.item.materialId]?.thumb" :src="cbMaterialMap[r.item.materialId]!.thumb" alt="素材缩略图">
                    <i class="mp-th-play" aria-hidden="true"></i>
                  </span>
                </div>
              </td>
              <td>
                <div class="mp-who">{{ r.task.creator }}</div>
                <div class="mp-when">{{ r.task.createdAt }}</div>
              </td>
              <td><span class="mp-state"><i class="sg-dot" :class="statusDot(r.status)" />{{ r.status }}</span></td>
              <td>
                <div class="mp-ops">
                  <a class="sg-link" href="javascript:void(0)" @click="detail = r.task">详情</a>
                  <a v-if="r.status === '待执行'" class="sg-link danger" href="javascript:void(0)" @click="cancelTarget = { task: r.task, item: r.item }">取消发布</a>
                  <a v-if="r.status === '已取消' || r.status === '执行失败'" class="sg-link" href="javascript:void(0)" @click="doRepublish(r)">重新发布</a>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!rows.length" class="sg-empty">
          <div class="sg-empty-wrap"><div class="sg-empty-icon">◌</div><div>暂无匹配的发布历史</div></div>
        </div>
      </div>
      <div class="ib-pagination">
        <div class="ib-pageinfo">共 {{ rows.length }} 条发布记录</div>
        <BubbleSelect class-name="ib-page-size" :default-value="pageSize + '条/页'" :options="['5条/页', '10条/页', '20条/页']" @change="onPageSize" />
        <div class="ib-pages">
          <button class="ib-pagebtn nav" :disabled="page === 1" @click="goPage(page - 1)">‹</button>
          <button v-for="n in totalPages" :key="n" class="ib-pagebtn" :class="page === n ? 'active' : ''" @click="goPage(n)">{{ n }}</button>
          <button class="ib-pagebtn nav" :disabled="page === totalPages" @click="goPage(page + 1)">›</button>
        </div>
      </div>
    </div>

    <!-- 创建素材发布任务抽屉：平台/类型下拉、系列输入筛选多选 → 勾选剪辑视频 → 选店铺 → 选店铺内商品 -->
    <Teleport to="body">
      <div v-if="createOpen" class="mp-drawer-mask" @click.self="createOpen = false">
        <div class="mp-drawer mp-cdr">
          <div class="mp-drawer-head">
            <div class="mp-dh-title"><span>创建素材发布任务</span></div>
            <button class="mp-drawer-close" @click="createOpen = false">×</button>
          </div>
          <div class="mp-drawer-body">
            <div class="sg-field">
              <label>发布平台<span class="mp-req">*</span></label>
              <BubbleSelect v-if="!platformLocked" class-name="sg-select" :value="platform" :options="PUB_PLATFORMS" @change="setPlatform" />
              <div v-else class="mp-lockval">{{ platform }}</div>
            </div>
            <div v-if="!goodsLock" class="sg-field">
              <label>系列编码<span class="mp-req">*</span></label>
              <div class="mp-serwrap">
                <div class="mp-serbox">
                  <span v-for="id in seriesIds" :key="id" class="mp-serchip">
                    {{ id }}
                    <i aria-hidden="true" @mousedown.prevent @click="removeSeries(id)">×</i>
                  </span>
                  <input
                    class="mp-serinput"
                    placeholder="输入系列编码或名称筛选"
                    :value="seriesKw"
                    @input="seriesKw = ($event.target as HTMLInputElement).value; serPanel = true"
                    @focus="serPanel = true"
                    @blur="serPanel = false"
                  >
                </div>
                <div v-if="serPanel" class="mp-serpanel">
                  <button
                    v-for="s in filteredSeries"
                    :key="s.id"
                    type="button"
                    class="mp-seropt"
                    :class="seriesIds.includes(s.id) ? 'on' : ''"
                    @mousedown.prevent
                    @click="toggleSeries(s.id)"
                  >
                    <span class="cd">{{ s.id }}</span>
                    <span class="nm">{{ s.name }}</span>
                    <span v-if="seriesIds.includes(s.id)" class="ck">✓</span>
                  </button>
                  <div v-if="!filteredSeries.length" class="mp-sernone">无匹配系列</div>
                </div>
              </div>
            </div>
            <div v-if="platform !== '视频号'" class="sg-field">
              <label>素材类型<span class="mp-req">*</span></label>
              <BubbleSelect class-name="sg-select" :value="pubType" :options="platformTypes" @change="setType" />
            </div>
            <!-- 剪辑成片直接内联铺陈在标题下方（不出弹窗）：网格语言同素材库剪辑成片（名次徽＋渠道标签＋末尾上传槽） -->
            <div class="sg-field">
              <div class="mp-cliphead">
                <label>商品剪辑视频<span class="mp-req">*</span></label>
                <div class="mp-pick-extra">
                  <span class="mp-pick-count">已选 {{ sel.length }} / 共 {{ videos.length }}</span>
                  <a v-if="videos.length" class="sg-link" href="javascript:void(0)" @click="selAll">全选</a>
                  <a v-if="sel.length" class="sg-link" href="javascript:void(0)" @click="clearSel">清空</a>
                </div>
              </div>
              <div class="mp-pick-body">
                <div v-if="videos.length" class="mp-pick-grid">
                  <div v-for="(m, i) in videos" :key="m.id" class="mp-pick-card" :class="{ on: sel.includes(m.id) }" @click="toggleSel(m.id)">
                    <span class="mp-pick-rank" :class="i < 3 ? 'hot' : ''">{{ i + 1 }}</span>
                    <div class="mp-vthumb">
                      <img v-if="m.thumb" :src="m.thumb" :alt="m.name" />
                      <i class="mp-vplay" aria-hidden="true"></i>
                      <span v-if="sel.includes(m.id)" class="mp-vcheck" aria-hidden="true">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                      </span>
                    </div>
                    <div class="mp-pick-name" :title="m.name">{{ m.name }}</div>
                    <div class="mp-pick-meta" :title="`上传时间：${m.uploadedAt}`">上传时间：{{ m.uploadedAt }}</div>
                    <div class="mp-pick-meta" :title="`创建人：${m.uploader}`">创建人：{{ m.uploader }}</div>
                    <div class="mp-vtags">
                      <span v-for="c in m.channels ?? []" :key="c" class="mp-vtag" :class="{ hit: c === channelOf(pubType) }">{{ c }}</span>
                    </div>
                  </div>
                  <!-- 上传槽：与素材库剪辑成片网格末尾同语言，上传后与素材库同源可见；商品维度入口仅补选既有素材不开放上传 -->
                  <div v-if="!goodsLock" class="mp-pick-card mp-pick-upload" @click.stop="openUpload">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m0 0 4 4m-4-4-4 4" /><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></svg>
                    <span class="t">上传剪辑成片</span>
                    <small>拖拽或选择视频文件</small>
                  </div>
                </div>
                <!-- 无候选时不铺空状态占位：仅保留上传槽；商品维度入口不开放上传则整块不渲染 -->
                <div v-else-if="!goodsLock" class="mp-pick-emptywrap">
                  <div class="mp-pick-card mp-pick-upload solo" @click.stop="openUpload">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m0 0 4 4m-4-4-4 4" /><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /></svg>
                    <span class="t">上传剪辑成片</span>
                    <small>拖拽或选择视频文件</small>
                  </div>
                </div>
              </div>
            </div>
            <!-- 发布店铺：先选店，再选店铺内的商品（商品ID与店铺1V1，任务仅挂一家店铺） -->
            <div class="sg-field">
              <label>发布店铺<span class="mp-req">*</span></label>
              <div class="mv-chips">
                <span v-for="n in shops" :key="n" class="mv-chip">
                  <span class="store-logo"><img :src="shopLogo" alt="" /></span>{{ n }}
                  <span v-if="!shopLocked" class="mv-chip-x" title="移除" @click="removeShop(n)">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                  </span>
                </span>
                <button v-if="!shopLocked" type="button" class="mv-chip-add" title="选择发布店铺" @click="openShopPick">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" /></svg>
                </button>
              </div>
            </div>
            <!-- 商品（店铺内）：目录单选／手动输入ID 双模式；商品维度入口只读锁定；视频号第一版不录入 -->
            <div v-if="goodsLock || needsGoods" class="sg-field">
              <label>商品<span class="mp-req">*</span></label>
              <div v-if="goodsLock" class="mp-lockval mp-lockgoods" :title="goodsLock?.title">
                <span class="t">{{ goodsLock?.title }}</span>
                <i>商品ID：{{ goodsLock?.id }}</i>
              </div>
              <div v-else-if="!shops.length" class="mp-goods-hint">请先选择发布店铺，再挑选店铺内的商品</div>
              <template v-else>
                <div class="mp-gseg">
                  <button type="button" class="mp-gseg-btn" :class="goodsMode === 'pick' ? 'on' : ''" @click="setGoodsMode('pick')">选择店铺商品</button>
                  <button type="button" class="mp-gseg-btn" :class="goodsMode === 'manual' ? 'on' : ''" @click="setGoodsMode('manual')">手动输入ID</button>
                </div>
                <div v-if="goodsMode === 'pick'" class="mp-goods-pick">
                  <div class="mp-goods-search">
                    <input :value="goodsQuery" placeholder="输入商品名称或商品ID筛选" @input="goodsQuery = ($event.target as HTMLInputElement).value">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                  </div>
                  <div class="mp-goods-list">
                    <div
                      v-for="p in filteredShopGoods"
                      :key="p.id"
                      class="mp-goods-item"
                      :class="goodsId === p.id ? 'on' : ''"
                      @click="pickGoods(p)"
                    >
                      <input type="radio" name="mp-goods-pick" :checked="goodsId === p.id" tabindex="-1" />
                      <img class="mp-goods-img" :src="p.img" :alt="p.title" />
                      <div class="mp-goods-info">
                        <div class="t" :title="p.title">{{ p.title }}</div>
                        <div class="id">商品ID {{ p.id }}</div>
                      </div>
                      <span class="mp-sertag">{{ p.seriesCode }}</span>
                      <span class="mp-goods-state"><i class="sg-dot" :style="{ background: SG_STATUS_META[p.status].dot }" />{{ SG_STATUS_META[p.status].label }}</span>
                    </div>
                    <div v-if="!filteredShopGoods.length" class="mp-goods-none">{{ shopGoods.length ? '无匹配商品' : '该店铺暂无商品，可切换「手动输入ID」录入' }}</div>
                  </div>
                </div>
                <div v-else class="mp-goods-manual">
                  <input class="sg-input" placeholder="请输入商品ID" :value="manualId" @input="onManualId(($event.target as HTMLInputElement).value)">
                  <div v-if="manualErr" class="mp-goods-err">{{ manualErr }}</div>
                  <div v-else-if="goodsId && goodsInfo" class="mp-goods-ok">已匹配店铺商品：{{ goodsInfo.title }}</div>
                  <div v-else-if="goodsId" class="mp-goods-note">该商品ID将绑定当前发布店铺「{{ shops[0] }}」</div>
                </div>
              </template>
            </div>
          </div>
          <div class="mp-cdr-foot">
            <button class="sg-btn" @click="createOpen = false">取消</button>
            <button class="sg-btn primary" @click="doPublish">发布</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 发布店铺选店弹窗：搜索＋logo 单选列表（商品ID店铺内唯一→任务仅一家店铺），确认才回写 -->
    <Teleport to="body">
      <div v-if="shopPickOpen" class="mv-srcmask" @click.self="shopPickOpen = false">
        <div class="mv-srcmodal mp-shopmodal">
          <div class="mv-src-head">
            <span>选择发布店铺（单选）</span>
            <span class="mv-dr-x" @click="shopPickOpen = false">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </span>
          </div>
          <div class="mv-src-body">
            <div class="mv-src-search">
              <input v-model="shopPickQuery" placeholder="搜索店铺名称" />
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            </div>
            <div class="mv-shoplist">
              <div
                v-for="n in shopPickOpts"
                :key="n"
                class="mv-shopitem"
                :class="shopPickCur.includes(n) ? 'on' : ''"
                @click="toggleShopPick(n)"
              >
                <input type="radio" name="mp-shop-pick" :checked="shopPickCur.includes(n)" />
                <span class="store-logo"><img :src="shopLogo" alt="" /></span>
                <span>{{ n }}</span>
              </div>
              <div v-if="!shopPickOpts.length" class="mv-src-empty">无匹配店铺</div>
            </div>
          </div>
          <div class="mv-src-foot">
            <button class="sg-btn" @click="shopPickOpen = false">取消</button>
            <button class="sg-btn primary" @click="confirmShopPick">确认</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 上传剪辑成片：与素材库上传同规格（名称/可用渠道/拖拽选择文件），写入 cbMaterials 挂当前系列 -->
    <Teleport to="body">
      <div v-if="upOpen" class="pm-page pm-host mp-uphost">
        <Modal title="上传剪辑成片" :sub="seriesName" size="md" @close="upOpen = false">
          <div class="mp-up">
            <div class="mp-up-field">
              <div class="mp-up-label">名称</div>
              <input v-model="upName" class="sg-input" placeholder="请输入素材名称">
            </div>
            <div v-if="seriesIds.length > 1" class="mp-up-field">
              <div class="mp-up-label">归属系列</div>
              <BubbleSelect class-name="sg-select" :value="upSeries" :options="seriesIds" @change="(v: string) => (upSeries = v)" />
            </div>
            <div class="mp-up-field">
              <div class="mp-up-label">可用渠道</div>
              <MultiSelect class-name="sg-select" :options="CHANNEL_OPTIONS" :value="upChannels" placeholder="请选择可用渠道" @change="(v: string[]) => (upChannels = v)" />
            </div>
            <div class="mp-up-drop" @click="pickUp" @dragover.prevent @drop="onUpDrop">
              <span class="ic">⭱</span>
              <span>拖拽视频到此处或 <em>选择文件</em></span>
              <small>单个文件不超过 500 MB</small>
              <input ref="upInput" type="file" accept="video/*" multiple hidden @change="onUpFile" @click.stop>
            </div>
            <div class="mp-up-filest">已上传文件</div>
            <div v-for="(f, i) in upFiles" :key="`${f.name}-${i}`" class="mp-up-file">
              <span class="ic">▶</span>
              <span class="nm" :title="f.name">{{ f.name }}</span>
              <span class="sz">{{ f.size }}</span>
              <button type="button" class="rm" title="删除该视频" @click="dropUpFile(i)">×</button>
            </div>
            <div v-if="!upFiles.length" class="mp-up-none">暂无视频文件，请拖拽或选择文件上传</div>
          </div>
          <template #foot>
            <button class="sg-btn" @click="upOpen = false">取消</button>
            <button class="sg-btn primary" @click="saveUpload">保存</button>
          </template>
        </Modal>
      </div>
    </Teleport>

    <!-- 发布详情抽屉 -->
    <Teleport to="body">
      <div v-if="detail" class="mp-drawer-mask" @click.self="closeDetail">
        <div class="mp-drawer">
          <div class="mp-drawer-head">
            <div class="mp-dh-title">
              <span>发布详情 · {{ detail.id }}</span>
              <span class="mp-state"><i class="sg-dot" :class="statusDot(pubStatusOf(detail))" />{{ pubStatusOf(detail) }}</span>
            </div>
            <button class="mp-drawer-close" @click="closeDetail">×</button>
          </div>
          <div class="mp-drawer-summary">
            <span>平台 <b>{{ detail.platform }}</b></span>
            <span class="mp-dot">·</span>
            <span>系列编码 <b>{{ detail.seriesIds.join('、') }}</b></span>
            <span class="mp-dot">·</span>
            <span>素材类型 <b>{{ detail.pubType }}</b></span>
            <span class="mp-dot">·</span>
            <span>发布店铺 <b>{{ detail.shops.join('、') }}</b></span>
            <template v-if="detailGoodsId">
              <span class="mp-dot">·</span>
              <span>商品ID <b>{{ detailGoodsId }}</b></span>
            </template>
          </div>
          <div class="mp-drawer-summary">
            <span>发布人 <b>{{ detail.creator }}</b></span>
            <span class="mp-dot">·</span>
            <span>发布时间 <b>{{ detail.createdAt }}</b></span>
            <span class="mp-dot">·</span>
            <span>完成时间 <b>{{ detail.finishedAt || '—' }}</b></span>
          </div>
          <div class="mp-drawer-body">
            <div v-for="g in detailGroups" :key="g.mid" class="mp-dgroup">
              <div class="mp-dg-head">
                <img v-if="cbMaterialMap[g.mid]?.thumb" class="mp-dg-thumb" :src="cbMaterialMap[g.mid]!.thumb" :alt="cbMaterialMap[g.mid]!.name" />
                <div class="mp-dg-name">
                  <div>{{ cbMaterialMap[g.mid]?.name ?? g.mid }}</div>
                  <small>素材ID {{ g.mid }} · 归属商品 {{ cbMaterialMap[g.mid]?.productId || '不区分编码' }}</small>
                  <small v-if="inputLineOf(detail, g.mid)">{{ inputLineOf(detail, g.mid) }}</small>
                </div>
              </div>
              <div v-for="it in g.items" :key="it.shop" class="mp-drow">
                <span class="mp-dshop">{{ it.shop }}</span>
                <span class="mp-state"><i class="sg-dot" :class="statusDot(it.status)" />{{ it.status }}</span>
                <span v-if="it.reason" class="mp-dreason" :title="it.reason">{{ it.reason }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 视频预览：缩略图叠卡点开的全屏暗幕查看器（规范同素材库看图，内容为剪辑视频） -->
    <Teleport to="body">
      <div v-if="pvOpen" class="mp-vvmask">
        <button type="button" class="mp-vvclose" title="关闭（Esc）" @click="closePv">✕</button>
        <div class="mp-vvstage" @click.self="closePv">
          <div class="mp-vvframe">
            <img v-if="pvCur?.thumb" :src="pvCur.thumb" :alt="pvCur.name" />
            <i class="mp-vvplay" aria-hidden="true"></i>
          </div>
        </div>
        <div class="mp-vvbar">
          <button type="button" class="mp-vvbtn" title="上一个" :disabled="pvList.length < 2" @click="pvStep(-1)">‹</button>
          <span class="mp-vvcount">{{ pvIdx + 1 }} / {{ pvList.length }}</span>
          <button type="button" class="mp-vvbtn" title="下一个" :disabled="pvList.length < 2" @click="pvStep(1)">›</button>
          <i class="mp-vvdiv" />
          <span class="mp-vvname" :title="pvCur?.name">{{ pvCur?.name }}</span>
        </div>
      </div>
    </Teleport>

    <!-- 取消发布二次确认：移除类操作禁止单击直接生效 -->
    <Teleport to="body">
      <div v-if="cancelTarget" class="mk-create-mask mk-confirm-mask" @click.self="cancelTarget = null">
        <div class="mk-confirm-modal">
          <div class="mk-confirm-head">取消发布</div>
          <div class="mk-confirm-body">确认取消该条发布记录（{{ cancelTarget.task.id }} · {{ cancelTarget.item.shop }}）？取消后不再执行，同批其它记录不受影响，可在列表中重新发布。</div>
          <div class="mk-confirm-foot">
            <button class="sg-btn" @click="cancelTarget = null">再想想</button>
            <button class="sg-btn danger" @click="doCancel">确认取消</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.mp-page { padding: 0; }
/* 页标题：同素材库/采集任务头语言（蓝色竖条＋16px/600），不挂说明副标 */
.mp-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.mp-head-t { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600; color: #202532; }
.mp-head-t::before { content: ''; width: 3px; height: 14px; background: #4f7cff; border-radius: 2px; }

/* 平台页签：下划线语言（灰字、选中黑字加粗＋蓝紫渐变下划线），同创作中心页签样式 */
.mp-plattabs { display: flex; gap: 28px; padding: 0 0 16px; }
.mp-page .mp-platview { position: relative; height: 40px; padding: 0 2px; border: 0; background: transparent; font-size: var(--fs-md); color: #596070; cursor: pointer; transition: color 0.15s; }
.mp-page .mp-platview:hover { color: #202532; }
.mp-page .mp-platview.on { color: #202532; font-weight: var(--fw-semibold); }
.mp-page .mp-platview.on::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; border-radius: 1px; background: linear-gradient(90deg, #4f7cff, #7b5bff); }

/* 查询卡三列＋动作行右对齐（平台已上移为页签）；上下疏密放宽：卡内边距＋行距各加一档 */
.mp-page > .sg-filter { padding-top: 20px; padding-bottom: 20px; }
.sg-grid.mp-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 18px; }
.sg-grid.mp-grid .sg-actions { grid-column: 1 / -1; justify-content: flex-end; }

/* 创建抽屉：760 宽，表单标签居上＋红星必填＋全宽下拉（同新建任务表单语言） */
.mp-drawer.mp-cdr { width: 760px; max-width: 94vw; }
.mp-req { margin-left: 4px; color: #e5484d; }
/* 入口既定的锁定值（发布平台/商品）：与输入控件同高同圆角的只读灰底盒，区别于可编辑态 */
.mp-lockval { display: flex; align-items: center; min-height: 40px; padding: 4px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-fill); font-size: var(--fs-base); color: var(--color-text); }
.mp-lockgoods { gap: 10px; }
.mp-lockgoods .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-lockgoods i { font-style: normal; flex: none; font-size: var(--fs-aux); color: var(--color-text-3); }

/* 创建抽屉表单间距：抽屉 Teleport 到 body，选择器不挂 .mp-page 壳类（scoped 类 specificity 已压过 .ops-center button） */
.mp-cdr .sg-field { margin-bottom: 14px; }
/* 抽屉内联网格：一排 4 卡；窄卡元信息单行省略，悬浮 title 看全值 */
.mp-cdr .mp-pick-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.mp-cdr .mp-pick-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 系列编码 tag-input：输入盒内联已选芯片＋聚焦/输入时下方浮出候选面板点选 */
.mp-serwrap { position: relative; }
.mp-serbox { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-height: 40px; padding: 4px 10px; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-fill); cursor: text; transition: border-color 0.15s, background-color 0.15s; }
.mp-serbox:focus-within { border-color: var(--color-primary); background: #fff; }
.mp-serinput { flex: 1; min-width: 120px; height: 30px; border: 0; outline: none; background: transparent; font-size: var(--fs-base); color: var(--color-text); }
.mp-serinput::placeholder { color: var(--color-placeholder); font-weight: var(--fw-regular); }
.mp-serchip { display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 7px 0 8px; border-radius: 4px; background: var(--color-primary-light); color: var(--color-primary); font-size: 11px; font-weight: var(--fw-medium); white-space: nowrap; }
.mp-serchip i { font-style: normal; font-size: 13px; line-height: 1; color: #8aa2ee; cursor: pointer; }
.mp-serchip i:hover { color: var(--color-primary); }
.mp-serpanel { position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 30; max-height: 224px; overflow-y: auto; scrollbar-width: none; padding: 4px; background: #fff; border: 1px solid var(--color-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-lg); }
.mp-serpanel::-webkit-scrollbar { display: none; }
.mp-seropt { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 10px; border: 0; border-radius: 8px; background: transparent; text-align: left; cursor: pointer; font-size: var(--fs-base); color: var(--color-text); }
.mp-seropt:hover { background: #f4f8ff; }
.mp-seropt .nm { font-size: 12px; color: #8b92a1; }
.mp-seropt.on { color: var(--color-primary); font-weight: var(--fw-medium); }
.mp-seropt.on .nm { color: var(--color-primary); }
.mp-seropt .ck { margin-left: auto; color: var(--color-primary); }
.mp-sernone { padding: 10px; text-align: center; font-size: 12px; color: #98a0b3; }
.mp-cdr-foot { flex: none; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 24px; border-top: 1px solid #edf0f5; }

/* 发布店铺芯片流＋选店弹窗：移植 Move.css mv-* 语言（抽屉/弹窗 Teleport 到 body，.ops-center 前缀规则不命中，补作用域副本）；
   弹窗 1900 阶盖住创建抽屉遮罩（1800），与剪辑选择/上传弹窗互斥同阶 */
.store-logo { display: inline-block; width: 20px; height: 20px; border-radius: 6px; overflow: hidden; vertical-align: -5px; margin: 0 4px 0 2px; background: #fff; }
.store-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mv-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.mv-chip { display: inline-flex; align-items: center; gap: 6px; background: #f2f4f7; border-radius: 8px; padding: 8px 10px; font-size: 12px; color: #4a5468; }
.mv-chip .store-logo img { width: 16px; height: 16px; border-radius: 4px; }
.mv-chip .store-logo { width: 16px; height: 16px; margin: 0; border-radius: 4px; }
.mv-chip-x { cursor: pointer; color: #8a94a4; display: inline-flex; padding: 2px; border-radius: 4px; }
.mv-chip-x:hover { color: #4a5468; background: #e4e8ee; }
.mv-chip-add { width: 34px; height: 34px; border: 1px dashed #cdd4de; border-radius: 8px; background: #fff; color: #8a94a4; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.mv-chip-add:hover { color: var(--color-primary, #3d6df2); border-color: var(--color-primary, #3d6df2); }
.mv-srcmask { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.42); z-index: 1900; display: flex; align-items: center; justify-content: center; }
.mv-srcmodal { width: 480px; max-width: 92vw; max-height: 80vh; display: flex; flex-direction: column; background: #fff; border-radius: var(--radius-xl); box-shadow: var(--shadow-lg); }
.mv-srcmodal.mp-shopmodal { width: 680px; max-height: 86vh; }
.mv-src-head { flex: none; display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid var(--color-border-2); font-size: var(--fs-lg); font-weight: 500; color: var(--color-text); }
.mv-dr-x { cursor: pointer; color: #8a94a4; display: inline-flex; padding: 4px; border-radius: 8px; }
.mv-dr-x:hover { color: #4a5468; background: #f2f4f7; }
.mv-src-body { flex: 1; overflow: auto; padding: 12px 20px; }
.mv-src-search { position: relative; margin-bottom: 12px; }
.mv-src-search input { width: 100%; height: 40px; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-fill); padding: 0 36px 0 12px; font-size: var(--fs-base); color: var(--color-text); outline: none; transition: border-color 0.15s, background-color 0.15s; }
.mv-src-search input:focus { border-color: var(--color-primary); background: #fff; }
.mv-src-search svg { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: var(--color-text-3); pointer-events: none; }
.mv-shoplist { flex: 1; display: flex; flex-direction: column; gap: 4px; padding: 4px 0; }
.mv-shopitem { display: flex; align-items: center; gap: 10px; border: none; border-radius: var(--radius-md); padding: 10px 12px; font-size: var(--fs-base); color: var(--color-text-2); cursor: pointer; transition: background-color 0.15s; }
.mv-shopitem:hover { background: var(--color-fill); }
.mv-shopitem.on { background: var(--color-primary-light); color: var(--color-primary); }
.mv-shopitem .store-logo img { width: 20px; height: 20px; border-radius: var(--radius-xs); }
.mv-shopitem input[type="radio"] { width: 16px; height: 16px; flex: none; border: 1px solid var(--color-border); border-radius: 50%; appearance: none; cursor: pointer; transition: background-color 0.15s, border-color 0.15s; }
.mv-shopitem input[type="radio"]:checked { border-color: var(--color-primary); background-image: url("data:image/svg+xml,%3Csvg width='8' height='8' viewBox='0 0 8 8' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='4' cy='4' r='4' fill='%234f7cff'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: center; }
.mv-src-empty { padding: 24px 0; text-align: center; font-size: var(--fs-aux); color: var(--color-text-3); }
.mv-src-foot { flex: none; display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px; border-top: 1px solid var(--color-border-2); }

/* 商品剪辑视频：标题行右侧挂已选计数＋全选/清空，网格直接内联铺在标题下方 */
.mp-cliphead { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 2px; }
.mp-cliphead label { margin-bottom: 0; }

/* 剪辑成片网格：同素材库抽屉剪辑成片语言（名次徽＋横版缩略图＋渠道标签＋末尾上传槽） */
.mp-pick-extra { display: flex; align-items: center; gap: 14px; }
.mp-pick-count { font-size: 12px; color: #8891a2; }
.mp-pick-body { padding: 4px 2px 0; }
.mp-pick-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.mp-pick-card { position: relative; border: 1px solid #e6eaf2; border-radius: 10px; padding: 8px; cursor: pointer; background: #fff; transition: border-color .15s, box-shadow .15s; }
.mp-pick-card:hover { border-color: #b9c6e8; }
.mp-pick-card.on { border-color: #4f7cff; box-shadow: 0 0 0 2px rgba(79, 124, 255, .12); }
.mp-pick-rank { position: absolute; left: 14px; top: 14px; z-index: 2; width: 18px; height: 18px; border-radius: 5px; background: #c3c9d6; color: #fff; font-size: 11px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
.mp-pick-rank.hot { background: #f08c2e; }
.mp-pick-name { margin-top: 8px; font-size: 12.5px; font-weight: 500; color: #202532; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-pick-meta { margin-top: 2px; font-size: 11.5px; color: #8891a2; line-height: 16px; }
.mp-pick-card .mp-vtags { margin-top: 6px; }
.mp-pick-upload { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 220px; background: #f7f9ff; border: 1px dashed #b9c6e8; color: #4f7cff; }
.mp-pick-upload:hover { border-color: #4f7cff; }
.mp-pick-upload .t { font-size: 13px; font-weight: 600; color: #202532; }
.mp-pick-upload small { font-size: 11px; color: #98a0b3; }
.mp-pick-emptywrap { display: grid; grid-template-columns: 240px; gap: 12px; align-items: stretch; }
.mp-pick-upload.solo { min-height: 150px; }
.mp-vthumb { position: relative; border-radius: 8px; overflow: hidden; aspect-ratio: 16 / 10; background: #eef0f5; }
.mp-vthumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mp-vplay { position: absolute; left: 50%; top: 50%; width: 30px; height: 30px; transform: translate(-50%, -50%); border-radius: 50%; background: rgba(20, 26, 40, .45); }
.mp-vplay::after { content: ''; position: absolute; left: 11px; top: 9px; border-left: 10px solid #fff; border-top: 6px solid transparent; border-bottom: 6px solid transparent; }
.mp-vcheck { position: absolute; right: 6px; top: 6px; width: 18px; height: 18px; border-radius: 50%; background: #4f7cff; display: flex; align-items: center; justify-content: center; }
.mp-vtags { display: flex; flex-wrap: wrap; gap: 4px; }
.mp-vtag { padding: 1px 7px; border-radius: 4px; background: #f2f4f8; font-size: 11px; color: #6b7486; }
.mp-vtag.hit { background: rgba(79, 124, 255, .1); color: #4f7cff; }

/* 上传剪辑成片弹窗：同素材库上传规格（名称/可用渠道/拖拽选择文件/已上传文件） */
.mp-up-field { margin-bottom: 12px; }
.mp-up-label { font-size: 12.5px; color: #5b6478; margin-bottom: 6px; }
.mp-up-drop { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 22px 16px; border: 1px dashed #b9c6e8; border-radius: 10px; background: #f7f9ff; color: #5b6478; font-size: 12.5px; cursor: pointer; }
.mp-up-drop:hover { border-color: #4f7cff; }
.mp-up-drop .ic { font-size: 18px; color: #4f7cff; }
.mp-up-drop em { color: #4f7cff; font-style: normal; font-weight: 600; }
.mp-up-drop small { font-size: 11px; color: #98a0b3; }
.mp-up-filest { margin: 12px 0 6px; font-size: 12.5px; color: #5b6478; }
.mp-up-file { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border: 1px solid #eef0f5; border-radius: 8px; margin-bottom: 6px; font-size: 12px; color: #445066; }
.mp-up-file .ic { color: #4f7cff; }
.mp-up-file .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-up-file .sz { flex: none; color: #8891a2; }
.mp-up-file .rm { border: 0; background: transparent; color: #8891a2; font-size: 14px; cursor: pointer; }
.mp-up-file .rm:hover { color: #e5484d; }
.mp-up-none { padding: 10px; border-radius: 8px; background: #f7f8fa; font-size: 12px; color: #98a0b3; }

/* 店铺内商品：一体化分段胶囊双模式（选择店铺商品/手动输入ID）＋目录单选列表＋1V1校验提示 */
.mp-gseg { display: inline-flex; padding: 3px; background: #f2f4f8; border-radius: 10px; margin-bottom: 10px; }
.mp-gseg-btn { padding: 5px 18px; border: 0; border-radius: 8px; background: transparent; font-size: 13px; color: #5b6478; cursor: pointer; transition: color .15s; }
.mp-gseg-btn:hover { color: #202532; }
.mp-gseg-btn.on { background: #fff; color: #4f7cff; font-weight: 600; box-shadow: 0 1px 3px rgba(26, 34, 56, .1); }
.mp-goods-hint { padding: 16px 12px; border: 1px solid #eef0f5; border-radius: 10px; background: #fbfcfe; text-align: center; font-size: 12.5px; color: #8891a2; }
.mp-goods-search { position: relative; margin-bottom: 8px; }
.mp-goods-search input { width: 100%; height: 36px; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-fill); padding: 0 34px 0 12px; font-size: var(--fs-base); color: var(--color-text); outline: none; transition: border-color .15s, background-color .15s; }
.mp-goods-search input:focus { border-color: var(--color-primary); background: #fff; }
.mp-goods-search svg { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: var(--color-text-3); pointer-events: none; }
.mp-goods-list { max-height: 264px; overflow-y: auto; scrollbar-width: none; border: 1px solid #e6eaf2; border-radius: 10px; padding: 4px; }
.mp-goods-list::-webkit-scrollbar { display: none; }
.mp-goods-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; cursor: pointer; transition: background-color .15s; }
.mp-goods-item:hover { background: #f4f8ff; }
.mp-goods-item.on { background: var(--color-primary-light); }
.mp-goods-item input[type="radio"] { width: 16px; height: 16px; flex: none; border: 1px solid var(--color-border); border-radius: 50%; appearance: none; cursor: pointer; transition: background-color .15s, border-color .15s; }
.mp-goods-item input[type="radio"]:checked { border-color: var(--color-primary); background-image: url("data:image/svg+xml,%3Csvg width='8' height='8' viewBox='0 0 8 8' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='4' cy='4' r='4' fill='%234f7cff'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: center; }
.mp-goods-img { flex: none; width: 40px; height: 40px; border-radius: 8px; object-fit: cover; background: #eef0f5; }
.mp-goods-info { flex: 1; min-width: 0; }
.mp-goods-info .t { font-size: 12.5px; font-weight: 500; color: #202532; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-goods-info .id { font-size: 11.5px; color: #8b92a1; line-height: 16px; font-variant-numeric: tabular-nums; }
.mp-goods-item.on .mp-goods-info .t { color: var(--color-primary); }
.mp-goods-item .mp-sertag { flex: none; }
.mp-goods-state { flex: none; display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #5b6478; white-space: nowrap; }
.mp-goods-none { padding: 18px 10px; text-align: center; font-size: 12px; color: #98a0b3; }
.mp-goods-manual .sg-input { width: 100%; }
.mp-goods-err { margin-top: 6px; font-size: 12px; color: var(--color-danger); line-height: 18px; }
.mp-goods-ok { margin-top: 6px; font-size: 12px; color: var(--color-success); line-height: 18px; }
.mp-goods-note { margin-top: 6px; font-size: 12px; color: #8891a2; line-height: 18px; }

.mp-table tbody tr:hover { background: #f7f9ff; }
/* 系列编码＝蓝色标签（同系列详情导轨芯片规格） */
.mp-sertag { display: inline-block; height: 18px; padding: 0 6px; border-radius: 4px; font-size: 11px; font-weight: var(--fw-medium); line-height: 18px; white-space: nowrap; background: var(--color-primary-light); color: var(--color-primary); }
/* 店铺卡：平台logo方形＋加粗店铺名＋灰色店铺ID子行（参考店铺信息卡） */
.mp-shoprows { display: flex; flex-direction: column; gap: 8px; }
.mp-shoprow { display: flex; align-items: center; gap: 8px; }
.mp-shoplogo { flex: none; width: 28px; height: 28px; border-radius: 7px; object-fit: cover; background: #fff; }
.mp-shopinfo { min-width: 0; }
.mp-shopname { font-size: 12.5px; font-weight: 600; color: #202532; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-shopid { font-size: 11.5px; color: #8b92a1; line-height: 16px; font-variant-numeric: tabular-nums; }
/* 商品/编码信息复合列：上方逐素材商品ID，下方系列编码标签 */
.mp-goodscode { display: flex; flex-direction: column; gap: 6px; }
.mp-goodsid { font-family: 'SF Mono', Consolas, monospace; font-size: 12px; color: #445066; line-height: 20px; font-variant-numeric: tabular-nums; }
.mp-who { font-size: 12px; font-weight: 500; color: #202532; line-height: 20px; }
.mp-when { font-size: 12px; color: #8b92a1; line-height: 18px; }
.mp-state { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
/* 圆点色档（含抽屉 Teleport 场景，故不挂页面容器前缀；scoped 属性限定作用域） */
i.mp-dot-blue { background: var(--color-primary); }
i.mp-dot-green { background: var(--color-success); }
i.mp-dot-orange { background: var(--color-warning); }
i.mp-dot-red { background: var(--color-danger); }
i.mp-dot-gray { background: #b6bdca; }

/* 操作列：按状态分派多个文字动作，上下竖排 */
.mp-ops { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.mp-ops a.danger { color: var(--color-danger); }

/* 缩略图：每行单素材圆角缩略＋播放钮，点击预览视频 */
.mp-thumbs-td { padding-top: 10px; padding-bottom: 10px; }
.mp-thumbs { position: relative; width: 64px; height: 40px; cursor: pointer; }
.mp-thumbs .mp-th-front { position: absolute; inset: 0; z-index: 2; display: block; border-radius: 7px; overflow: hidden; background: #eef0f5; border: 1px solid #e8ebf1; box-shadow: 0 4px 12px rgba(26, 34, 56, .08); }
.mp-thumbs .mp-th-front img { display: block; width: 100%; height: 100%; object-fit: cover; }
.mp-th-play { position: absolute; left: 50%; top: 50%; width: 18px; height: 18px; transform: translate(-50%, -50%); border-radius: 50%; background: rgba(20, 26, 40, .45); }
.mp-th-play::after { content: ''; position: absolute; left: 7px; top: 5.5px; border-left: 6px solid #fff; border-top: 3.5px solid transparent; border-bottom: 3.5px solid transparent; }

/* 视频预览查看器：全屏暗幕＋右上关闭＋底部翻页条（规范同素材库看图查看器） */
.mp-vvmask { position: fixed; inset: 0; z-index: 2000; background: rgba(12, 16, 26, .88); display: flex; flex-direction: column; }
.mp-vvclose { position: absolute; top: 18px; right: 20px; z-index: 2; width: 34px; height: 34px; border: 1px solid rgba(255, 255, 255, .28); border-radius: 50%; background: rgba(255, 255, 255, .08); color: #fff; font-size: 15px; line-height: 1; cursor: pointer; }
.mp-vvclose:hover { background: rgba(255, 255, 255, .18); }
.mp-vvstage { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 48px 64px; }
.mp-vvframe { position: relative; width: min(880px, 100%); aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; background: #141a28; box-shadow: 0 18px 48px rgba(0, 0, 0, .45); }
.mp-vvframe img { display: block; width: 100%; height: 100%; object-fit: contain; background: #0e1320; }
.mp-vvplay { position: absolute; left: 50%; top: 50%; width: 62px; height: 62px; transform: translate(-50%, -50%); border-radius: 50%; background: rgba(20, 26, 40, .5); border: 1px solid rgba(255, 255, 255, .5); }
.mp-vvplay::after { content: ''; position: absolute; left: 24px; top: 19px; border-left: 20px solid #fff; border-top: 12px solid transparent; border-bottom: 12px solid transparent; }
.mp-vvbar { flex: none; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 0 24px 22px; }
.mp-vvbtn { width: 32px; height: 32px; border: 1px solid rgba(255, 255, 255, .28); border-radius: 50%; background: rgba(255, 255, 255, .08); color: #fff; font-size: 17px; line-height: 1; cursor: pointer; }
.mp-vvbtn:hover:not(:disabled) { background: rgba(255, 255, 255, .18); }
.mp-vvbtn:disabled { opacity: .35; cursor: not-allowed; }
.mp-vvcount { min-width: 56px; text-align: center; color: #fff; font-size: 13px; font-variant-numeric: tabular-nums; }
.mp-vvdiv { width: 1px; height: 16px; background: rgba(255, 255, 255, .24); }
.mp-vvname { max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: rgba(255, 255, 255, .82); font-size: 13px; }

/* 抽屉：右滑入，同素材库抽屉语言；遮罩 1000 阶 */
.mp-drawer-mask { position: fixed; inset: 0; background: rgba(18, 24, 40, .45); z-index: 1800; }
/* 素材库「发布到」跨页开抽屉时须盖住素材库抽屉(z1501)/编辑弹窗(z1600)；上传弹窗再抬高一档 */
.mp-uphost :deep(.mask) { z-index: 1950; }
.mp-drawer { position: absolute; top: 0; right: 0; bottom: 0; width: 620px; background: #fff; display: flex; flex-direction: column; box-shadow: -8px 0 24px rgba(18, 24, 40, .12); }
.mp-drawer-head { flex: none; display: flex; align-items: center; justify-content: space-between; padding: 16px 24px; border-bottom: 1px solid #edf0f5; }
.mp-dh-title { display: flex; align-items: center; gap: 12px; font-size: 15px; font-weight: 600; color: #202532; }
.mp-drawer-close { border: 0; background: transparent; font-size: 20px; color: #8891a2; cursor: pointer; line-height: 1; }
.mp-drawer-close:hover { color: #202532; }
.mp-drawer-summary { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 24px; font-size: 13px; color: #5b6478; border-bottom: 1px solid #f2f4f8; }
.mp-drawer-summary b { color: #202532; font-weight: 600; }
.mp-dot { color: #c3c9d6; }
.mp-drawer-body { flex: 1; overflow: auto; padding: 16px 24px; scrollbar-width: none; }
.mp-drawer-body::-webkit-scrollbar { display: none; }
.mp-dgroup { border: 1px solid #edf0f5; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
.mp-dg-head { display: flex; align-items: center; gap: 10px; }
.mp-dg-thumb { width: 52px; height: 34px; border-radius: 6px; object-fit: cover; background: #eef0f5; }
.mp-dg-name > div { font-size: 13px; font-weight: 600; color: #202532; line-height: 18px; }
.mp-dg-name > small { display: block; font-size: 11.5px; color: #8891a2; line-height: 17px; }
.mp-drow { display: flex; align-items: center; gap: 12px; margin-top: 10px; padding: 8px 10px; border-radius: 8px; background: #f7f9ff; }
.mp-dshop { font-size: 12.5px; color: #202532; font-weight: 500; min-width: 130px; }
.mp-dreason { flex: 1; font-size: 12px; color: #e5484d; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
