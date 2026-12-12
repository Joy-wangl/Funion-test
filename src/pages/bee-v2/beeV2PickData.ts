/* 蜜蜂投流v2 · 投流推荐数据层：候选池联动运营中心·上品推荐（REC_ROWS 只读复用），
   叠加商品画像（卖点/客户画像）与店铺人群画像，五维推荐值引擎判断是否适合投流。
   推荐值 = 毛利空间30 + 选品推荐分25 + 售后健康20 + 热点窗口15 + 人群匹配10（满分100）；
   ≥75 推荐投流 / 55–74 谨慎投流 / <55 不建议投流。热点开关实时重算。 */
import { computed } from 'vue';
import { REC_ROWS, REC_ASOF, recReasons, type RecRow, type RecReason } from '../ops-center/recommendData';
import { beeState, TODAY, type BeeTopic, type ConvLink } from './beeV2Data';

export { REC_ASOF, recReasons };
export type { RecRow, RecReason };

export const AGE_BANDS = ['18–24', '25–34', '35–44', '45–54', '55+'];

/* ---------- 商品画像（卖点 / 客户画像 / 建议投放店铺；演示种子，来源标注运营中心选品池） ---------- */
export interface PickProfile {
  shortName: string;
  /** 公司类目口径（对齐蜜蜂投流类目） */
  cat: string;
  /** 热点匹配类目（空＝无热点属性） */
  hotCat: string;
  /** 建议投放店铺（公司店铺，按人群契合挑选） */
  store: string;
  price: number;
  cost: number;
  /** 买家女性占比（%） */
  femalePct: number;
  /** 买家主力年龄段 */
  ageBand: string[];
  /** 买家集中地域 */
  regions: string[];
  interests: string[];
  /** 卖点 */
  points: string[];
  /** 客户画像一句话 */
  desc: string;
  /** 决策方式（年龄与信任比性别/地域更关键） */
  decide: string;
  /** 建议转化链路 */
  linkSug: ConvLink;
  /** 私域沉淀建议（仅企微私域链路） */
  privSug?: { rate: number; ltv: number };
  target: string;
  bidSug: number;
  budgetSug: number;
}

