/* =========================================================
   稽查模型配置（品控-线上）· 数据模型
   评分口径：总分 = 商品分/物流分/服务分 三维加权（对标平台体验分三小分）；
   拼多多额外含发货服务分（发货及揽收时效/虚假发货/物流异常），四维加权
   维度分 = 指标得分(0-100) × 指标权重；指标得分 = 实际值对满分线/零分线线性折算
   平台规则出处见 PLATFORM_RULES（数据依据）
   ========================================================= */

export type AuditDim = '商品' | '物流' | '发货' | '服务';

export interface AuditIndicator {
  key: string;
  /** 指标名（业务口径） */
  name: string;
  dim: AuditDim;
  /** 内部数据来源（按指标树 2026-11-16 定稿：每指标挂业务来源，权重表第二列展示） */
  src: '订单数据' | '评价数据' | '差评数据' | '会话' | '会话-客服服务问题' | '售后数据（排除发货后退款）' | '退款原因(商品类)' | '售后原因·物流问题' | '评价/会话/售后原因';
  /** 维度内权重 %（同维度合计 100） */
  weight: number;
  /** 满分线：实际值 ≤ 该值 得 100 分 */
  fullLine: number;
  /** 零分线：实际值 ≥ 该值 得 0 分（区间内线性折算） */
  zeroLine: number;
  /** 对标平台指标名 */
  platform: string;
  /** 指标口径（分子/分母定义）：售后与退款类指标拆分后互斥，展示于权重表指标名次行与提示气泡 */
  caliber?: string;
}

export interface AuditGate {
  /** 考核周期（天） */
  cycleDays: number;
  /** 出分门槛：周期最小订单数 */
  minOrders: number;
  /** 出分门槛：评价样本数（差评率参与计算的最低评价量） */
  minReviews: number;
  /** 出分门槛：会话样本数（会话占比参与计算的最低咨询量） */
  minChats: number;
}

export interface AuditWeights {
  /** 总分三维权重 %（合计 100） */
  dims: Record<AuditDim, number>;
  /** 出分门槛全局单份（平台级，全维度共用） */
  gate: AuditGate;
  indicators: AuditIndicator[];
}

export const DEFAULT_WEIGHTS: AuditWeights = {
  dims: { 商品: 50, 物流: 20, 发货: 0, 服务: 30 },
  gate: { cycleDays: 30, minOrders: 30, minReviews: 30, minChats: 100 },
  indicators: [
    /* 2026-11-16 指标树定稿：商品4/物流3/服务2，权重表全维平铺（第一列维度、第二列数据来源）；
       售后率由服务维移入商品维更名「商品售后率」（源=售后数据排除发货后退款），「发货后退款率·服务」整体摘除；
       维度内权重合计恒 100（商品 35+25+20+20、物流 40+30+30、服务 55+45） */
    { key: 'prod-badrate', name: '商品差评率', dim: '商品', src: '评价数据', weight: 35, fullLine: 1, zeroLine: 6, platform: '淘宝 宝贝质量·商品差评率 / 抖音 商品体验·综合负向反馈率' },
    { key: 'prod-after', name: '商品售后率', dim: '商品', src: '售后数据（排除发货后退款）', weight: 25, fullLine: 2, zeroLine: 10, platform: '抖音 纠纷商责率／售后自主完结时长（不含发货后退款）', caliber: '（售后单−发货后退款单）÷订单量：仅换货/补发等非退款类售后' },
    { key: 'prod-prerefund', name: '发货后退款率', dim: '商品', src: '退款原因(商品类)', weight: 20, fullLine: 0.5, zeroLine: 5, platform: '淘宝 宝贝质量·首次品退率 / 抖音 物流品退率', caliber: '发货后质量归因退款单÷订单量（品退）' },
    { key: 'prod-chatq', name: '商品质量问题', dim: '商品', src: '评价/会话/售后原因', weight: 20, fullLine: 2, zeroLine: 12, platform: '抖音 CCR 商品品质标签（负向反馈）' },
    { key: 'logi-badrate', name: '物流类差评占比', dim: '物流', src: '评价数据', weight: 40, fullLine: 0.3, zeroLine: 3, platform: '淘宝 物流速度·物流差评率 / 抖音 物流体验' },
    { key: 'logi-chat', name: '会话物流类问题占比', dim: '物流', src: '会话', weight: 30, fullLine: 1, zeroLine: 10, platform: '淘宝 物流异常率 / 到货时长 的会话侧验证' },
    { key: 'logi-postrefund', name: '发货后退款率·物流', dim: '物流', src: '售后原因·物流问题', weight: 30, fullLine: 1, zeroLine: 8, platform: '淘宝 物流速度·到货时长超期 / 抖音 订单配送时长', caliber: '发货后物流归因退款单÷订单量（物流品退/超期退款）' },
    { key: 'serv-badrate', name: '服务类差评占比', dim: '服务', src: '差评数据', weight: 55, fullLine: 0.3, zeroLine: 3, platform: '抖音 服务体验·IM不满意率' },
    { key: 'serv-chat', name: '会话服务类问题占比', dim: '服务', src: '会话-客服服务问题', weight: 45, fullLine: 2, zeroLine: 12, platform: '淘宝 旺旺3分钟人工响应率 / 旺旺满意度' },
  ],
};

