/* ---------- 数据同步监控种子：品控数据均外部推送/抓取，按日核对到达与任务执行 ---------- */

export type SyncPlatKey = 'douyin' | 'ks' | 'pdd' | 'taobao' | 'tmall' | 'jd' | 'wxshop';

const wxShopLogo =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#07c160"/><text x="16" y="22" font-size="15" fill="#fff" text-anchor="middle" font-family="sans-serif">微</text></svg>');

export const SYNC_PLATS: { key: SyncPlatKey; name: string; logo: string }[] = [
  { key: 'douyin', name: '抖音', logo: '/logos/douyin.png' },
  { key: 'ks', name: '快手', logo: '/logos/kuaishou.png' },
  { key: 'pdd', name: '拼多多', logo: '/logos/pinduoduo.png' },
  { key: 'taobao', name: '淘宝', logo: '/logos/taobao.png' },
  { key: 'tmall', name: '天猫', logo: '/logos/tmall.png' },
  { key: 'jd', name: '京东', logo: '/logos/jd.png' },
  { key: 'wxshop', name: '微商店', logo: wxShopLogo },
];
export const syncPlatOf = (k: SyncPlatKey) => SYNC_PLATS.find((p) => p.key === k)!;

/* 日期轴：近30天，基准日＝今日 2026-11-27 */
export const SYNC_AXIS: string[] = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(2026, 10, 27 - (29 - i));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});

/* ---------- 数据到达：7 数据源 ---------- */
export interface SyncSource {
  key: string;
  name: string;
  table: string;
  sub?: string;
  channel: '采集同步' | '内部同步' | '内部预聚合';
  today: number;
  yesterday: number;
  avg7: number;
  latest: string;
  lag: number;
  spark: number[];
  shops: number | null;
  subs: number | null;
  onSync: number | null;
  syncShops: number | null;
  ok: number | null;
  fail: number | null;
  timeField: string;
}

export const SYNC_SOURCES: SyncSource[] = [
  {
    key: 'uni-review', name: '统一评价入库', table: 'log.qc_review_record', channel: '采集同步',
    today: 342000, yesterday: 175400, avg7: 305000, latest: '2026-11-27', lag: 0,
    spark: [28, 30, 26, 31, 22, 18, 34],
    shops: 13000, subs: 9889, onSync: null, syncShops: 2515, ok: 2515, fail: null,
    timeField: 'SyncTime（入库时间）',
  },
  {
    key: 'pdd-review', name: '拼多多原始评价入库', table: 'log.PddCommentRecord', channel: '采集同步',
    today: 219000, yesterday: 338500, avg7: 321000, latest: '2026-11-27', lag: 0,
    spark: [33, 31, 34, 30, 36, 34, 22],
    shops: 9564, subs: 6901, onSync: null, syncShops: 2577, ok: 2577, fail: null,
    timeField: 'SyncTime（入库时间）',
  },
  {
    key: 'cs-session', name: '客服会话采集', table: 'aggregation.t_collect_session_table', sub: '聚合: b收集会话表', channel: '采集同步',
    today: 4851, yesterday: 1049, avg7: 1592, latest: '2026-11-27', lag: 0,
    spark: [1.4, 1.6, 1.5, 1.7, 1.5, 1.0, 4.9],
    shops: 13000, subs: 9889, onSync: 3250, syncShops: 967, ok: 967, fail: null,
    timeField: 'collect_time（采集时间）',
  },
  {
    key: 'after-context', name: '售后商品行上下文同步', table: 'log.qc_after_sales_record_item_context', sub: '日志: qc_after_sales_record_item上下文', channel: '内部同步',
    today: 4565000, yesterday: 0, avg7: 0, latest: '2026-11-27', lag: 0,
    spark: [0, 0, 0, 0, 0, 0, 456],
    shops: 13000, subs: 9889, onSync: 4176, syncShops: 0, ok: 0, fail: 2527,
    timeField: 'UpdatedAt（同步更新时间）',
  },
  {
    key: 'wide', name: '品控宽表分区', table: 'qc_warehouse.qc_style_daily_wide', sub: 'qc_仓库.qc_样式_每日_宽', channel: '内部预聚合',
    today: 37040, yesterday: 37000, avg7: 37000, latest: '2026-11-27', lag: 0,
    spark: [37, 37, 37, 37, 37, 37, 37],
    shops: null, subs: null, onSync: null, syncShops: null, ok: null, fail: null,
    timeField: 'StatDate（分区业务日）',
  },
  {
    key: 'preagg', name: '评价日预聚合', table: 'qc_review_uni_daily（PG）', channel: '内部预聚合',
    today: 0, yesterday: 0, avg7: 30100, latest: '2026-11-23', lag: 4,
    spark: [52, 53, 54, 52, 0, 0, 0],
    shops: null, subs: null, onSync: null, syncShops: null, ok: null, fail: null,
    timeField: 'stat_date（评价业务日）',
  },
  {
    key: 'score', name: '商品评分快照', table: 'qc_goods_score_latest（PG）', channel: '内部预聚合',
    today: 0, yesterday: 0, avg7: 25700, latest: '2026-11-26', lag: 1,
    spark: [36, 36, 36, 36, 36, 0, 0],
    shops: null, subs: null, onSync: null, syncShops: null, ok: null, fail: null,
    timeField: 'biz_date（评分采集日）',
  },
];