export const PICK_PROFILES: Record<string, PickProfile> = {
  r1: {
    shortName: '地暖排水软管', cat: '保暖防护', hotCat: '保暖防护', store: '首力茹愕小店',
    price: 39.9, cost: 18, femalePct: 38, ageBand: ['35–44', '45–54', '55+'], regions: ['华北', '东北'],
    interests: ['地暖维护', '家居维修', '五金工具'], points: ['耐高压防爆', '通用接口', '供暖季刚需'],
    desc: '北方地暖家庭与物业维修队，35–55 岁男性为主，供暖季前集中采购。',
    decide: '信任驱动 · 维修队口碑复购', linkSug: '小店商详',
    target: '商品成交', bidSug: 16, budgetSug: 500,
  },
  r2: {
    shortName: '竹牙签', cat: '家清劳保', hotCat: '家清劳保', store: '朋意绾羌百货店',
    price: 12.9, cost: 4.1, femalePct: 70, ageBand: ['25–34', '35–44'], regions: ['华东', '华南', '西南'],
    interests: ['餐饮耗材', '居家日用'], points: ['食品级竹材', '独立包装', '餐饮批发'],
    desc: '餐饮店主与家庭主妇，25–45 岁女性为主，复购型消耗品。',
    decide: '价格驱动 · 批发复购囤货', linkSug: '企微私域', privSug: { rate: 30, ltv: 45 },
    target: '商品点击', bidSug: 1.1, budgetSug: 200,
  },
  r3: {
    shortName: '窗户密封条', cat: '保暖防护', hotCat: '保暖防护', store: '朋意瑞鹤家居好物',
    price: 19.9, cost: 7.6, femalePct: 58, ageBand: ['25–34', '35–44', '45–54'], regions: ['华北', '东北', '华东'],
    interests: ['居家保暖', '门窗改造'], points: ['加宽挡风', '自粘免胶', '冬季应季'],
    desc: '北方临街住户与老旧小区家庭，25–45 岁，寒潮前搜索量激增。',
    decide: '信任驱动 · 效果对比种草', linkSug: '小店商详',
    target: '商品成交', bidSug: 15, budgetSug: 500,
  },
  r4: {
    shortName: '毛绒耳罩', cat: '保暖防护', hotCat: '保暖防护', store: '朋意瑞鹤家居好物',
    price: 29.9, cost: 12.6, femalePct: 74, ageBand: ['18–24', '25–34'], regions: ['华东', '华南', '华中'],
    interests: ['骑行通勤', '冬季穿搭'], points: ['加绒加厚', '防风保暖', '男女通用'],
    desc: '学生与骑行通勤族，18–34 岁女性为主，颜值与保暖并重。',
    decide: '内容驱动 · 颜值冲动消费', linkSug: '小店商详',
    target: '商品成交', bidSug: 14, budgetSug: 500,
  },
  r5: {
    shortName: '煲汤过滤袋', cat: '家清劳保', hotCat: '家清劳保', store: '朋意绾羌百货店',
    price: 15.9, cost: 4.4, femalePct: 76, ageBand: ['35–44', '45–54'], regions: ['华南', '华东', '西南'],
    interests: ['煲汤养生', '厨房耗材'], points: ['食品级无纺布', '耐高温', '卤料通用'],
    desc: '养生煲汤人群，35–55 岁女性为主，华南华东渗透率高。',
    decide: '价格驱动 · 养生复购囤货', linkSug: '企微私域', privSug: { rate: 35, ltv: 60 },
    target: '商品点击', bidSug: 1.2, budgetSug: 200,
  },
  r6: {
    shortName: '高弹松紧带', cat: '家清劳保', hotCat: '', store: '真子佑冯五金店',
    price: 9.9, cost: 6.7, femalePct: 52, ageBand: ['25–34', '35–44', '45–54'], regions: ['华南', '华北'],
    interests: ['服装辅料', '手工DIY'], points: ['高弹耐用', '规格齐全'],
    desc: '服装加工小作坊与手工爱好者，价格敏感，客单低。',
    decide: '价格驱动 · 规格比价采购', linkSug: '小店商详',
    target: '商品点击', bidSug: 1.0, budgetSug: 200,
  },
  r7: {
    shortName: '厨房置物架', cat: '家居收纳', hotCat: '', store: '朋意瑞鹤家居好物',
    price: 49.9, cost: 19.9, femalePct: 72, ageBand: ['25–34', '35–44'], regions: ['华东', '华南', '华中'],
    interests: ['厨房收纳', '租房改造'], points: ['免打孔', '多层承重', '台面整洁'],
    desc: '租房青年与小户型家庭，25–40 岁女性为主，内容种草转化。',
    decide: '内容驱动 · 租房改造种草', linkSug: '小店商详',
    target: '商品成交', bidSug: 13, budgetSug: 300,
  },
  r8: {
    shortName: '加厚垃圾袋', cat: '家清劳保', hotCat: '家清劳保', store: '朋意绾羌百货店',
    price: 13.9, cost: 10, femalePct: 74, ageBand: ['25–34', '35–44', '45–54'], regions: ['华东', '华南', '西南'],
    interests: ['居家日用', '囤货'], points: ['特厚防漏', '手提式', '大容量'],
    desc: '家庭主妇与囤货人群，全年龄女性，高频复购但毛利薄。',
    decide: '价格驱动 · 囤货高频复购', linkSug: '企微私域', privSug: { rate: 40, ltv: 30 },
    target: '商品点击', bidSug: 1.3, budgetSug: 200,
  },
  r9: {
    shortName: '法兰绒毛毯', cat: '保暖防护', hotCat: '保暖防护', store: '首力茹愕小店',
    price: 59.9, cost: 32.9, femalePct: 80, ageBand: ['18–24', '25–34', '35–44'], regions: ['华中', '华东', '华北'],
    interests: ['办公室午休', '家居软装'], points: ['加厚珊瑚绒', '可机洗', '多场景'],
    desc: '办公室白领与学生，18–35 岁女性为主，冬季礼品属性。',
    decide: '内容驱动 · 礼品场景种草', linkSug: '小店商详',
    target: '商品成交', bidSug: 18, budgetSug: 500,
  },
  r10: {
    shortName: '不锈钢衣架', cat: '家居收纳', hotCat: '', store: '朋意瑞鹤家居好物',
    price: 25.9, cost: 18.5, femalePct: 68, ageBand: ['25–34', '35–44', '45–54'], regions: ['华东', '华南'],
    interests: ['晾晒收纳', '居家日用'], points: ['防滑无痕', '不锈钢耐用'],
    desc: '家庭采购人群，25–50 岁，趋势走弱、换季需求平稳。',
    decide: '价格驱动 · 耐用品比价', linkSug: '小店商详',
    target: '商品点击', bidSug: 1.1, budgetSug: 200,
  },
};