/* ---------- 平台维度权重预设（权重配置页页首平台切换：各平台权重不一致） ----------
   淘宝＝默认口径（近30天）；抖音对标商家体验分（近90天滚动、CCR/IM 回复侧指标加权）；
   视频号会话样本门槛下调；快手物流维度加权；拼多多仅退款/售后压力大，服务维度加权。维度内指标权重合计恒 100。 */
export type AuditPlat = '淘宝' | '抖音' | '视频号' | '快手' | '拼多多';
export const AUDIT_PLATS: AuditPlat[] = ['淘宝', '抖音', '视频号', '快手', '拼多多'];
/* 配置维度：商品分／系列编码分两套独立存档；系列维度种子与商品维度同预设 */
export type AuditScope = 'product' | 'series';
export const SCOPE_LABEL: Record<AuditScope, string> = { product: '商品分配置', series: '系列编码分配置' };

const preset = (dims: Record<AuditDim, number>, weights: Record<string, number>, gate?: Partial<AuditGate>, extra?: AuditIndicator[]): AuditWeights => {
  const base = structuredClone(DEFAULT_WEIGHTS);
  base.dims = { ...dims };
  for (const ind of base.indicators) if (weights[ind.key] != null) ind.weight = weights[ind.key];
  if (extra) base.indicators.push(...structuredClone(extra));
  if (gate) base.gate = { ...base.gate, ...gate };
  return base;
};

/* 拼多多发货服务分指标（调研口径：2026 年物流考核改为「发货及揽收时效」，16 点前订单当日 24 点前发货并揽收；
   虚假发货单列判定；物流轨迹超 24 小时未更新计入物流异常率） */
const PDD_SHIP_INDICATORS: AuditIndicator[] = [
  { key: 'ship-timeout', name: '发货超时率', dim: '发货', src: '订单数据', weight: 30, fullLine: 0.5, zeroLine: 5, platform: '拼多多 发货时效考核·发货超时率（16点前订单当日24点前发货）' },
  { key: 'ship-pickup', name: '揽收超时率', dim: '发货', src: '订单数据', weight: 30, fullLine: 0.5, zeroLine: 5, platform: '拼多多 发货及揽收时效考核·揽收超时率（16点前订单当日24点前揽收）' },
  { key: 'ship-fake', name: '虚假发货率', dim: '发货', src: '订单数据', weight: 20, fullLine: 0.1, zeroLine: 2, platform: '拼多多 虚假发货判定·虚假发货率' },
  { key: 'ship-abnormal', name: '物流异常率', dim: '发货', src: '订单数据', weight: 20, fullLine: 0.5, zeroLine: 5, platform: '拼多多 物流异常率·物流轨迹超24小时未更新' },
];

