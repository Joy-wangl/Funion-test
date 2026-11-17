/* ---------- 客服监控数据层（品控·线上·客服监控一级分组） ----------
   维度：一级公司（复用聚合接待三公司）→ 二级公司 → 三级公司 → 组别 → 客服；另有接待类型（居家/坐班）；
   口径：**单一数据源＝售后单池**（qcOnlineData 关联会话的售后单逐单实测聚合到客服：会话数/打标/逐日/平台/编码×类型×平台），
   时间窗＝证据窗 EVIDENCE_START~END（与售后数据列表默认查询区间同窗），故看板 KPI/趋势/排行与列表钻取计数逐一对账相等。 */
import { RC_AGENTS, RC_COMPANIES, type RcAgent } from '../reception/data';
import { AFTER_PLATFORMS, EVIDENCE_END, EVIDENCE_START, catOfSub, onlineAfterOrdersOf, onlineSeries, onlineSessionsOf } from './qcOnlineData';
import type { ChatSession } from './data';
import { QC_PROBLEM_TYPES, type DateRange } from './qcCenterData';

/* ---------- 公司三级（2026-11-11 定稿：原公司+片区两条件合并为「公司」一个条件，分一级/二级/三级） ---------- */
export const CS_C2_OF: Record<string, string[]> = {
  [RC_COMPANIES[0]]: ['华东公司', '华南公司'],
  [RC_COMPANIES[1]]: ['华北公司', '西南公司'],
  [RC_COMPANIES[2]]: ['华中公司', '东北公司'],
};
export const CS_C3_OF: Record<string, string[]> = {
  华东公司: ['杭州公司', '苏州公司'],
  华南公司: ['广州公司', '深圳公司'],
  华北公司: ['北京公司', '天津公司'],
  西南公司: ['成都公司', '重庆公司'],
  华中公司: ['武汉公司', '长沙公司'],
  东北公司: ['沈阳公司', '大连公司'],
};
export const CS_C2_ALL = Object.values(CS_C2_OF).flat();
export const CS_C3_ALL = Object.values(CS_C3_OF).flat();
/* 接待类型（2026-11-11 新增条件） */
export const CS_RTYPES = ['居家', '坐班'] as const;
export type CsRType = (typeof CS_RTYPES)[number];
export const CS_RTYPE_OPTIONS = ['全部', ...CS_RTYPES] as string[];

const hashOf = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return h;
};

/* 二级/三级公司与接待类型：逐客服确定性归属（三级恒在其一级公司的二级之下） */
export const csC3Of = (a: Pick<RcAgent, 'id' | 'company'>): string => {
  const c3s = (CS_C2_OF[a.company] ?? []).flatMap((c) => CS_C3_OF[c] ?? []);
  return c3s[hashOf(`${a.id}|c3`) % c3s.length] ?? c3s[0];
};
export const csC2OfC3 = (c3: string): string => Object.keys(CS_C3_OF).find((k) => (CS_C3_OF[k] ?? []).includes(c3)) ?? '';
export const csC1OfC2 = (c2: string): string => Object.keys(CS_C2_OF).find((k) => (CS_C2_OF[k] ?? []).includes(c2)) ?? '';
/** 公司节点层级：1=一级（聚合接待公司）/2=二级/3=三级 */
export const csCompanyLevel = (n: string): 1 | 2 | 3 => (RC_COMPANIES.includes(n) ? 1 : CS_C2_ALL.includes(n) ? 2 : 3);
export const csRTypeOf = (a: Pick<RcAgent, 'id'>): CsRType => CS_RTYPES[hashOf(`${a.id}|rt`) % CS_RTYPES.length];

