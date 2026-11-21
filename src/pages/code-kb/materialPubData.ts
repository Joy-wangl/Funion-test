import { reactive, ref } from 'vue';
import { cbMaterialMap, cbMaterials, materialsOfSeries, type CbMaterial } from './codeKbData';
import { parentTasks, type ParentTask, type ShopResult, type SubStatus, type SubTask } from '../ops-center/data';

/**
 * 系列编码知识库 · 素材发布（2026-11-19 新增）
 * 把编码素材库中剪辑好的成片发布到 淘宝/天猫/视频号 三平台对应内容位置：
 * 创建任务＝选系列编码 → 选素材类型（猜你喜欢/搜推素材/微详情/视频号）→ 勾选该类型标签下的商品剪辑视频 → 选单店铺 → 挂店铺内单商品（目录选择/手动输入ID，商品ID与店铺1V1）；
 * 发布走任务中心（类型「素材发布」），本模块与 parentTasks 同源联动：创建即入批次列表，执行完成同步回写。
 * 第一版只做发布本身，发布后的下线/数据回收等动作不做。
 */

export type PubPlatform = '淘宝' | '天猫' | '视频号';
export const PUB_PLATFORMS: PubPlatform[] = ['淘宝', '天猫', '视频号'];

/** 各平台可发布的内容位置（素材类型）：淘系三位置、视频号单位置 */
export const PUB_TYPES_OF: Record<PubPlatform, string[]> = {
  淘宝: ['猜你喜欢', '搜推素材', '微详情'],
  天猫: ['猜你喜欢', '搜推素材', '微详情'],
  视频号: ['视频号'],
};
export const PUB_ALL_TYPES = ['猜你喜欢', '搜推素材', '微详情', '视频号'];

/** 素材类型 → 剪辑成片上的渠道标签（codeKbData CHANNEL_OPTIONS 同口径） */
export const PUB_TYPE_CHANNEL: Record<string, string> = {
  猜你喜欢: '淘宝·猜你喜欢',
  搜推素材: '淘宝·搜推素材',
  微详情: '淘宝·微详情',
  视频号: '视频号',
};

/* 跨入口创建预选：素材库「发布到」只递交系列/素材，创建表单单一本体在素材发布页（入口仅预选禁分叉） */
export interface PubCreatePreset { seriesId: string; materialId?: string; platform?: PubPlatform; shop?: string; goods?: { id: string; title: string } }
export const pubCreateRequest = ref<PubCreatePreset | null>(null);
export const requestPubCreate = (seriesId: string, materialId?: string) => {
  pubCreateRequest.value = { seriesId, materialId };
};
/* 店铺商品操作列「发布商品素材」：店铺与商品已具体，抽屉仅补选素材（平台/店铺锁定、商品只读） */
export const requestPubCreateForGoods = (platform: PubPlatform, shop: string, goods: { id: string; title: string }) => {
  pubCreateRequest.value = { seriesId: '', platform, shop, goods };
};

/** 各平台可选发布店铺 */
export const PUB_SHOPS_OF: Record<PubPlatform, string[]> = {
  淘宝: ['云朵礼遇', '优家日用百货店', '全球好物严选PU', '一点就到百货'],
  天猫: ['Funion旗舰店', 'Funion专营店'],
  视频号: ['首礼茹额小店', '臻子精品', '云享生活小店'],
};

/** 店铺ID：与账号管理卖家账号同源（云朵礼遇/优家/一点就到），其余店铺补齐固定ID */
export const PUB_SHOP_IDS: Record<string, string> = {
  云朵礼遇: '319800517',
  优家日用百货店: '61002389',
  一点就到百货: '269190799',
  全球好物严选PU: '319800546',
  Funion旗舰店: '268410072',
  Funion专营店: '268410088',
  首礼茹额小店: '405112367',
  臻子精品: '405112402',
  云享生活小店: '405112458',
};