export const PLATFORM_PRESETS: Record<AuditPlat, AuditWeights> = {
  淘宝: structuredClone(DEFAULT_WEIGHTS),
  抖音: preset(
    { 商品: 40, 物流: 25, 发货: 0, 服务: 35 },
    {
      'prod-badrate': 30, 'prod-after': 25, 'prod-prerefund': 20, 'prod-chatq': 25,
      'logi-badrate': 30, 'logi-chat': 30, 'logi-postrefund': 40,
      'serv-badrate': 50, 'serv-chat': 50,
    },
    { cycleDays: 90 },
  ),
  视频号: preset(
    { 商品: 45, 物流: 25, 发货: 0, 服务: 30 },
    {
      'prod-badrate': 40, 'prod-after': 25, 'prod-prerefund': 15, 'prod-chatq': 20,
      'logi-badrate': 40, 'logi-chat': 30, 'logi-postrefund': 30,
      'serv-badrate': 60, 'serv-chat': 40,
    },
    { minChats: 50 },
  ),
  快手: preset(
    { 商品: 40, 物流: 30, 发货: 0, 服务: 30 },
    {
      'prod-badrate': 35, 'prod-after': 25, 'prod-prerefund': 15, 'prod-chatq': 25,
      'logi-badrate': 30, 'logi-chat': 30, 'logi-postrefund': 40,
      'serv-badrate': 50, 'serv-chat': 50,
    },
    { minOrders: 20 },
  ),
  拼多多: preset(
    { 商品: 30, 物流: 20, 发货: 20, 服务: 30 },
    {
      'prod-badrate': 35, 'prod-after': 30, 'prod-prerefund': 15, 'prod-chatq': 20,
      'logi-badrate': 35, 'logi-chat': 30, 'logi-postrefund': 35,
      'serv-badrate': 55, 'serv-chat': 45,
    },
    { minOrders: 30 },
    PDD_SHIP_INDICATORS,
  ),
};

/** 平台评分维度：拼多多含发货服务分四维，其余平台三维 */
export const dimsOfPlat = (p: AuditPlat): AuditDim[] => (p === '拼多多' ? ['商品', '物流', '发货', '服务'] : ['商品', '物流', '服务']);

/** 维度色点（沿用体验分三维趋势色）：权重表维度列/门槛归属标/计算说明共用 */
export const DIM_COLOR: Record<AuditDim, string> = { 商品: '#00b42a', 物流: '#ff7d00', 发货: '#4f7cff', 服务: '#f53f3f' };

/* 指标全集（含拼多多发货服务分四项）：旧存档若含已摘除指标（如「咨询订单售后转化·质量」）即口径过期，整份回退预设，避免维度内合计出现缺口 */
const KNOWN_IND_KEYS = new Set(Object.values(PLATFORM_PRESETS).flatMap((pw) => pw.indicators.map((i) => i.key)));
export const hasRetiredInd = (w: Pick<AuditWeights, 'indicators'>): boolean => w.indicators.some((i) => !KNOWN_IND_KEYS.has(i.key));

/* ---------- 出分门槛按平台读写（权重页门槛卡与指标配置页全局门槛带共用同一存档） ----------
   门槛全局单份（平台级、全维度共用），存档键 funion:auditWeights:<plat> 的 .gate；
   旧档迁移：.gate 缺省时取旧按维 .gates 的首维（商品）归一，再缺省回退旧全局字段，均无则平台预设 */
export const auditWeightsKeyOf = (p: AuditPlat, scope: AuditScope = 'product'): string =>
  scope === 'series' ? `funion:auditWeights:series:${p}` : p === '淘宝' ? 'funion:auditWeights' : `funion:auditWeights:${p}`;
const GATE_DIMS: AuditDim[] = ['商品', '物流', '发货', '服务'];
interface StoredGateShape { gate?: Partial<AuditGate>; gates?: Partial<Record<AuditDim, Partial<AuditGate>>>; cycleDays?: number; minOrders?: number; minReviews?: number; minChats?: number; indicators?: unknown; }
export const loadAuditGate = (p: AuditPlat, scope: AuditScope = 'product'): AuditGate => {
  const base = structuredClone(PLATFORM_PRESETS[p].gate);
  let parsed: StoredGateShape | null = null;
  try {
    const raw = localStorage.getItem(auditWeightsKeyOf(p, scope));
    if (raw) parsed = JSON.parse(raw) as StoredGateShape;
  } catch { /* 损坏回退预设 */ }
  if (!parsed) return base;
  const legacy: AuditGate = {
    cycleDays: parsed.cycleDays ?? base.cycleDays,
    minOrders: parsed.minOrders ?? base.minOrders,
    minReviews: parsed.minReviews ?? base.minReviews,
    minChats: parsed.minChats ?? base.minChats,
  };
  if (parsed.gate) return { ...legacy, ...parsed.gate };
  const oldDim = GATE_DIMS.map((d) => parsed.gates?.[d]).find((g) => g);
  return oldDim ? { ...legacy, ...oldDim } : legacy;
};
/* 全局门槛落盘：保留存档其余字段（dims/indicators），清除旧按维 gates；无有效存档以平台预设打底，避免权重页读取缺 indicators 报错 */
export const saveAuditGate = (p: AuditPlat, gate: AuditGate, scope: AuditScope = 'product'): void => {
  let obj: AuditWeights;
  try {
    const raw = localStorage.getItem(auditWeightsKeyOf(p, scope));
    const parsed = raw ? (JSON.parse(raw) as AuditWeights) : null;
    obj = parsed && Array.isArray(parsed.indicators) ? parsed : structuredClone(PLATFORM_PRESETS[p]);
  } catch { obj = structuredClone(PLATFORM_PRESETS[p]); }
  obj.gate = { ...gate };
  delete (obj as AuditWeights & StoredGateShape).gates;
  localStorage.setItem(auditWeightsKeyOf(p, scope), JSON.stringify(obj));
};