export const marginOf = (p: PickProfile) => Math.round(((p.price - p.cost) / p.price) * 100) / 100;

/* ---------- 店铺人群画像（公司四店；演示种子） ---------- */
export interface StoreAudience {
  store: string;
  femalePct: number;
  /** 与 AGE_BANDS 对齐，合计 100 */
  agePct: number[];
  regions: string[];
  consume: string;
  activeHours: string;
  /** 复购率（%） */
  repurchase: number;
  /** 决策方式：年龄与信任比性别/地域更关键 */
  decide: string;
  decideDesc: string;
}

export const STORE_AUDIENCE: StoreAudience[] = [
  { store: '朋意瑞鹤家居好物', femalePct: 78, agePct: [8, 30, 34, 20, 8], regions: ['华东', '华南', '华中'], consume: '中等偏上 · 客单 ￥35–80', activeHours: '20:00–23:00', repurchase: 32, decide: '信任驱动', decideDesc: '熟人点赞与口碑背书主导转化，内容种草后复购，价格敏感度低，适合信任型素材。' },
  { store: '真子佑冯五金店', femalePct: 46, agePct: [6, 24, 36, 24, 10], regions: ['华北', '东北', '华东'], consume: '中等 · 客单 ￥20–60', activeHours: '19:00–22:00', repurchase: 26, decide: '价格驱动', decideDesc: '规格与价格比价主导决策，批发采购场景多，转化靠性价比与规格齐全。' },
  { store: '朋意绾羌百货店', femalePct: 66, agePct: [14, 34, 30, 16, 6], regions: ['华东', '华南', '西南'], consume: '大众 · 客单 ￥10–40', activeHours: '12:00–14:00 / 21:00–23:00', repurchase: 24, decide: '价格驱动', decideDesc: '比价敏感、囤货型复购，优惠与量贩装显著拉动转化，适合私域沉淀复购。' },
  { store: '首力茹愕小店', femalePct: 72, agePct: [10, 28, 32, 22, 8], regions: ['华中', '华东', '华北'], consume: '中等 · 客单 ￥25–70', activeHours: '20:00–24:00', repurchase: 28, decide: '信任驱动', decideDesc: '口碑与老客复购主导，店铺信任度高，适合沉淀私域做长期复购。' },
];

export const audienceOf = (store: string): StoreAudience => STORE_AUDIENCE.find((a) => a.store === store) ?? STORE_AUDIENCE[0];

/* ---------- 人群匹配：性别 40% + 年龄 30% + 地域 30% ---------- */
export interface PickMatch { genderFit: number; ageFit: number; regionFit: number; score: number }
export const matchOf = (p: PickProfile, a: StoreAudience): PickMatch => {
  const genderFit = 1 - Math.abs(p.femalePct - a.femalePct) / 100;
  const ageFit = AGE_BANDS.reduce((s, b, i) => (p.ageBand.includes(b) ? s + a.agePct[i] / 100 : s), 0);
  const hit = p.regions.filter((r) => a.regions.includes(r)).length;
  const regionFit = p.regions.length ? hit / p.regions.length : 0;
  return { genderFit, ageFit, regionFit, score: 0.4 * genderFit + 0.3 * ageFit + 0.3 * regionFit };
};

/* ---------- 热点窗口（推荐信号：启用且窗口内即命中，独立于停投保护开关） ---------- */
export const hotTopicOf = (p: PickProfile): BeeTopic | undefined => {
  if (!p.hotCat) return undefined;
  return beeState.topics.find((t) => t.enabled && TODAY >= t.windowStart && TODAY <= t.windowEnd && t.categories.includes(p.hotCat));
};

