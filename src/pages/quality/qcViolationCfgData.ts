/* ---------- 品控-线上 · 店铺违规稽查配置 数据模块 ----------
   违规类型 × 处理结果 部门配置：类型沿用违规监控 10 大类、处理结果沿用 7 档处置；
   类型责任部门多选（左卡⋮编辑，名称不可改）；处理结果责任部门与大类一致不可改，另设关注部门（多选，编辑弹窗维护）；
   命中数由 QC_VIOLATIONS 实时聚合，与违规监控列表同口径；配置本地持久化（localStorage）。 ---------- */
import { QC_VIOLATIONS, VIO_SEVERITY, VIO_TYPES } from './qcViolationData';

/** 违规类型口径说明（左栏卡摘要） */
export const VIO_TYPE_DESC: Record<string, string> = {
  发货物流违规: '未按承诺时效发货、虚假/欺诈发货、物流轨迹异常、缺货未履约等。',
  商品品质与描述不符: '质量问题、货不对板、材质/效果虚假、抽检不合格、假冒商品等。',
  侵权与知识产权: '盗用图片/商标/专利/著作权、蹭品牌词、仿冒名人等。',
  虚假交易与信誉: '刷单炒信、异常订单、虚假销量评价等。',
  违禁与禁售信息: '发布违禁品、危险化学品等平台禁售信息。',
  滥发信息: '重复铺货、规避平台规则、混淆信息、错误描述等。',
  资质合规: '营业执照异常、执照注吊销、信息未更新、资质缺失等。',
  营业执照异常: '法人变更未备案、关联主体历史违规风险。',
  客服违规: '辱骂买家、超时不回复、引导站外交易、骚扰威胁等。',
  扰乱市场秩序: '违背承诺、不正当获取平台资源、价格/销量异常操作等。',
};

/** 处理结果档位口径说明（右栏结果卡提示语） */
export const VIO_RES_DESC: Record<string, string> = {
  '封店/清退': '最重档：店铺清退封店、主体退出经营，需主体级申诉与整改。',
  '店铺限制/冻结': '限制营销活动/提现/主体变更或冻结店铺货款等，需限期解除。',
  店铺降权: '搜索与活动资源降权，影响自然流量与活动报名。',
  商品处置: '商品下架/冻结/封禁/每日限单等，需链接级整改。',
  违规扣分: '平台违规扣分，累计达阈值将触发店铺限制。',
  '罚款/违约金': '扣罚违约金或罚款，需核对金额并申诉。',
  '警告/公示': '首次警告或公示，无扣分罚款，需防范再犯。',
};

/** 各违规类型命中数（全量违规记录聚合，与违规监控列表同源） */
export const vioTypeHits: Record<string, number> = (() => {
  const m: Record<string, number> = {};
  for (const t of VIO_TYPES) m[t] = 0;
  for (const r of QC_VIOLATIONS) m[r.type] = (m[r.type] ?? 0) + 1;
  return m;
})();

/** 某违规类型下某处理结果档位的命中数 */
export const vioResHits = (type: string, severity: string): number =>
  QC_VIOLATIONS.filter((r) => r.type === type && r.severity === severity).length;

/* ---------- 配置模型：类型责任部门（多选）＋各处理结果关注部门（多选；责任部门恒与类型一致） ---------- */
export interface VioResCfg {
  watch: string[];
  on: boolean;
}
export interface VioTypeCfg {
  depts: string[];
  res: Record<string, VioResCfg>;
}
export type VioCfgMap = Record<string, VioTypeCfg>;

const CFG_KEY = 'funion:vioDeptCfg';

const emptyType = (): VioTypeCfg => ({
  depts: [],
  res: Object.fromEntries(VIO_SEVERITY.map((s) => [s, { watch: [], on: true }])),
});

/** 初始配置种子：8 类已配责任部门，资质合规/扰乱市场秩序待配置；个别处理结果设关注部门以演示 */
const seed = (): VioCfgMap => {
  const m: VioCfgMap = Object.fromEntries(VIO_TYPES.map((t) => [t, emptyType()]));
  m['发货物流违规']!.depts = ['仓库', '快递'];
  m['发货物流违规']!.res['店铺限制/冻结']!.watch = ['运营'];
  m['商品品质与描述不符']!.depts = ['品质'];
  m['商品品质与描述不符']!.res['罚款/违约金']!.watch = ['运营'];
  m['侵权与知识产权']!.depts = ['运营'];
  m['虚假交易与信誉']!.depts = ['运营'];
  m['违禁与禁售信息']!.depts = ['品质', '运营'];
  m['滥发信息']!.depts = ['运营'];
  m['营业执照异常']!.depts = ['运营'];
  m['客服违规']!.depts = ['客服'];
  return m;
};

/** 读取配置：本地存档按类型/档位合并进种子骨架，缺失或损坏回退种子 */
export const loadVioCfg = (): VioCfgMap => {
  const base = seed();
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Record<string, { depts?: unknown; res?: Record<string, { watch?: unknown; dept?: unknown; on?: unknown }> }>;
    for (const t of VIO_TYPES) {
      const s = saved[t];
      if (!s) continue;
      base[t]!.depts = Array.isArray(s.depts) ? s.depts.filter((d): d is string => typeof d === 'string') : [];
      for (const sev of VIO_SEVERITY) {
        const r = s.res?.[sev];
        if (!r) continue;
        /* 旧存档的单独指定 dept 迁移为关注部门 */
        const watch = Array.isArray(r.watch) ? r.watch.filter((d): d is string => typeof d === 'string') : typeof r.dept === 'string' ? [r.dept] : [];
        base[t]!.res[sev] = { watch, on: r.on !== false };
      }
    }
  } catch {
    /* 本地数据损坏时回退种子 */
  }
  return base;
};

export const saveVioCfg = (cfg: VioCfgMap) => {
  try {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  } catch {
    /* 存储不可用时忽略 */
  }
};

/** 已配置＝类型责任部门已设，或任一处理结果设了关注部门 */
export const vioTypeConfigured = (c: VioTypeCfg): boolean =>
  c.depts.length > 0 || VIO_SEVERITY.some((s) => (c.res[s]?.watch.length ?? 0) > 0);