export const PUB_STATUSES = ['待执行', '执行中', '已完成', '已取消', '执行失败'];
/** 创建时需录入商品ID的素材类型；视频号第一版不录入（后续迭代再定） */
export const PUB_GOODS_TYPES = ['搜推素材', '猜你喜欢', '微详情'];
/** 创建时另需录入素材标题的类型（默认取原素材名称） */
export const PUB_TITLE_TYPES = ['搜推素材'];
/** 单次发布素材数量上限（按类型）；未列出的类型不限，下限统一为 1 */
export const PUB_MAX_MATERIALS: Record<string, number> = { 搜推素材: 5 };
/** 发布录入项：商品ID任务级单值（店铺内唯一，批内素材共用）＋素材标题（逐素材） */
export interface PubInput {
  goodsId: string;
  title: string;
}
/** 发布失败原因（单店铺×素材粒度） */
export const PUB_FAIL_REASONS = [
  '店铺未开通该渠道发布权限',
  '视频时长超出渠道上限',
  '素材合规校验未通过',
  '渠道内容池已满，排队超时',
];

export interface PubItem {
  materialId: string;
  shop: string;
  status: '待执行' | '发布中' | '成功' | '失败' | '已取消';
  reason: string;
}
export interface PubTask {
  id: string;
  platform: PubPlatform;
  seriesIds: string[];
  pubType: string;
  /** 发布店铺（单选：商品ID店铺内唯一，任务仅挂一家店铺） */
  shops: string[];
  materialIds: string[];
  creator: string;
  createdAt: string;
  finishedAt: string;
  items: PubItem[];
  /** 逐素材发布录入（商品ID批内共用/素材标题）：任务中心链接商品ID与素材标题同源 */
  inputs: Record<string, PubInput>;
}

/* 任务生命周期状态（列表/筛选/详情同口径）：
   全取消＝已取消；全待执行＝待执行；含发布中＝执行中；结束后有成功＝已完成、否则执行失败 */
export const pubStatusOf = (t: PubTask): string => {
  if (t.items.length && t.items.every((i) => i.status === '已取消')) return '已取消';
  if (t.items.every((i) => i.status === '待执行')) return '待执行';
  if (t.items.some((i) => i.status === '发布中')) return '执行中';
  return pubOkCount(t) > 0 ? '已完成' : '执行失败';
};
export const pubOkCount = (t: PubTask) => t.items.filter((i) => i.status === '成功').length;
/** 列表行状态（单店铺×素材粒度）：发布中→执行中、成功→已完成、失败→执行失败，其余同名 */
export const pubItemStatusOf = (i: PubItem): string => (i.status === '发布中' ? '执行中' : i.status === '成功' ? '已完成' : i.status === '失败' ? '执行失败' : i.status);

/** 系列下某类型标签可发布的商品剪辑视频（生效剪辑成片且渠道含该类型标签） */
export const pubVideosOf = (seriesId: string, pubType: string): CbMaterial[] => {
  const ch = PUB_TYPE_CHANNEL[pubType];
  if (!ch) return [];
  return materialsOfSeries(seriesId)
    .filter((m) => m.type === '剪辑成片' && m.status === '生效' && (m.channels ?? []).includes(ch))
    .sort((a, b) => b.sales - a.sales);
};
/* 商品维度入口的候选池：商品已具体、不再经系列筛选，全库该类型标签下的生效剪辑成片（销量降序同口径） */
export const pubVideosAll = (pubType: string): CbMaterial[] => {
  const ch = PUB_TYPE_CHANNEL[pubType];
  if (!ch) return [];
  return cbMaterials
    .filter((m) => m.type === '剪辑成片' && m.status === '生效' && (m.channels ?? []).includes(ch))
    .sort((a, b) => b.sales - a.sales);
};

/* ---------- 与任务中心同源：素材发布批次＝ParentTask（子任务＝素材，店铺结果＝明细） ---------- */
const subStatusOf = (s: PubItem['status']): SubStatus => (s === '待执行' ? 'queued' : s === '发布中' ? 'running' : s === '成功' ? 'success' : 'failed');
/* 单素材状态＝其店铺结果聚合：含失败＝失败、含发布中＝执行中、全待执行＝队列中、其余＝已完成 */
const matStatusOf = (items: PubItem[], materialId: string): SubStatus => {
  const st = items.filter((i) => i.materialId === materialId).map((i) => subStatusOf(i.status));
  if (st.some((x) => x === 'failed')) return 'failed';
  if (st.some((x) => x === 'running')) return 'running';
  if (st.every((x) => x === 'queued')) return 'queued';
  return 'success';
};