/* ---------- 系列编码分·平台权重层（高于维度权重一级）：系列总分 = Σ 平台权重 × 平台分 ----------
   平台分复用各平台「维度权重 × 维度分」口径；不出分平台（无数据/未过出分门槛）权重平均分配给其他出分平台，全平台不出分则系列不出分。 */
export const SERIES_PLAT_WEIGHTS_KEY = 'funion:auditWeights:series:platforms';
export const DEFAULT_SERIES_PLAT_WEIGHTS: Record<AuditPlat, number> = { 淘宝: 20, 抖音: 20, 视频号: 20, 快手: 20, 拼多多: 20 };
export const loadSeriesPlatWeights = (): Record<AuditPlat, number> => {
  const base = { ...DEFAULT_SERIES_PLAT_WEIGHTS };
  try {
    const raw = localStorage.getItem(SERIES_PLAT_WEIGHTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<AuditPlat, number>>;
      for (const p of AUDIT_PLATS) {
        const v = parsed[p];
        if (typeof v === 'number' && Number.isFinite(v)) base[p] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
  } catch { /* 损坏回退预设 */ }
  return base;
};
export const saveSeriesPlatWeights = (w: Record<AuditPlat, number>): void => {
  localStorage.setItem(SERIES_PLAT_WEIGHTS_KEY, JSON.stringify(w));
};
export interface SeriesPlatEntry { plat: AuditPlat; /** null = 不出分 */ score: number | null }
export const aggregateSeriesScore = (
  weights: Record<AuditPlat, number>,
  entries: SeriesPlatEntry[],
): { total: number | null; effective: Record<AuditPlat, number>; share: number } => {
  const effective = Object.fromEntries(AUDIT_PLATS.map((p) => [p, 0])) as Record<AuditPlat, number>;
  const scoring = entries.filter((e) => e.score != null);
  if (!scoring.length) return { total: null, effective, share: 0 };
  const nonSum = entries.filter((e) => e.score == null).reduce((a, e) => a + (weights[e.plat] ?? 0), 0);
  const share = nonSum / scoring.length;
  let acc = 0;
  for (const e of scoring) {
    effective[e.plat] = (weights[e.plat] ?? 0) + share;
    acc += effective[e.plat] * (e.score as number);
  }
  return { total: Math.round((acc / 100) * 10) / 10, effective, share };
};

/* ---------- 对标平台指标提示（分平台文案） ----------
   同一内部指标在不同平台对标的官方考核项名称/口径不一致，故按平台各存一份提示文案。
   依据各平台体验分考核机制调研（见 PLATFORM_RULES 与文末来源）：
   · 淘宝 店铺真实体验分＝宝贝质量（首次品退率、商品差评率）＋物流速度（48h揽收及时率、到货时长、物流异常率、物流差评率）＋服务保障（旺旺3分钟人工响应率、旺旺满意度、退款处理时长、平台求助率）
   · 抖音 商家体验分＝商品体验（商品综合评分、CCR综合负向反馈率品质标签、质量退货率）＋物流体验（揽收及时率、订单配送时长、物流品退率、异常订单率）＋服务体验（投诉率、纠纷商责率、IM三分钟回复率、仅退款/退货退款自主完结时长、IM不满意率）
   · 视频号（微信小店）店铺体验分＝5分制，服务体验（占比高）＋商品体验（近90天品质退款率、商品差评率）＋物流体验（近90天及时发货率、物流服务好评率）
   · 快手 店铺体验分＝商品体验（商品质量差评率、品质退款率）＋物流体验（揽收及时率、配送时长、物流差评率）＋服务体验（IM三分钟回复率、IM不满意率、不服务率、平台求助率、纠纷退款率）
   · 拼多多 消费者服务体验分＝0-5分，商品体验（商品差评率、品质退款率）＋物流体验（物流差评率、物流异常率）＋发货服务（发货及揽收时效、虚假发货率、物流异常率）＋售后体验（退款处理时长、自主完结时长）＋纠纷体验（平台介入率、纠纷商责率）
   未在表内的指标（如拼多多发货服务分四项，仅存在于拼多多）回退到指标自带 platform 文案。 */
export const PLATFORM_INDICATOR_HINTS: Record<string, Partial<Record<AuditPlat, string>>> = {
  'prod-badrate': {
    淘宝: '宝贝质量·商品差评率',
    抖音: '商品体验·综合负向反馈率（CCR 品质标签）／商品差评率',
    视频号: '商品体验·商品差评率（近90天）',
    快手: '商品体验·商品质量差评率',
    拼多多: '商品体验·商品差评率',
  },
  'prod-prerefund': {
    淘宝: '宝贝质量·首次品退率',
    抖音: '商品体验·质量退货率',
    视频号: '商品体验·品质退款率（近90天）',
    快手: '商品体验·商品品质退款率',
    拼多多: '商品体验·品质退款率',
  },
  'prod-chatq': {
    淘宝: '宝贝质量·商品差评率／首次品退率 三源验证（评价/会话/售后原因）',
    抖音: '商品体验·CCR 品质标签（负向反馈）三源验证（评价/会话/售后原因）',
    视频号: '商品体验·品质退款／差评 三源验证（评价/会话/售后原因）',
    快手: '商品体验·商品质量差评率／品质退款率 三源验证（评价/会话/售后原因）',
    拼多多: '商品体验·品质退款率／商品差评率 三源验证（评价/会话/售后原因）',
  },
  'logi-badrate': {
    淘宝: '物流速度·物流差评率',
    抖音: '物流体验·物流差评／异常订单率',
    视频号: '物流体验·物流服务好评率（反向）',
    快手: '物流体验·物流差评率',
    拼多多: '物流体验·物流差评率',
  },
  'logi-chat': {
    淘宝: '物流速度·物流异常率／到货时长 的会话侧验证',
    抖音: '物流体验·异常订单率／配送时长 的会话侧验证',
    视频号: '物流体验·及时发货／物流好评 的会话侧验证',
    快手: '物流体验·揽收及时率／配送时长 的会话侧验证',
    拼多多: '物流体验·物流异常率 的会话侧验证',
  },
  'logi-postrefund': {
    淘宝: '物流速度·到货时长超期／物流品退',
    抖音: '物流体验·物流品退率／订单配送时长',
    视频号: '物流体验·及时发货率（超期退款）',
    快手: '物流体验·配送时长超期退款',
    拼多多: '物流体验·物流品退率',
  },
  'serv-badrate': {
    淘宝: '服务保障·旺旺满意度（反向）',
    抖音: '服务体验·IM 不满意率',
    视频号: '服务体验·服务差评率',
    快手: '服务体验·IM 不满意率',
    拼多多: '售后体验·服务差评率',
  },
  'serv-chat': {
    淘宝: '服务保障·旺旺3分钟人工响应率',
    抖音: '服务体验·IM 三分钟回复率',
    视频号: '服务体验·客服响应／满意率',
    快手: '服务体验·IM 三分钟回复率／不服务率',
    拼多多: '售后体验·客服响应率',
  },
  'prod-after': {
    淘宝: '服务保障·纠纷商责率／售后自主完结时长（不含发货后退款）',
    抖音: '服务体验·纠纷商责率／售后自主完结时长（不含发货后退款）',
    视频号: '服务体验·纠纷商责率／售后自主完结时长（不含发货后退款）',
    快手: '服务体验·纠纷商责率／售后自主完结时长（不含发货后退款）',
    拼多多: '售后体验·售后自主完结时长、纠纷体验·平台介入率（不含发货后退款）',
  },
};

/** 取某指标在当前平台下的对标提示文案；无分平台文案时回退指标自带 platform 字段 */
export const platformHintOf = (ind: AuditIndicator, plat: AuditPlat): string =>
  PLATFORM_INDICATOR_HINTS[ind.key]?.[plat] ?? ind.platform;

/* 口径拆分（2026-11-16）：售后单率与发货后退款率分子互斥——
   售后单 ＝ 发货后退款单 ＋ 非退款类售后（换货/补发等）；售后单率仅计非退款类售后，
   发货后退款按质量/物流/服务归因互斥拆入三个发货后退款率指标，四者分子互不重叠 */

/** 展示口径字段（name/caliber/platform/src/dim）以代码为准：读取存档配置后按现行预设回盖，防止旧存档残留旧口径文案或旧维度归属 */
export const syncIndMeta = (inds: AuditIndicator[], refInds: AuditIndicator[]) => {
  for (const ind of inds) {
    const r = refInds.find((x) => x.key === ind.key);
    if (r) { ind.name = r.name; ind.caliber = r.caliber; ind.platform = r.platform; ind.src = r.src; ind.dim = r.dim; }
  }
};

/** 实际值 → 0-100 得分：≤满分线=100，≥零分线=0，区间线性 */
export const scoreOf = (v: number, fullLine: number, zeroLine: number): number => {
  if (v <= fullLine) return 100;
  if (v >= zeroLine) return 0;
  return Math.round((1 - (v - fullLine) / (zeroLine - fullLine)) * 100);
};

/** 维度分：指标得分 × 指标权重（按维度内指标归一） */
export const dimScoreOf = (w: AuditWeights, dim: AuditDim, metrics: Record<string, number>): number | null => {
  let acc = 0;
  let total = 0;
  for (const ind of w.indicators) {
    if (ind.dim !== dim) continue;
    const v = metrics[ind.key];
    if (v == null) continue;
    acc += scoreOf(v, ind.fullLine, ind.zeroLine) * ind.weight;
    total += ind.weight;
  }
  return total ? Math.round((acc / total) * 10) / 10 : null;
};

/** 总分 = 各维度分 × 总分权重 / 100（维度取权重配置实际持有的键，零权重/无指标维度自动跳过） */
export const totalScoreOf = (w: AuditWeights, metrics: Record<string, number>): number | null => {
  let acc = 0;
  let total = 0;
  (Object.keys(w.dims) as AuditDim[]).forEach((dim) => {
    const d = dimScoreOf(w, dim, metrics);
    if (d == null) return;
    acc += d * w.dims[dim];
    total += w.dims[dim];
  });
  return total ? Math.round((acc / total) * 10) / 10 : null;
};

/** 档位：优秀 ≥85 / 良好 70-85 / 预警 60-70 / 风险 <60 */
export const gradeOf = (s: number): { name: string; color: string } => {
  if (s >= 85) return { name: '优秀', color: '#1f9d55' };
  if (s >= 70) return { name: '良好', color: '#4f7cff' };
  if (s >= 60) return { name: '预警', color: '#d46b08' };
  return { name: '风险', color: '#e5484d' };
};

/* ---------- 豁免机制 ---------- */

export const EXEMPT_TYPES = ['新品豁免', '新店豁免', '新链接豁免', '低样本豁免'] as const;
export type ExemptType = (typeof EXEMPT_TYPES)[number];

export const EXEMPT_MODES = ['免考核', '减权系数', '延迟考核'] as const;
export type ExemptMode = (typeof EXEMPT_MODES)[number];

export interface ExemptMetricDef {
  key: string;
  /** 条件全称（豁免条件语句） */
  label: string;
  /** 简称（规则名称） */
  short: string;
  unit: string;
  def: number;
}
/* 条件指标按类型枚举：配置式条件 = 指标 + 比较符 + 阈值，不再手填文字 */
export const EXEMPT_METRICS: Record<ExemptType, ExemptMetricDef[]> = {
  新品豁免: [{ key: 'shelfDays', label: '商品首次上架', short: '首次上架', unit: '天', def: 15 }],
  新店豁免: [{ key: 'openDays', label: '店铺开店时间', short: '开店时间', unit: '天', def: 90 }],
  新链接豁免: [
    { key: 'linkDays', label: '链接创建', short: '链接创建', unit: '天', def: 7 },
    { key: 'linkOrders', label: '累计订单', short: '累计订单', unit: '笔', def: 10 },
  ],
  低样本豁免: [{ key: 'cycleOrders', label: '考核周期内有效支付订单', short: '周期订单', unit: '笔', def: 30 }],
};
export const METRIC_BY_KEY: Record<string, ExemptMetricDef> = Object.values(EXEMPT_METRICS)
  .flat()
  .reduce((acc, m) => ({ ...acc, [m.key]: m }), {} as Record<string, ExemptMetricDef>);

export const EXEMPT_OPS = ['≤', '<', '≥', '>'] as const;
export type ExemptOp = (typeof EXEMPT_OPS)[number];

export interface ExemptCond {
  metric: string;
  op: ExemptOp;
  value: number;
}
export const defaultCondOf = (m: ExemptMetricDef): ExemptCond => ({ metric: m.key, op: '≤', value: m.def });
export const defaultCondsOf = (t: ExemptType): ExemptCond[] => EXEMPT_METRICS[t].slice(0, 1).map(defaultCondOf);
/* 配置生成文案：规则名称取简称+阈值，豁免条件取指标全称+比较符+阈值，多条件以「或」连接 */
export const exemptCondText = (conds: ExemptCond[]): string =>
  conds
    .map((c) => {
      const d = METRIC_BY_KEY[c.metric];
      if (!d) return '';
      return `${d.label} ${c.op} ${c.value} ${d.unit}`;
    })
    .filter(Boolean)
    .join(' 或 ');
export const exemptNameText = (conds: ExemptCond[]): string =>
  conds
    .map((c) => {
      const d = METRIC_BY_KEY[c.metric];
      if (!d) return '';
      return `${d.short}${c.op === '≥' || c.op === '>' ? '超过' : '不足'}${c.value}${d.unit}`;
    })
    .filter(Boolean)
    .join('或');

export interface ExemptRule {
  id: string;
  type: ExemptType;
  /** 适用平台：商品/店铺维度规则按平台独立配置（各平台豁免标准不一致）；缺省＝全平台通用（系列编码/商品编码维度预留，不区分平台） */
  plat?: AuditPlat;
  name: string;
  /** 豁免条件描述（按 conds 配置生成） */
  cond: string;
  /** 配置式豁免条件：指标 + 比较符 + 阈值（多条件为「或」关系） */
  conds: ExemptCond[];
  mode: ExemptMode;
  /** 减权系数(0-1) 或 延迟天数；免考核不生效 */
  value: number;
  enabled: boolean;
  updatedAt: string;
}

/* 默认规则按平台挂接：同类型每平台各一条、阈值独立（各平台豁免标准不一致）；编码维度规则不区分平台，暂不预设 */
export const DEFAULT_EXEMPTS: ExemptRule[] = [
  { id: 'ex1', type: '新品豁免', plat: '淘宝', name: '首次上架不足15天', cond: '商品首次上架 ≤ 15 天', conds: [{ metric: 'shelfDays', op: '≤', value: 15 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-12 09:00:00' },
  { id: 'ex1b', type: '新品豁免', plat: '抖音', name: '首次上架不足14天', cond: '商品首次上架 ≤ 14 天', conds: [{ metric: 'shelfDays', op: '≤', value: 14 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-12 09:00:00' },
  { id: 'ex2', type: '新链接豁免', plat: '淘宝', name: '链接创建不足7天或累计订单不足10笔', cond: '链接创建 ≤ 7 天 或 累计订单 < 10 笔', conds: [{ metric: 'linkDays', op: '≤', value: 7 }, { metric: 'linkOrders', op: '<', value: 10 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-12 09:00:00' },
  { id: 'ex2b', type: '新链接豁免', plat: '抖音', name: '链接创建不足5天或累计订单不足15笔', cond: '链接创建 ≤ 5 天 或 累计订单 < 15 笔', conds: [{ metric: 'linkDays', op: '≤', value: 5 }, { metric: 'linkOrders', op: '<', value: 15 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-12 09:00:00' },
  { id: 'ex3', type: '低样本豁免', plat: '淘宝', name: '周期订单不足30笔', cond: '考核周期内有效支付订单 < 30 笔', conds: [{ metric: 'cycleOrders', op: '<', value: 30 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-12 09:00:00' },
  { id: 'ex3b', type: '低样本豁免', plat: '快手', name: '周期订单不足20笔', cond: '考核周期内有效支付订单 < 20 笔', conds: [{ metric: 'cycleOrders', op: '<', value: 20 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-12 09:00:00' },
  { id: 'ex3c', type: '低样本豁免', plat: '拼多多', name: '周期订单不足25笔', cond: '考核周期内有效支付订单 < 25 笔', conds: [{ metric: 'cycleOrders', op: '<', value: 25 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-12 09:00:00' },
  { id: 'ex5', type: '新店豁免', plat: '淘宝', name: '开店时间不足90天', cond: '店铺开店时间 ≤ 90 天', conds: [{ metric: 'openDays', op: '≤', value: 90 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-14 09:00:00' },
  { id: 'ex5b', type: '新店豁免', plat: '视频号', name: '开店时间不足60天', cond: '店铺开店时间 ≤ 60 天', conds: [{ metric: 'openDays', op: '≤', value: 60 }], mode: '免考核', value: 0, enabled: true, updatedAt: '2026-10-14 09:00:00' },
];

/* ---------- 示例商品（计算说明页） ---------- */

export interface AuditSample {
  name: string;
  meta: string;
  orders: number;
  /** 指标 key → 实际值（%） */
  metrics: Record<string, number>;
  /** 雷达图行业基准（对应 AXIS 顺序，0-100 得分） */
  baseline: number[];
}

export const AUDIT_SAMPLE: AuditSample = {
  name: 'Nike Sock durk 男子运动鞋',
  meta: '淘宝 · 近30天 · 订单 214 笔 · 评价 96 条 · 咨询会话 186 轮',
  orders: 214,
  metrics: {
    'prod-badrate': 3.6,
    /* 口径拆分（2026-11-16）：原 5.6 为全量售后口径，扣除三项归因发货后退款 1.2+1.4+1.2，非退款类售后口径为 1.8；指标树定稿后挂商品维「商品售后率」 */
    'prod-after': 1.8,
    'prod-prerefund': 1.2,
    'prod-chatq': 4.8,
    'logi-badrate': 1.0,
    'logi-chat': 2.7,
    'logi-postrefund': 1.4,
    'serv-badrate': 3.1,
    'serv-chat': 3.2,
  },
  baseline: [60, 65, 62, 70, 68, 70],
};

/* ---------- 平台规则依据（调研结论，展示于计算说明页） ---------- */

export interface PlatformRule {
  platform: string;
  system: string;
  dims: string;
  cycle: string;
  audit: string;
  source: string;
}

export const PLATFORM_RULES: PlatformRule[] = [
  {
    platform: '淘宝',
    system: '店铺真实体验分（2025）',
    dims: '宝贝质量（首次品退率、商品差评率）＋ 物流速度（48h揽收及时率、到货时长、物流异常率、物流差评率）＋ 服务保障（旺旺3分钟人工响应率、旺旺满意度、退款处理时长、平台求助率），三维加权＋附加分',
    cycle: '近30天滚动（部分类目近90天）每日更新；近30天有效支付订单 ≥ 30 才出分；客服会话 ≥ 100 轮、评价 ≥ 30 笔纳入单项计算',
    audit: '刷单/虚构交易等 → 剔除异常数据、暂停评分展示、延长账期、提高保证金、追缴违约金或关店',
    source: '淘宝规则中心《店铺真实体验分规范》',
  },
  {
    platform: '抖音',
    system: '商家体验分',
    dims: '商品体验（商品基础分＋综合负向反馈率CCR品质标签）＋ 物流体验（揽收及时率、订单配送时长、物流品退率）＋ 服务体验（投诉率、纠纷商责率、IM三分钟回复率、仅退款/退货退款自主完结时长、IM不满意率）',
    cycle: '近90天滚动，按行业排名计算，近期数据加权更高；权重比例按行业动态调整、官方未公开固定值',
    audit: '负向反馈（CCR）按标签判责到商品品质/物流/服务；行业排名决定资源位与流量倾斜',
    source: '抖音电商学习中心《商家体验分规范》',
  },
  {
    platform: '拼多多',
    system: '消费者服务体验分',
    dims: '商品体验 ＋ 物流体验 ＋ 发货服务（发货及揽收时效：16点前订单当日24点前发货并揽收；虚假发货率；物流轨迹超24小时未更新的物流异常率）＋ 售后体验 ＋ 纠纷体验（多维构成，按行业排名出分）',
    cycle: '滚动周期按行业排名计算，官方未公开固定权重与统一文档',
    audit: '平台介入/纠纷按商责判定，纳入体验分并影响活动门槛与资源位',
    source: '拼多多商家后台 · 数据中心 · 消费者服务体验分',
  },
];