export const sourceStatus = (s: SyncSource): { label: string; tone: 'ok' | 'bad' | 'warn' } => {
  if (s.lag >= 2) return { label: `断流 ${s.lag} 天`, tone: 'bad' };
  if (s.key === 'score') return { label: '快照正常', tone: 'ok' };
  return { label: '同步正常', tone: 'ok' };
};

/* ---------- 店铺同步明细（到达表「同步店铺」下钻，抽样异常优先） ---------- */
export interface SyncShopRow {
  name: string;
  plat: SyncPlatKey;
  on: boolean;
  ok: number;
  fail: number;
  last: string;
  status: '正常' | '离线' | '未开启';
}

export const SYNC_SHOPS: Record<string, SyncShopRow[]> = {
  'uni-review': [
    { name: '山屿集', plat: 'taobao', on: true, ok: 186, fail: 0, last: '2026-11-27 14:20:11', status: '正常' },
    { name: '初溪家居', plat: 'douyin', on: true, ok: 142, fail: 0, last: '2026-11-27 14:18:42', status: '正常' },
    { name: '织间优品', plat: 'pdd', on: true, ok: 0, fail: 36, last: '2026-11-26 23:41:05', status: '离线' },
    { name: '茉里制造', plat: 'tmall', on: true, ok: 97, fail: 0, last: '2026-11-27 14:12:30', status: '正常' },
    { name: '云抒数码', plat: 'jd', on: true, ok: 64, fail: 0, last: '2026-11-27 13:58:19', status: '正常' },
    { name: '贝语时光', plat: 'ks', on: true, ok: 0, fail: 12, last: '2026-11-26 22:05:44', status: '离线' },
    { name: '小满研学', plat: 'wxshop', on: true, ok: 41, fail: 0, last: '2026-11-27 14:02:57', status: '正常' },
    { name: '拾光里', plat: 'douyin', on: true, ok: 118, fail: 0, last: '2026-11-27 14:16:08', status: '正常' },
    { name: '南枝集', plat: 'taobao', on: false, ok: 0, fail: 0, last: '—', status: '未开启' },
    { name: '禾风堂', plat: 'pdd', on: true, ok: 133, fail: 0, last: '2026-11-27 14:10:26', status: '正常' },
    { name: '半亩方糖', plat: 'tmall', on: true, ok: 85, fail: 0, last: '2026-11-27 13:52:41', status: '正常' },
    { name: '青柠造物', plat: 'jd', on: false, ok: 0, fail: 0, last: '—', status: '未开启' },
  ],
  'pdd-review': [
    { name: '织间优品', plat: 'pdd', on: true, ok: 0, fail: 36, last: '2026-11-26 23:41:05', status: '离线' },
    { name: '禾风堂', plat: 'pdd', on: true, ok: 201, fail: 0, last: '2026-11-27 14:10:26', status: '正常' },
    { name: '鹿鸣优选', plat: 'pdd', on: true, ok: 176, fail: 0, last: '2026-11-27 14:08:13', status: '正常' },
    { name: '素年锦时', plat: 'pdd', on: true, ok: 0, fail: 21, last: '2026-11-26 21:32:50', status: '离线' },
    { name: '木语生活', plat: 'pdd', on: true, ok: 158, fail: 0, last: '2026-11-27 13:55:37', status: '正常' },
    { name: '花间序', plat: 'pdd', on: false, ok: 0, fail: 0, last: '—', status: '未开启' },
    { name: '晨露集', plat: 'pdd', on: true, ok: 122, fail: 0, last: '2026-11-27 14:01:02', status: '正常' },
    { name: '白屿集', plat: 'pdd', on: true, ok: 94, fail: 0, last: '2026-11-27 13:47:55', status: '正常' },
  ],
  'cs-session': [
    { name: '初溪家居', plat: 'douyin', on: true, ok: 52, fail: 0, last: '2026-11-27 14:22:31', status: '正常' },
    { name: '山屿集', plat: 'taobao', on: true, ok: 47, fail: 0, last: '2026-11-27 14:21:09', status: '正常' },
    { name: '织间优品', plat: 'pdd', on: true, ok: 0, fail: 8, last: '2026-11-26 23:41:05', status: '离线' },
    { name: '小满研学', plat: 'wxshop', on: true, ok: 26, fail: 0, last: '2026-11-27 14:15:48', status: '正常' },
    { name: '贝语时光', plat: 'ks', on: true, ok: 0, fail: 5, last: '2026-11-26 22:05:44', status: '离线' },
    { name: '茉里制造', plat: 'tmall', on: true, ok: 33, fail: 0, last: '2026-11-27 14:09:22', status: '正常' },
    { name: '云抒数码', plat: 'jd', on: true, ok: 21, fail: 0, last: '2026-11-27 13:58:19', status: '正常' },
    { name: '南枝集', plat: 'taobao', on: false, ok: 0, fail: 0, last: '—', status: '未开启' },
    { name: '拾光里', plat: 'douyin', on: true, ok: 38, fail: 0, last: '2026-11-27 14:16:08', status: '正常' },
    { name: '禾风堂', plat: 'pdd', on: true, ok: 29, fail: 0, last: '2026-11-27 14:10:26', status: '正常' },
  ],
  'after-context': [
    { name: '初溪家居', plat: 'douyin', on: true, ok: 0, fail: 486, last: '2026-11-27 03:12:40', status: '离线' },
    { name: '织间优品', plat: 'pdd', on: true, ok: 0, fail: 839, last: '2026-11-27 03:12:40', status: '离线' },
    { name: '山屿集', plat: 'taobao', on: true, ok: 0, fail: 312, last: '2026-11-27 03:12:40', status: '离线' },
    { name: '茉里制造', plat: 'tmall', on: true, ok: 0, fail: 268, last: '2026-11-27 03:12:40', status: '离线' },
    { name: '云抒数码', plat: 'jd', on: true, ok: 0, fail: 197, last: '2026-11-27 03:12:40', status: '离线' },
    { name: '贝语时光', plat: 'ks', on: true, ok: 0, fail: 154, last: '2026-11-27 03:12:40', status: '离线' },
    { name: '小满研学', plat: 'wxshop', on: true, ok: 0, fail: 142, last: '2026-11-27 03:12:40', status: '离线' },
    { name: '拾光里', plat: 'douyin', on: true, ok: 0, fail: 129, last: '2026-11-27 03:12:40', status: '离线' },
  ],
};