let tcSeq = 0;
const buildParentFor = (t: PubTask, prev?: ParentTask): ParentTask => {
  tcSeq += 1;
  const status = pubStatusOf(t);
  const pending = status === '待执行' || status === '执行中';
  const matStatus = t.materialIds.map((mid) => matStatusOf(t.items, mid));
  const subs: SubTask[] = t.materialIds.map((mid, i) => {
    const m = cbMaterialMap[mid];
    const st = matStatus[i];
    const shops: ShopResult[] = t.items
      .filter((it) => it.materialId === mid)
      .map((it) => ({
        platform: t.platform,
        shop: it.shop,
        status: subStatusOf(it.status),
        reason: it.reason,
        retried: false,
        startTime: t.createdAt,
        endTime: it.status === '发布中' || it.status === '待执行' ? '' : t.finishedAt,
      }));
    const old = prev?.subs[i];
    const inp = t.inputs[mid];
    return {
      id: old?.id ?? 93000 + tcSeq * 100 + i,
      /* 18位任务号按字符串拼接：数值相加会超安全整数致尾号精度丢失、同号相撞 */
      taskId: old?.taskId ?? `22446057692305${pad(tcSeq)}${pad(i)}`,
      templateNo: t.id,
      name: inp?.title?.trim() || m?.name || mid,
      thumb: m?.thumb ?? '',
      linkId: inp?.goodsId?.trim() || m?.productId || '—',
      publisher: t.creator,
      status: st,
      shops,
      startTime: t.createdAt,
      endTime: st === 'running' || st === 'queued' ? '' : t.finishedAt,
    };
  });
  return {
    id: prev?.id ?? 9300 + tcSeq,
    creator: t.creator,
    createTime: t.createdAt,
    type: '素材发布',
    status: status === '执行中' ? 'running' : status === '待执行' ? 'queued' : 'done',
    channel: '蜂联',
    pubWay: '蜂联发布',
    shops: t.shops.length,
    links: t.materialIds.length,
    success: matStatus.filter((s) => s === 'success').length,
    failed: matStatus.filter((s) => s === 'failed').length,
    running: matStatus.filter((s) => s === 'running').length,
    startTime: t.createdAt,
    endTime: pending ? '' : t.finishedAt,
    subs,
    pubId: t.id,
  };
};
/* 执行完成回写任务中心批次（状态/计数/子任务店铺结果同源刷新，批次与子任务ID保持稳定） */
const syncParentOf = (t: PubTask) => {
  const p = parentTasks.find((x) => x.pubId === t.id);
  if (!p) return;
  const fresh = buildParentFor(t, p);
  p.status = fresh.status;
  p.success = fresh.success;
  p.failed = fresh.failed;
  p.running = fresh.running;
  p.endTime = fresh.endTime;
  p.subs = fresh.subs;
};

const mkItems = (materialIds: string[], shops: string[], status: PubItem['status'], reasonOf?: (mid: string, shop: string) => string): PubItem[] =>
  materialIds.flatMap((mid) => shops.map((shop) => ({ materialId: mid, shop, status, reason: status === '失败' ? (reasonOf?.(mid, shop) ?? PUB_FAIL_REASONS[0]) : '' })));