/* ---------- 五维推荐值引擎 ---------- */
export type PickTier = 'go' | 'careful' | 'no';
export const TIER_LABEL: Record<PickTier, string> = { go: '推荐投流', careful: '谨慎投流', no: '不建议投流' };
export const PICK_TIER_OPTS = ['全部档位', TIER_LABEL.go, TIER_LABEL.careful, TIER_LABEL.no];

export interface PickDim { name: string; weight: number; score: number; evidence: string }
export interface PickScore {
  dims: PickDim[];
  total: number;
  tier: PickTier;
  match: PickMatch;
  hot?: BeeTopic;
  margin: number;
  summary: string;
  advice: string;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${Math.round(n * 100)}%`;

export const scoreOf = (rec: RecRow): PickScore => {
  const p = PICK_PROFILES[rec.id];
  const a = audienceOf(p.store);
  const m = marginOf(p);
  const match = matchOf(p, a);
  const hot = hotTopicOf(p);

  const dims: PickDim[] = [
    {
      name: '毛利空间', weight: 30, score: r1(30 * clamp01((m - 0.2) / 0.5)),
      evidence: `毛利率 ${pct(m)}（售价 ￥${p.price} / 成本 ￥${p.cost}），20% 起算、70% 满分`,
    },
    {
      name: '选品推荐分', weight: 25, score: r1(rec.score * 25),
      evidence: `运营中心·上品推荐 ${(rec.score * 100).toFixed(1)} 分（${rec.basis} · 窗口销量 ${rec.windowSales.toLocaleString()}）`,
    },
    {
      name: '售后健康', weight: 20, score: r1(20 * clamp01(1 - rec.refund / 15)),
      evidence: `退款率 ${rec.refund}%，越低越健康，15% 为零分线`,
    },
    {
      name: '热点窗口', weight: 15, score: hot ? 15 : 0,
      evidence: hot ? `命中「${hot.name}」窗口（至 ${hot.windowEnd.slice(5)}）` : '未命中生效热点窗口',
    },
    {
      name: '人群匹配', weight: 10, score: r1(10 * match.score),
      evidence: `与「${p.store}」人群契合：性别 ${pct(match.genderFit)} · 年龄 ${pct(match.ageFit)} · 地域 ${pct(match.regionFit)}`,
    },
  ];
  const total = r1(dims.reduce((s, d) => s + d.score, 0));
  const tier: PickTier = total >= 75 ? 'go' : total >= 55 ? 'careful' : 'no';
  const weak = dims.filter((d) => d.score / d.weight < 0.4).map((d) => d.name);
  const advice = tier === 'go'
    ? `建议立即创建计划：优先「${p.target}」目标，出价 ￥${p.bidSug}，日预算 ￥${p.budgetSug}${hot ? '，热点窗口期内起量更快' : ''}。`
    : tier === 'careful'
      ? `可小预算试投：盯紧毛利ROI，达到保本线 ${(1 / m).toFixed(2)} 后再放量；${weak.length ? `短板在${weak.join('、')}。` : '建议观察 3 天再决策。'}`
      : `当前不建议投流：${weak.join('、')}得分偏低，建议先优化毛利结构或等待热点窗口。`;
  return {
    dims, total, tier, match, hot, margin: m, advice,
    summary: dims.map((d) => `${d.name} ${d.score.toFixed(1)}`).join(' + ') + ` = ${total.toFixed(1)}`,
  };
};

/* ---------- 候选池（推荐值降序；热点开关变化实时重算） ---------- */
export interface PickRow { rec: RecRow; profile: PickProfile; score: PickScore }
export const pickRows = computed<PickRow[]>(() =>
  REC_ROWS.map((rec) => ({ rec, profile: PICK_PROFILES[rec.id], score: scoreOf(rec) }))
    .sort((x, y) => y.score.total - x.score.total),
);

export const PICK_CAT_OPTS = ['全部类目', ...new Set(Object.values(PICK_PROFILES).map((p) => p.cat))];
export const PICK_STORE_OPTS = ['全部店铺', ...STORE_AUDIENCE.map((a) => a.store)];
export const PICK_HOT_OPTS = ['全部', '命中热点', '未命中'];