/* ---------- 同步任务：场景×日期 执行轮次矩阵 ---------- */
export interface SyncDayStat { rounds: number; ok: number | null; fail: number | null; last: string }
export interface SyncScenario {
  key: string;
  name: string;
  plat: SyncPlatKey;
  sceneKey: string;
  recent: '7d' | '1d';
  noOk?: boolean;
  days: (SyncDayStat | null)[];
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const mkScenario = (
  key: string, name: string, plat: SyncPlatKey, sceneKey: string,
  rounds7: (number | null)[], okPerRound: number, rate: number, noOk = false,
): SyncScenario => {
  const recent: '7d' | '1d' = rounds7.slice(0, 6).some((r) => r !== null && r > 0) ? '7d' : '1d';
  const day = (date: string, i: number, rounds: number | null): SyncDayStat | null => {
    if (rounds === null || rounds <= 0) return null;
    const jitter = recent === '7d' ? ((i * 7) % 4) * Math.max(1, Math.round(okPerRound / 10)) : 0;
    const ok = noOk ? null : rounds * okPerRound + jitter;
    const fail = noOk || ok === null ? null : Math.round((ok * rate) / (100 - rate));
    return { rounds, ok, fail, last: `${date} ${pad2(9 + (i % 9))}:${pad2((i * 13) % 60)}:${pad2((i * 7) % 60)}` };
  };
  const days: (SyncDayStat | null)[] = SYNC_AXIS.map((date, i) => {
    if (i >= 23) return day(date, i, rounds7[i - 23]);
    if (recent === '1d') return null;
    const base = rounds7[i % 7] ?? 0;
    return day(date, i, base > 0 ? Math.max(1, base + ((i * 5) % 7) - 3) : null);
  });
  return { key, name, plat, sceneKey, recent, noOk, days };
};

export const SYNC_SCENARIOS: SyncScenario[] = [
  mkScenario('dy-after', 'douyin售后订单同步', 'douyin', 'AFTERSALEDY', [130, 135, 133, 154, 156, 136, 134], 0, 0, true),
  mkScenario('dy-wo', 'douyin工单同步', 'douyin', 'WORKORDERDY', [50, 59, 51, 61, 72, 63, 64], 40, 0.9),
  mkScenario('dy-msg', 'Dy留言板导入记录', 'douyin', 'MSGDY', [2, 2, 3, 1, 3, 6, 3], 50, 0),
  mkScenario('dy-resend', 'Dy订单重新发货导入记录', 'douyin', 'RESENDY', [5, 8, 3, 4, 9, 7, 4], 50, 0),
  mkScenario('jd-after', 'jd售后订单同步', 'jd', 'AFTERSALEJD', [null, null, null, null, null, null, 1], 120, 0),
  mkScenario('jd-wo', 'jd工单同步', 'jd', 'WORKORDERJD', [null, null, null, null, null, null, 1], 120, 0),
  mkScenario('ks-wo', 'ks工单同步', 'ks', 'WORKORDERKS', [null, null, null, null, null, null, 1], 227, 5.8),
  mkScenario('pdd-after', 'pdd售后订单同步', 'pdd', 'AFTERSALE', [276, 247, 274, 243, 291, 269, 266], 10, 1.8),
  mkScenario('pdd-wo', 'pdd工单同步', 'pdd', 'WORKORDER', [288, 273, 292, 313, 286, 252, 254], 35, 2.6),
  mkScenario('pdd-msg', 'pdd留言板导入记录', 'pdd', 'MSGPDD', [16, 17, 18, 14, 14, 8, 13], 50, 0),
  mkScenario('tb-wo', 'taobao工单同步', 'taobao', 'WORKORDERTB', [null, null, null, null, null, null, 1], 120, 0),
  mkScenario('tm-wo', 'tmall工单同步', 'tmall', 'WORKORDERTM', [null, null, null, null, null, null, 1], 120, 0),
  mkScenario('wx-after', 'wxshop售后订单同步', 'wxshop', 'WXSHOPAFTER', [21, 36, 41, 18, 22, 51, 21], 30, 7.5),
  mkScenario('wx-msg', 'WxShop留言板导入记录', 'wxshop', 'MSGWX', [1, 2, 3, 2, 3, 4, 1], 50, 0),
  mkScenario('wx-wo', 'wxshop工单同步', 'wxshop', 'WXSHOPWO', [null, null, null, null, null, 2, null], 28, 9.7),
];

/* 采集场景（失败明细「场景」列口径，矩阵场景经 sceneKey 联接） */
export const SYNC_SCENES: { key: string; label: string; plat: SyncPlatKey }[] = [
  { key: 'REVIEWUNI', label: 'REVIEWUNI 统一评价采集', plat: 'taobao' },
  { key: 'AFTERSALEDY', label: 'AFTERSALEDY 售后服务', plat: 'douyin' },
  { key: 'WORKORDERDY', label: 'WORKORDERDY 工作单号', plat: 'douyin' },
  { key: 'MSGDY', label: 'Dy留言板导入记录', plat: 'douyin' },
  { key: 'RESENDY', label: 'Dy订单重新发货导入记录', plat: 'douyin' },
  { key: 'AFTERSALE', label: 'AFTERSALE 售后服务', plat: 'pdd' },
  { key: 'WORKORDER', label: 'WORKORDER 工单', plat: 'pdd' },
  { key: 'MSGPDD', label: 'pdd留言板导入记录', plat: 'pdd' },
  { key: 'AFTERSALEKS', label: 'AFTERSALEKS 售后服务', plat: 'ks' },
  { key: 'WORKORDERKS', label: 'WORKORDERKS 工作订单KS', plat: 'ks' },
  { key: 'AFTERSALEJD', label: 'AFTERSALEJD 售后服务', plat: 'jd' },
  { key: 'WORKORDERJD', label: 'WORKORDERJD 工单', plat: 'jd' },
  { key: 'WORKORDERTB', label: 'WORKORDERTB 工单', plat: 'taobao' },
  { key: 'AFTERSALETM', label: 'AFTERSALETM 售后保障', plat: 'tmall' },
  { key: 'WORKORDERTM', label: 'WORKORDERTM 工单', plat: 'tmall' },
  { key: 'WXSHOPAFTER', label: 'wxshop售后订单同步', plat: 'wxshop' },
  { key: 'MSGWX', label: 'WxShop留言板导入记录', plat: 'wxshop' },
  { key: 'WXSHOPWO', label: 'WXSHOPWORKORDER 工单', plat: 'wxshop' },
];
export const syncSceneOf = (k: string) => SYNC_SCENES.find((s) => s.key === k);

/* ---------- 基准日采集端 TaskRecord 汇总（KPI 卡 4/5） ----------
   基准日 fail 与 SYNC_FAILS 基准日聚合精确闭环（趋势其余各日为采集端全量口径） */
export const SYNC_DAY_TOTALS: { ok: number; fail: number }[] = SYNC_AXIS.map((_, i) =>
  i === 29 ? { ok: 3137000, fail: 26599 } : { ok: 2800000 + ((i * 37) % 600) * 1000, fail: 20000 + ((i * 23) % 400) * 100 },
);

/* ---------- 失败明细：采集失败按平台/场景/子类型/错误码聚合 ---------- */
export interface SyncFailRow {
  date: string;
  plat: SyncPlatKey;
  scene: string;
  sub: string;
  code: string;
  count: number;
  reason: string;
}

export const SYNC_FAILS: SyncFailRow[] = [
  { date: '2026-11-27', plat: 'douyin', scene: 'AFTERSALEDY', sub: '', code: '', count: 8200, reason: '未配置主同步账号（autoGet_sfterSales_switch=true）' },
  { date: '2026-11-27', plat: 'douyin', scene: 'AFTERSALEDY', sub: '', code: '', count: 6000, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足）' },
  { date: '2026-11-27', plat: 'pdd', scene: 'AFTERSALE', sub: '', code: '', count: 5200, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足）' },
  { date: '2026-11-27', plat: 'pdd', scene: 'AFTERSALE', sub: '19', code: '40002', count: 3489, reason: '操作太频繁，请稍后再试!' },
  { date: '2026-11-27', plat: 'pdd', scene: 'AFTERSALE', sub: '7', code: '43001', count: 816, reason: '会话已过期' },
  { date: '2026-11-27', plat: 'ks', scene: 'AFTERSALEKS', sub: '', code: '', count: 1310, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足），快手无官方授权/兜底账号可回落' },
  { date: '2026-11-27', plat: 'pdd', scene: 'WORKORDER', sub: '', code: '', count: 400, reason: '账号已停用' },
  { date: '2026-11-27', plat: 'pdd', scene: 'WORKORDER', sub: 'daily-interrupted 每日全量', code: 'interrupted 中断', count: 240, reason: '（全量同步）窗口同步中断(次日续传)：平台业务拒绝 error_code=43001, error_msg=会话已过期' },
  { date: '2026-11-27', plat: 'douyin', scene: 'WORKORDERDY', sub: '', code: '', count: 252, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足）' },
  { date: '2026-11-27', plat: 'ks', scene: 'WORKORDERKS', sub: '', code: '', count: 618, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足），快手无官方授权/兜底账号可回落' },
  { date: '2026-11-27', plat: 'pdd', scene: 'REVIEWUNI', sub: '', code: '', count: 57, reason: '店铺采集账号离线，评价拉取失败' },
  { date: '2026-11-27', plat: 'tmall', scene: 'AFTERSALETM', sub: 'fetch 获取', code: 'exception 异常', count: 15, reason: '同步天猫售后单失败：SUCCESS::调用成功' },
  { date: '2026-11-27', plat: 'wxshop', scene: 'WXSHOPAFTER', sub: 'awaitingMerchantProc 待商家处理', code: '403', count: 2, reason: 'union包装层失败，请求2次仍失败：Call failed with status code 403 (Forbidden): POST https://store.weixin.qq.com/shop-faas/mmchannelstr…' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: '', code: '', count: 14000, reason: '未配置主同步账号（autoGet_sfterSales_switch=true）' },
  { date: '2026-11-26', plat: 'pdd', scene: 'AFTERSALE', sub: '', code: '', count: 8393, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足）' },
  { date: '2026-11-26', plat: 'ks', scene: 'AFTERSALEKS', sub: '', code: '', count: 1281, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足），快手无官方授权/兜底账号可回落' },
  { date: '2026-11-26', plat: 'pdd', scene: 'WORKORDER', sub: '', code: '', count: 624, reason: '账号已停用' },
  { date: '2026-11-26', plat: 'ks', scene: 'WORKORDERKS', sub: '', code: '', count: 604, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足），快手无官方授权/兜底账号可回落' },
  { date: '2026-11-26', plat: 'pdd', scene: 'AFTERSALE', sub: '19', code: '40002', count: 507, reason: '操作太频繁，请稍后再试!' },
  { date: '2026-11-26', plat: 'pdd', scene: 'AFTERSALE', sub: '7', code: '43001', count: 375, reason: '会话已过期' },
  { date: '2026-11-26', plat: 'pdd', scene: 'AFTERSALE', sub: '7', code: '40002', count: 369, reason: '操作太频繁，请稍后再试!' },
  { date: '2026-11-26', plat: 'pdd', scene: 'AFTERSALE', sub: '19', code: '43001', count: 360, reason: '会话已过期' },
  { date: '2026-11-26', plat: 'pdd', scene: 'AFTERSALE', sub: '19', code: '', count: 291, reason: '主账号5622命中风控，已降级至运营账号137完成同步' },
  { date: '2026-11-26', plat: 'douyin', scene: 'WORKORDERDY', sub: '', code: '', count: 247, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足）' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: 'wait_send 等待发送', code: '10008', count: 12, reason: '登录信息已失效，请重新登录~' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: 'after_sale_audit 售后审核', code: '10008', count: 12, reason: '登录信息已失效，请重新登录~' },
  { date: '2026-11-26', plat: 'tmall', scene: 'AFTERSALETM', sub: 'fetch 获取', code: 'exception 异常', count: 12, reason: '同步天猫售后单失败：SUCCESS::调用成功' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: 'return_receive 返回接收', code: '10005', count: 4, reason: '没有权限' },
  { date: '2026-11-26', plat: 'pdd', scene: 'WORKORDER', sub: 'daily-interrupted 每日全量', code: 'interrupted 中断', count: 3, reason: '（全量同步）窗口同步中断(次日续传)：平台业务拒绝 error_code=43001, error_msg=会话已过期' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: 'after_sale_audit 售后审核', code: '5100038', count: 3, reason: '系统繁忙，请稍后重试' },
  { date: '2026-11-26', plat: 'douyin', scene: 'WORKORDERDY', sub: 'daily-interrupted 每日全量', code: 'interrupted 中断', count: 2, reason: '（全量同步）窗口同步中断(次日续传)：平台业务拒绝 code=10005, msg=登录过期，请重新登录' },
  { date: '2026-11-26', plat: 'pdd', scene: 'AFTERSALE', sub: 'daily-interrupted 每日全量', code: 'interrupted 中断', count: 2, reason: '（全量同步）窗口同步中断(次日续传)：平台业务拒绝 error_code=43001, error_msg=会话已过期' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: 'wait_send 等待发送', code: '10005', count: 2, reason: '没有权限' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: 'return_receive 归还接收', code: '5100038', count: 2, reason: '系统繁忙，请稍后重试' },
  { date: '2026-11-26', plat: 'wxshop', scene: 'WXSHOPAFTER', sub: '__allAwaitingMerchant 所有待补充商家证据', code: '403', count: 1, reason: 'union包装层失败，请求2次仍失败：Call failed with status code 403 (Forbidden): POST https://store.weixin.qq.com/shop-faas/mmchannelstr…' },
  { date: '2026-11-26', plat: 'wxshop', scene: 'WXSHOPAFTER', sub: 'awaitingMerchantProc 待商家处理', code: '403', count: 1, reason: 'union包装层失败，请求2次仍失败：调用失败，状态码403 (禁止)：POST https://store.weixin.qq.com/shop-faas/mmchannelstr…' },
  { date: '2026-11-26', plat: 'douyin', scene: 'WORKORDERDY', sub: 'backfill-interrupted 回补', code: 'interrupted 中断', count: 1, reason: '（全量同步）窗口同步中断(次日续传)：平台业务拒绝 code=10040, msg=店铺未授权' },
  { date: '2026-11-26', plat: 'douyin', scene: 'AFTERSALEDY', sub: 'arbitrate_unsettled 仲裁未结', code: '-10000', count: 1, reason: '系统繁忙，请稍后重试' },
  { date: '2026-11-25', plat: 'pdd', scene: 'AFTERSALE', sub: '', code: '', count: 6120, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足）' },
  { date: '2026-11-25', plat: 'douyin', scene: 'AFTERSALEDY', sub: '', code: '', count: 13800, reason: '未配置主同步账号（autoGet_sfterSales_switch=true）' },
  { date: '2026-11-25', plat: 'wxshop', scene: 'WXSHOPAFTER', sub: 'awaitingMerchantProc 待商家处理', code: '403', count: 2, reason: 'union包装层失败，请求2次仍失败：调用失败，状态码403 (禁止)：POST https://store.weixin.qq.com/shop-faas/mmchannelstr…' },
  { date: '2026-11-24', plat: 'ks', scene: 'WORKORDERKS', sub: '', code: '', count: 588, reason: '主同步账号登录态离线（Juhe.LoginIsEnable/LoginStatus 不满足），快手无官方授权/兜底账号可回落' },
  { date: '2026-11-24', plat: 'pdd', scene: 'AFTERSALE', sub: '19', code: '40002', count: 452, reason: '操作太频繁，请稍后再试!' },
];

/* ---------- 展示辅助 ---------- */
export const fmtWan = (n: number): string => {
  if (n >= 10000) {
    const w = n / 10000;
    return `${w >= 1000 ? Math.round(w) : Math.round(w * 10) / 10} 万`;
  }
  return String(n);
};
export const fmtNum = (n: number): string => (n >= 10000 ? fmtWan(n) : String(n));

/* ---------- 今日同步总览：平台 × 数据类型 ----------
   闭环约束：成功合计 = SYNC_DAY_TOTALS 基准日 ok；失败合计 = 基准日 fail = SYNC_FAILS 基准日聚合；
   单元格失败数 = 该格失败店铺 today 之和（店铺明细为最细粒度真源） ---------- */
export const SYNC_BASE_DATE = SYNC_AXIS[SYNC_AXIS.length - 1];

export type SyncTypeKey = 'review' | 'after' | 'wo' | 'msg' | 'sess';
export const SYNC_TYPES: { key: SyncTypeKey; name: string }[] = [
  { key: 'review', name: '评价' },
  { key: 'after', name: '售后订单' },
  { key: 'wo', name: '工单' },
  { key: 'msg', name: '留言板导入' },
  { key: 'sess', name: '客服会话' },
];

export interface SyncTypeShop { name: string; today: number; fail: number; lastSync: string; status: '正常' | '离线' }

/* 评价成功量平台拆分：拼多多原始评价入库整归拼多多，统一评价入库按平台拆分（合计=统一评价入库今日量） */
export const SYNC_REVIEW_SUCCESS: { plat: SyncPlatKey; count: number }[] = [
  { plat: 'taobao', count: 101000 },
  { plat: 'tmall', count: 66500 },
  { plat: 'douyin', count: 62500 },
  { plat: 'jd', count: 42000 },
  { plat: 'ks', count: 29000 },
  { plat: 'wxshop', count: 23500 },
  { plat: 'pdd', count: 17500 },
];

/* 任务场景成功量（工单/留言板/会话，基准日） */
export const SYNC_TYPE_SUCCESS: { plat: SyncPlatKey; type: SyncTypeKey; count: number }[] = [
  { plat: 'pdd', type: 'wo', count: 9240 },
  { plat: 'ks', type: 'wo', count: 227 },
  { plat: 'jd', type: 'wo', count: 120 },
  { plat: 'taobao', type: 'wo', count: 120 },
  { plat: 'tmall', type: 'wo', count: 120 },
  { plat: 'wxshop', type: 'wo', count: 28 },
  { plat: 'pdd', type: 'msg', count: 650 },
  { plat: 'douyin', type: 'msg', count: 150 },
  { plat: 'wxshop', type: 'msg', count: 50 },
  { plat: 'pdd', type: 'after', count: 2760 },
  { plat: 'wxshop', type: 'after', count: 630 },
  { plat: 'jd', type: 'after', count: 120 },
  { plat: 'douyin', type: 'sess', count: 90 },
  { plat: 'taobao', type: 'sess', count: 47 },
  { plat: 'pdd', type: 'sess', count: 29 },
  { plat: 'wxshop', type: 'sess', count: 26 },
  { plat: 'tmall', type: 'sess', count: 33 },
  { plat: 'jd', type: 'sess', count: 21 },
  { plat: 'ks', type: 'sess', count: 5 },
];

/* 失败店铺明细（基准日）：矩阵失败格与「失败店铺」一览同源于此；各平台×类型 fail 合计 = SYNC_FAILS 基准日同格聚合 */
export const SYNC_FAIL_SHOPS: { plat: SyncPlatKey; type: SyncTypeKey; name: string; today: number; fail: number; lastSync: string }[] = [
  { plat: 'pdd', type: 'review', name: '织间优品', today: 0, fail: 36, lastSync: '2026-11-26 23:41:05' },
  { plat: 'pdd', type: 'review', name: '素年锦时', today: 0, fail: 21, lastSync: '2026-11-26 21:32:50' },
  { plat: 'douyin', type: 'after', name: '初溪家居', today: 1240, fail: 6400, lastSync: '2026-11-27 13:12:40' },
  { plat: 'douyin', type: 'after', name: '拾光里', today: 986, fail: 5200, lastSync: '2026-11-27 13:05:22' },
  { plat: 'douyin', type: 'after', name: '屿见杂货', today: 0, fail: 2600, lastSync: '2026-11-26 22:47:10' },
  { plat: 'pdd', type: 'after', name: '禾风堂', today: 1860, fail: 4100, lastSync: '2026-11-27 14:10:26' },
  { plat: 'pdd', type: 'after', name: '鹿鸣优选', today: 1420, fail: 3200, lastSync: '2026-11-27 14:08:13' },
  { plat: 'pdd', type: 'after', name: '木语生活', today: 0, fail: 2205, lastSync: '2026-11-26 23:58:31' },
  { plat: 'ks', type: 'after', name: '贝语时光', today: 0, fail: 738, lastSync: '2026-11-26 22:05:44' },
  { plat: 'ks', type: 'after', name: '雾岛听风', today: 214, fail: 572, lastSync: '2026-11-27 12:36:08' },
  { plat: 'tmall', type: 'after', name: '茉里制造', today: 86, fail: 15, lastSync: '2026-11-27 14:12:30' },
  { plat: 'wxshop', type: 'after', name: '小满研学', today: 40, fail: 2, lastSync: '2026-11-27 14:02:57' },
  { plat: 'pdd', type: 'wo', name: '晨露集', today: 310, fail: 268, lastSync: '2026-11-27 14:01:02' },
  { plat: 'pdd', type: 'wo', name: '白屿集', today: 180, fail: 251, lastSync: '2026-11-27 13:47:55' },
  { plat: 'pdd', type: 'wo', name: '织间优品', today: 0, fail: 121, lastSync: '2026-11-26 23:41:05' },
  { plat: 'douyin', type: 'wo', name: '拾光里', today: 88, fail: 252, lastSync: '2026-11-27 14:16:08' },
  { plat: 'ks', type: 'wo', name: '贝语时光', today: 0, fail: 618, lastSync: '2026-11-26 22:05:44' },
];

const failTypeOf = (r: SyncFailRow): SyncTypeKey => {
  const s = syncSceneOf(r.scene);
  if (!s) return 'after';
  if (s.key.includes('WORKORDER')) return 'wo';
  if (s.key.startsWith('MSG')) return 'msg';
  if (s.key.includes('REVIEW')) return 'review';
  return 'after';
};

export interface SyncMatrixCell {
  ok: number;
  fail: number;
  shops: number;
  failShops: SyncTypeShop[];
}
export interface SyncMatrixRow {
  plat: SyncPlatKey;
  cells: Record<SyncTypeKey, SyncMatrixCell>;
  total: number;
}

export const SYNC_MATRIX: SyncMatrixRow[] = (() => {
  const failByCell = new Map<string, number>();
  for (const r of SYNC_FAILS) {
    if (r.date !== SYNC_BASE_DATE) continue;
    const k = `${r.plat}|${failTypeOf(r)}`;
    failByCell.set(k, (failByCell.get(k) ?? 0) + r.count);
  }
  const shopsByCell = new Map<string, SyncTypeShop[]>();
  for (const s of SYNC_FAIL_SHOPS) {
    const k = `${s.plat}|${s.type}`;
    const arr = shopsByCell.get(k) ?? [];
    arr.push({ name: s.name, today: s.today, fail: s.fail, lastSync: s.lastSync, status: s.today === 0 ? '离线' : '正常' });
    shopsByCell.set(k, arr);
  }
  const okByCell = new Map<string, number>();
  for (const r of SYNC_REVIEW_SUCCESS) okByCell.set(`${r.plat}|review`, r.count);
  okByCell.set('pdd|review', (okByCell.get('pdd|review') ?? 0) + 219000);
  for (const t of SYNC_TYPE_SUCCESS) {
    const k = `${t.plat}|${t.type}`;
    okByCell.set(k, (okByCell.get(k) ?? 0) + t.count);
  }
  const rows = SYNC_PLATS.map((p) => {
    const cells = {} as Record<SyncTypeKey, SyncMatrixCell>;
    let total = 0;
    for (const t of SYNC_TYPES) {
      const k = `${p.key}|${t.key}`;
      const failShops = shopsByCell.get(k) ?? [];
      const ok = okByCell.get(k) ?? 0;
      const fail = failByCell.get(k) ?? failShops.reduce((s, x) => s + x.fail, 0);
      cells[t.key] = { ok, fail, shops: failShops.length, failShops };
      total += ok + fail;
    }
    return { plat: p.key, cells, total };
  });
  /* 余额归口：全平台成功+失败合计与基准日 TaskRecord 汇总精确闭环（余额落抖音售后——上游未报成功数的最大采集场景） */
  const sum = rows.reduce((s, r) => s + r.total, 0);
  const base = SYNC_DAY_TOTALS[SYNC_DAY_TOTALS.length - 1];
  const dy = rows.find((r) => r.plat === 'douyin')!;
  dy.cells.after.ok += base.ok + base.fail - sum;
  dy.total = SYNC_TYPES.reduce((s, t) => s + dy.cells[t.key].ok + dy.cells[t.key].fail, 0);
  return rows;
})();