const now = new Date();
const pad = (n: number) => String(n).padStart(2, '0');
export const PUB_TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const stamp = (d: Date) => `${PUB_TODAY} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

/* ---------- 历史种子：待执行/执行中/已完成/已取消/执行失败 五态齐备 ----------
   今日须含已完成与执行失败批次：任务中心默认按今日过滤，缺这两态则节点列看不到成功✓/失败!节点 */
export const pubTasks = reactive<PubTask[]>([
  {
    id: `MP-${PUB_TODAY.replace(/-/g, '')}-04`, platform: '淘宝', seriesIds: ['XL-C300'], pubType: '微详情', shops: ['全球好物严选PU'], materialIds: ['MT-510209'],
    creator: '王龙', createdAt: `${PUB_TODAY} 10:26:13`, finishedAt: `${PUB_TODAY} 10:33:41`,
    items: mkItems(['MT-510209'], ['全球好物严选PU'], '失败', () => PUB_FAIL_REASONS[0]),
    inputs: { 'MT-510209': { goodsId: '6720510209', title: '' } },
  },
  {
    id: `MP-${PUB_TODAY.replace(/-/g, '')}-03`, platform: '天猫', seriesIds: ['XL-A100'], pubType: '猜你喜欢', shops: ['Funion旗舰店'], materialIds: ['MT-880205'],
    creator: '七妮妮', createdAt: `${PUB_TODAY} 10:05:02`, finishedAt: `${PUB_TODAY} 10:12:47`,
    items: mkItems(['MT-880205'], ['Funion旗舰店'], '成功'),
    inputs: { 'MT-880205': { goodsId: '6720880205', title: '' } },
  },
  {
    id: 'MP-20261119-02', platform: '淘宝', seriesIds: ['XL-A100'], pubType: '搜推素材', shops: ['云朵礼遇'], materialIds: ['MT-880109'],
    creator: '七妮妮', createdAt: `${PUB_TODAY} 09:41:37`, finishedAt: '',
    items: mkItems(['MT-880109'], ['云朵礼遇'], '发布中'),
    inputs: { 'MT-880109': { goodsId: '6720880109', title: '8801 15s 成片' } },
  },
  {
    id: 'MP-20261119-01', platform: '淘宝', seriesIds: ['XL-B200'], pubType: '搜推素材', shops: ['云朵礼遇'], materialIds: ['MT-720107'],
    creator: '七妮妮', createdAt: `${PUB_TODAY} 09:12:05`, finishedAt: '',
    items: mkItems(['MT-720107'], ['云朵礼遇'], '待执行'),
    inputs: { 'MT-720107': { goodsId: '6720720107', title: '成分党必看｜25s 讲清核心成分' } },
  },
  {
    id: 'MP-20261118-01', platform: '视频号', seriesIds: ['XL-A100'], pubType: '视频号', shops: ['臻子精品'], materialIds: ['MT-910104'],
    creator: '七妮妮', createdAt: '2026-11-18 16:40:22', finishedAt: '2026-11-18 16:52:10',
    items: mkItems(['MT-910104'], ['臻子精品'], '失败', () => PUB_FAIL_REASONS[3]),
    inputs: { 'MT-910104': { goodsId: '6720910104', title: '' } },
  },
  {
    id: 'MP-20261117-02', platform: '淘宝', seriesIds: ['XL-C300'], pubType: '微详情', shops: ['全球好物严选PU'], materialIds: ['MT-510209', 'MT-510107'],
    creator: '王龙', createdAt: '2026-11-17 15:08:47', finishedAt: '2026-11-17 15:21:36',
    items: [
      { materialId: 'MT-510209', shop: '全球好物严选PU', status: '成功', reason: '' },
      { materialId: 'MT-510107', shop: '全球好物严选PU', status: '失败', reason: PUB_FAIL_REASONS[0] },
    ],
    inputs: { 'MT-510209': { goodsId: '6720510209', title: '' }, 'MT-510107': { goodsId: '6720510209', title: '' } },
  },
  {
    id: 'MP-20261117-01', platform: '天猫', seriesIds: ['XL-A100'], pubType: '猜你喜欢', shops: ['Funion旗舰店'], materialIds: ['MT-880205'],
    creator: '七妮妮', createdAt: '2026-11-17 10:26:03', finishedAt: '2026-11-17 10:30:12',
    items: [{ materialId: 'MT-880205', shop: 'Funion旗舰店', status: '已取消', reason: '任务已取消，未执行发布' }],
    inputs: { 'MT-880205': { goodsId: '6720880205', title: '' } },
  },
  {
    id: 'MP-20261116-01', platform: '淘宝', seriesIds: ['XL-A100'], pubType: '搜推素材', shops: ['云朵礼遇'], materialIds: ['MT-880109', 'MT-880110'],
    creator: '张宁', createdAt: '2026-11-16 10:20:11', finishedAt: '2026-11-16 10:26:40',
    items: mkItems(['MT-880109', 'MT-880110'], ['云朵礼遇'], '成功'),
    inputs: {
      'MT-880109': { goodsId: '6720880109', title: '8801 15s 成片' },
      'MT-880110': { goodsId: '6720880109', title: '8801 30s 搜推片' },
    },
  },
]);
/* 种子批次同步入任务中心（保持列表顺序：新批在前） */
pubTasks.slice().reverse().forEach((t) => parentTasks.push(buildParentFor(t)));

/* ---------- 执行调度：待执行 →(delay)→ 执行中 →(5s)→ 已完成，逐段双端回写 ----------
   定时器改写的是入列后的响应式代理：直接改原始对象不会触发视图刷新；
   段内只推进仍处于前一态的明细，取消后的任务不被定时器复活 */
const runStage = (live: PubTask, delay: number) => {
  window.setTimeout(() => {
    live.items.forEach((i) => { if (i.status === '待执行') { i.status = '发布中'; i.reason = ''; } });
    syncParentOf(live);
    window.setTimeout(() => {
      const done = stamp(new Date());
      live.items.forEach((i) => { if (i.status === '发布中') { i.status = '成功'; i.reason = ''; } });
      if (live.items.every((i) => i.status === '成功')) live.finishedAt = done;
      syncParentOf(live);
    }, 5000);
  }, delay);
};

/* ---------- 创建发布任务：入历史＋入任务中心，先待执行再自动进入执行 ---------- */
/* 批次序号取当日最大序号+1：按计数接续会与种子批次撞号，列表重复key导致行渲染错位 */
const dayPrefix = `MP-${PUB_TODAY.replace(/-/g, '')}-`;
let createSeq = pubTasks.reduce((mx, t) => (t.id.startsWith(dayPrefix) ? Math.max(mx, parseInt(t.id.slice(dayPrefix.length), 10) || 0) : mx), 0);
export const createPubTask = (platform: PubPlatform, seriesIds: string[], pubType: string, shops: string[], materialIds: string[], inputs: Record<string, PubInput>) => {
  createSeq += 1;
  const at = stamp(new Date());
  const task: PubTask = {
    id: `MP-${PUB_TODAY.replace(/-/g, '')}-${pad(createSeq)}`,
    platform, seriesIds: [...seriesIds], pubType, shops: [...shops], materialIds: [...materialIds],
    creator: '七妮妮', createdAt: at, finishedAt: '',
    items: mkItems(materialIds, shops, '待执行'),
    inputs: Object.fromEntries(materialIds.map((mid) => [mid, { ...inputs[mid] }])),
  };
  pubTasks.unshift(task);
  parentTasks.unshift(buildParentFor(task));
  runStage(pubTasks[0], 2500);
  return pubTasks[0];
};

/* 取消发布：仅待执行行可取消，单店铺×素材粒度落已取消，同批其它行不受影响 */
export const cancelPubItem = (t: PubTask, item: PubItem) => {
  item.status = '已取消';
  item.reason = '任务已取消，未执行发布';
  if (t.items.every((i) => i.status !== '待执行' && i.status !== '发布中')) t.finishedAt = stamp(new Date());
  syncParentOf(t);
};
/* 重新发布：已取消/执行失败的单行重跑一轮（执行中 → 已完成），同批其它行不受影响 */
export const republishPubItem = (t: PubTask, item: PubItem) => {
  item.status = '发布中';
  item.reason = '';
  t.finishedAt = '';
  syncParentOf(t);
  window.setTimeout(() => {
    if (item.status === '发布中') { item.status = '成功'; item.reason = ''; }
    if (t.items.every((i) => i.status === '成功')) t.finishedAt = stamp(new Date());
    syncParentOf(t);
  }, 5000);
};