/* ---------- 时间窗口：证据窗（与售后数据列表默认查询区间同窗，看板计数与列表钻取可对账） ---------- */
export const CS_DAYS: string[] = (() => {
  const out: string[] = [];
  const d = new Date(`${EVIDENCE_START}T00:00:00`);
  const end = new Date(`${EVIDENCE_END}T00:00:00`);
  const p = (n: number) => String(n).padStart(2, '0');
  while (d <= end) { out.push(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`); d.setDate(d.getDate() + 1); }
  return out;
})();
export const CS_DAY_LABELS: string[] = CS_DAYS.map((s) => s.slice(5).replace('-', '/'));
const DAY_IDX = new Map(CS_DAYS.map((d, i) => [d, i]));
/** 接待看板时间范围查询缺省值＝完整证据窗 */
export const CS_RANGE_FULL: DateRange = { start: CS_DAYS[0], end: CS_DAYS[CS_DAYS.length - 1] };

/* ---------- 客服行（窗口内累计口径，实测自售后单池） ---------- */
export interface CsAgentRow {
  agentId: number;
  name: string;
  company: string;
  group: string;
  /** 二级公司 */
  c2: string;
  /** 三级公司 */
  c3: string;
  /** 接待类型（居家 / 坐班） */
  rtype: CsRType;
  /** 售后接待会话数 */
  sessions: number;
  /** 已打标会话数 */
  tagged: number;
  /** 未打标会话数 */
  untagged: number;
  /** 客服打标率 %（0-100，一位小数） */
  rate: number;
  /** 逐日会话数（与 CS_DAY_LABELS 对齐） */
  daily: number[];
  /** 逐日已打标数（与 CS_DAY_LABELS 对齐） */
  dailyTagged: number[];
}

/* 逐客服实测聚合：joint = 编码 → 问题大类 → 平台 的打标次数（逐单累加，行/列/平台合计天然闭合） */
interface CsPlatStat { sessions: number; tagged: number; daily: number[]; dailyTagged: number[] }
interface CsStat {
  sessions: number;
  tagged: number;
  daily: number[];
  dailyTagged: number[];
  plats: Map<string, CsPlatStat>;
  joint: Map<string, Map<string, Map<string, number[]>>>;
  /* 大类 → 小类 → 平台 → 逐日打标次数（小类=csTag 本名，仅命中问题管理配置的小类计入；逐日支撑时间范围筛选） */
  subs: Map<string, Map<string, Map<string, number[]>>>;
}
const AGENT_OF_NAME = new Map(RC_AGENTS.map((a) => [a.name, a]));
const zeroDays = () => Array<number>(CS_DAYS.length).fill(0);
const newPlat = (): CsPlatStat => ({ sessions: 0, tagged: 0, daily: zeroDays(), dailyTagged: zeroDays() });
const newStat = (): CsStat => ({ sessions: 0, tagged: 0, daily: zeroDays(), dailyTagged: zeroDays(), plats: new Map(), joint: new Map(), subs: new Map() });

let statCache: Map<number, CsStat> | null = null;
const csStats = (): Map<number, CsStat> => {
  if (statCache) return statCache;
  const m = new Map<number, CsStat>();
  for (const s of onlineSeries()) {
    for (const o of onlineAfterOrdersOf(s)) {
      if (!o.sessionId || !o.agent) continue;
      const a = AGENT_OF_NAME.get(o.agent);
      const di = DAY_IDX.get(o.appliedAt.slice(0, 10));
      if (!a || di === undefined) continue;
      let st = m.get(a.id);
      if (!st) { st = newStat(); m.set(a.id, st); }
      const tagged = !!o.csTag;
      st.sessions += 1;
      st.daily[di] += 1;
      if (tagged) { st.tagged += 1; st.dailyTagged[di] += 1; }
      let ps = st.plats.get(o.platform);
      if (!ps) { ps = newPlat(); st.plats.set(o.platform, ps); }
      ps.sessions += 1;
      ps.daily[di] += 1;
      if (tagged) {
        ps.tagged += 1;
        ps.dailyTagged[di] += 1;
        const cat = catOfSub(o.csTag as string);
        const type = cat || o.ptype;
        let cm = st.joint.get(o.code);
        if (!cm) { cm = new Map(); st.joint.set(o.code, cm); }
        let pm = cm.get(type);
        if (!pm) { pm = new Map(); cm.set(type, pm); }
        let pa = pm.get(o.platform);
        if (!pa) { pa = zeroDays(); pm.set(o.platform, pa); }
        pa[di] += 1;
        if (cat) {
          let sm = st.subs.get(type);
          if (!sm) { sm = new Map(); st.subs.set(type, sm); }
          let spm = sm.get(o.csTag as string);
          if (!spm) { spm = new Map(); sm.set(o.csTag as string, spm); }
          let sa = spm.get(o.platform);
          if (!sa) { sa = zeroDays(); spm.set(o.platform, sa); }
          sa[di] += 1;
        }
      }
    }
  }
  statCache = m;
  return m;
};

/* 客服接待的会话本体（接待明细「查看会话」）：实测自售后单池该客服挂链的 sessionId，
   回各系列会话源取 ChatSession 本体（同售后列表查看会话同源），并附 sessionId → csTag 只读映射 */
const sessCache = new Map<string, { sessions: ChatSession[]; csTagMap: Record<string, string> }>();
export const csAgentSessions = (name: string): { sessions: ChatSession[]; csTagMap: Record<string, string> } => {
  const hit = sessCache.get(name);
  if (hit) return hit;
  const sessions: ChatSession[] = [];
  const csTagMap: Record<string, string> = {};
  const seen = new Set<string>();
  for (const s of onlineSeries()) {
    let pool: ChatSession[] | null = null;
    for (const o of onlineAfterOrdersOf(s)) {
      if (o.agent !== name || !o.sessionId || seen.has(o.sessionId)) continue;
      if (!pool) pool = onlineSessionsOf(s);
      const sess = pool.find((x) => x.id === o.sessionId);
      if (!sess) continue;
      seen.add(o.sessionId);
      sessions.push(sess);
      if (o.csTag) csTagMap[o.sessionId] = o.csTag;
    }
  }
  const out = { sessions, csTagMap };
  sessCache.set(name, out);
  return out;
};

/* 客服基础维表（公司/组别/接待类型与数据无关，一次构建） */
interface CsBase { agentId: number; name: string; company: string; group: string; c2: string; c3: string; rtype: CsRType }
const CS_BASES: CsBase[] = RC_AGENTS.map((a) => {
  const c3 = csC3Of(a);
  return { agentId: a.id, name: a.name, company: a.company, group: a.group, c2: csC2OfC3(c3), c3, rtype: csRTypeOf(a) };
});

/* ---------- 筛选口径 ---------- */
export interface CsFilter {
  /** 公司穿梭已选节点（一级/二级/三级名称，空=全部公司） */
  cos: string[];
  /** 客服姓名关键词（模糊匹配，空串=不限） */
  agent: string;
  plat: string;
  /** 接待类型 */
  rtype: string;
  /** 时间范围（页头日历区间，缺省=完整证据窗） */
  range: DateRange;
}
/* 占位文案＝未选择：页头行不挂标签，由默认文案承载条件含义；值不在选项列表内一律按「全部」口径 */
export const CS_PLAT_PH = '请选择平台';
export const CS_RTYPE_PH = '请选择接待类型';
export const CS_FILTER_ALL: CsFilter = { cos: [], agent: '', plat: CS_PLAT_PH, rtype: CS_RTYPE_PH, range: { ...CS_RANGE_FULL } };
export const CS_PLAT_OPTIONS = ['全部', ...AFTER_PLATFORMS] as string[];
export const csPlatIsAll = (p: string) => p === '全部' || !CS_PLAT_OPTIONS.includes(p);
export const csRtypeIsAll = (p: string) => p === '全部' || !CS_RTYPE_OPTIONS.includes(p);
export const csMatch = (r: CsBase, f: CsFilter) =>
  (!f.cos.length || f.cos.some((c) => r.company === c || r.c2 === c || r.c3 === c)) &&
  (csRtypeIsAll(f.rtype) || r.rtype === f.rtype) &&
  (!f.agent.trim() || r.name.includes(f.agent.trim()));
/* 时间范围 → 日索引窗 [i0, i1]；range 超出证据窗时夹到窗内，空窗（i0>i1）计数全 0 */
const dayWin = (f: CsFilter): [number, number] => {
  let i0 = CS_DAYS.findIndex((d) => d >= f.range.start);
  if (i0 < 0) i0 = CS_DAYS.length;
  let i1 = CS_DAYS.length - 1;
  while (i1 >= 0 && CS_DAYS[i1] > f.range.end) i1--;
  return [i0, i1];
};
const winSum = (arr: number[], i0: number, i1: number) => {
  let s = 0;
  for (let i = Math.max(0, i0); i <= Math.min(arr.length - 1, i1); i++) s += arr[i];
  return s;
};
/* 平台口径：实测自售后单平台字段（选定平台后取该客服该平台子集，KPI/趋势/排行/明细同口径，合计闭合） */
export const csRowsOf = (f: CsFilter): CsAgentRow[] => {
  const st = csStats();
  const [i0, i1] = dayWin(f);
  const out: CsAgentRow[] = [];
  for (const b of CS_BASES) {
    if (!csMatch(b, f)) continue;
    const s = st.get(b.agentId);
    const p = csPlatIsAll(f.plat) ? null : s?.plats.get(f.plat);
    const rawDaily = csPlatIsAll(f.plat) ? (s?.daily ?? zeroDays()) : (p?.daily ?? zeroDays());
    const rawTagged = csPlatIsAll(f.plat) ? (s?.dailyTagged ?? zeroDays()) : (p?.dailyTagged ?? zeroDays());
    /* 时间范围收敛：窗外日置 0，KPI/趋势/明细同窗口径 */
    const daily = rawDaily.map((v, i) => (i >= i0 && i <= i1 ? v : 0));
    const dailyTagged = rawTagged.map((v, i) => (i >= i0 && i <= i1 ? v : 0));
    const sessions = daily.reduce((x, y) => x + y, 0);
    const tagged = dailyTagged.reduce((x, y) => x + y, 0);
    out.push({
      ...b, sessions, tagged, untagged: sessions - tagged,
      rate: sessions ? Math.round((tagged / sessions) * 1000) / 10 : 0,
      daily, dailyTagged,
    });
  }
  return out;
};

export interface CsKpi {
  sessions: number;
  tagged: number;
  untagged: number;
  rate: number;
  /** 关联客服数：有已打标会话的客服人数 */
  taggedAgents: number;
  /** 关联客服数：有未打标会话的客服人数 */
  untaggedAgents: number;
}
export const csKpiOf = (rows: CsAgentRow[]): CsKpi => {
  const sessions = rows.reduce((x, r) => x + r.sessions, 0);
  const tagged = rows.reduce((x, r) => x + r.tagged, 0);
  return {
    sessions, tagged, untagged: sessions - tagged, rate: sessions ? Math.round((tagged / sessions) * 1000) / 10 : 0,
    taggedAgents: rows.filter((r) => r.tagged > 0).length,
    untaggedAgents: rows.filter((r) => r.untagged > 0).length,
  };
};

/* ---------- 趋势序列（售后接待趋势：会话总数 + 已打标 + 未打标 三序列） ---------- */
export const CS_TREND_COLORS: Record<string, string> = {
  售后接待会话数: '#4f7cff',
  已打标会话数: '#22b07d',
  未打标会话数: '#f0a02c',
};
/** 售后接待趋势：接待会话总数 / 已打标 / 未打标（已打标 + 未打标 = 总数） */
export const csRecvTrend = (f: CsFilter) => {
  const rows = csRowsOf(f);
  const total = CS_DAY_LABELS.map((_, i) => rows.reduce((x, r) => x + r.daily[i], 0));
  const tagged = CS_DAY_LABELS.map((_, i) => rows.reduce((x, r) => x + r.dailyTagged[i], 0));
  return [
    { type: '售后接待会话数', color: CS_TREND_COLORS['售后接待会话数'], points: total },
    { type: '已打标会话数', color: CS_TREND_COLORS['已打标会话数'], points: tagged },
    { type: '未打标会话数', color: CS_TREND_COLORS['未打标会话数'], points: total.map((t, i) => t - tagged[i]) },
  ];
};

/* ---------- 打标排行（看板：问题编码 TOP / 问题类型打标次数） ----------
   口径：实测自售后单池客服打标签逐单累加（编码 × 问题大类 × 平台），
   故类型排行合计 = 编码排行合计 = 筛选下已打标会话数，且与售后列表「客服标签」来源的钻取计数逐一对账相等。 */
const jointRows = (f: CsFilter) => {
  const st = csStats();
  return CS_BASES.filter((b) => csMatch(b, f)).map((b) => st.get(b.agentId)?.joint);
};
const platCount = (pm: Map<string, number[]>, plat: string, i0: number, i1: number) =>
  (csPlatIsAll(plat) ? [...pm.values()].reduce((x, a) => x + winSum(a, i0, i1), 0) : winSum(pm.get(plat) ?? [], i0, i1));

/* 编码名称按需回查系列编码池（仅 TOP 命中编码，找到即停） */
const codeNamesOf = (codes: string[]): Map<string, string> => {
  const want = new Set(codes);
  const out = new Map<string, string>();
  for (const s of onlineSeries()) {
    for (const c of s.codes) if (want.has(c.code) && !out.has(c.code)) out.set(c.code, c.name);
    if (out.size === want.size) break;
  }
  return out;
};

export interface CsCodeRankRow { code: string; name: string; count: number }
/** 问题编码排行：筛选下打标次数最多的商品编码 TOP N（名称回查系列编码池） */
export const csCodeRank = (f: CsFilter, top = 10): CsCodeRankRow[] => {
  const [i0, i1] = dayWin(f);
  const total = new Map<string, number>();
  for (const joint of jointRows(f)) {
    if (!joint) continue;
    for (const [code, tm] of joint) {
      for (const pm of tm.values()) {
        const v = platCount(pm, f.plat, i0, i1);
        if (v) total.set(code, (total.get(code) ?? 0) + v);
      }
    }
  }
  const list = [...total.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, top);
  const names = codeNamesOf(list.map(([c]) => c));
  return list.map(([code, count]) => ({ code, name: names.get(code) ?? '', count }));
};
export interface CsCodeTypePlat { pl: string; count: number }
export interface CsCodeTypeRow { type: string; count: number; plats: CsCodeTypePlat[] }
/** 编码排行展开：该编码下各问题类型客服打标次数（合计 = 该编码排行计数），plats 为类型内平台拆分（合计 = 类型计数；平台筛选态仅留所选平台） */
export const csCodeTypeRank = (f: CsFilter, code: string): CsCodeTypeRow[] => {
  const [i0, i1] = dayWin(f);
  const total = new Map<string, number>();
  const plats = new Map<string, Map<string, number>>();
  for (const joint of jointRows(f)) {
    const cm = joint?.get(code);
    if (!cm) continue;
    for (const [type, pm] of cm) {
      const v = platCount(pm, f.plat, i0, i1);
      if (!v) continue;
      total.set(type, (total.get(type) ?? 0) + v);
      const agg = plats.get(type) ?? new Map<string, number>();
      for (const [pl, arr] of pm) {
        const c = winSum(arr, i0, i1);
        if (c) agg.set(pl, (agg.get(pl) ?? 0) + c);
      }
      plats.set(type, agg);
    }
  }
  return [...total.entries()]
    .map(([k, v]) => ({
      type: k,
      count: v,
      plats: !csPlatIsAll(f.plat)
        ? [{ pl: f.plat, count: v }]
        : AFTER_PLATFORMS.filter((p) => (plats.get(k)?.get(p) ?? 0) > 0).map((p) => ({ pl: p, count: plats.get(k)?.get(p) ?? 0 })),
    }))
    .sort((a, b) => b.count - a.count || (a.type < b.type ? -1 : 1));
};
export interface CsTypeRankRow { type: string; count: number }
/** 客服标签数据（问题类型打标排行）：筛选下各问题类型打标次数（合计 = 已打标会话数；八大类恒在列） */
export const csTypeRank = (f: CsFilter): CsTypeRankRow[] => {
  const [i0, i1] = dayWin(f);
  const total = new Map<string, number>(QC_PROBLEM_TYPES.map((t) => [t, 0]));
  for (const joint of jointRows(f)) {
    if (!joint) continue;
    for (const tm of joint.values()) {
      for (const [type, pm] of tm) {
        const v = platCount(pm, f.plat, i0, i1);
        if (v) total.set(type, (total.get(type) ?? 0) + v);
      }
    }
  }
  return [...total.entries()].map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || (a.type < b.type ? -1 : 1));
};
const subRows = (f: CsFilter) => {
  const st = csStats();
  return CS_BASES.filter((b) => csMatch(b, f)).map((b) => st.get(b.agentId)?.subs);
};
export interface CsTypeSubRow { sub: string; count: number }
/** 客服标签数据下钻：该大类下各问题小类打标次数（合计 = 该大类排行计数） */
export const csTypeSubRank = (f: CsFilter, type: string): CsTypeSubRow[] => {
  const [i0, i1] = dayWin(f);
  const total = new Map<string, number>();
  for (const subs of subRows(f)) {
    const sm = subs?.get(type);
    if (!sm) continue;
    for (const [sub, pm] of sm) {
      const v = platCount(pm, f.plat, i0, i1);
      if (v) total.set(sub, (total.get(sub) ?? 0) + v);
    }
  }
  return [...total.entries()].map(([sub, count]) => ({ sub, count }))
    .sort((a, b) => b.count - a.count || (a.sub < b.sub ? -1 : 1));
};
