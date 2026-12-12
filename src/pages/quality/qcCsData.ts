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
  /** 非静默接待会话数（买家有发言的售后接待会话） */
  sessions: number;
  /** 静默接待会话数（买家发起售后但未发言，仍挂接待客服） */
  silent: number;
  /** 静默打标数（静默接待中已打标会话） */
  silentTagged: number;
  /** 静默打标率 %（0-100，一位小数；分母＝静默会话数，静默无无需打标） */
  silentRate: number;
  /** 非静默打标数（已打标会话） */
  tagged: number;
  /** 非静默未打标数（需打标会话中尚未打标＝接待会话数−无需打标−非静默打标） */
  untagged: number;
  /** 无需打标会话数（豁免打标，从打标率分母排除） */
  noNeed: number;
  /** 非静默打标率 %（0-100，一位小数；分母＝接待会话数−无需打标会话数） */
  rate: number;
  /** 非静默未打标率 %（0-100，一位小数；分母同非静默打标率） */
  rateUntagged: number;
  /** 逐日会话数（与 CS_DAY_LABELS 对齐） */
  daily: number[];
  /** 逐日已打标数（与 CS_DAY_LABELS 对齐） */
  dailyTagged: number[];
  /** 逐日无需打标数（与 CS_DAY_LABELS 对齐；趋势打标率分母＝逐日会话数−逐日无需打标） */
  dailyNoNeed: number[];
  /** 逐日静默会话数（与 CS_DAY_LABELS 对齐；趋势静默/全部口径分子来源） */
  silentDaily: number[];
  /** 逐日静默已打标数（与 CS_DAY_LABELS 对齐） */
  silentDailyTagged: number[];
}

/* 逐客服实测聚合：joint = 编码 → 问题大类 → 平台 的打标次数（逐单累加，行/列/平台合计天然闭合） */
interface CsPlatStat { sessions: number; tagged: number; noNeed: number; daily: number[]; dailyTagged: number[]; dailyNoNeed: number[] }
interface CsStat {
  sessions: number;
  tagged: number;
  noNeed: number;
  daily: number[];
  dailyTagged: number[];
  dailyNoNeed: number[];
  plats: Map<string, CsPlatStat>;
  /* 静默接待（买家发起售后未发言，仍挂接待客服）：会话数/打标数/逐日/平台，与非静默分桶 */
  silentSessions: number;
  silentTagged: number;
  silentDaily: number[];
  silentDailyTagged: number[];
  silentPlats: Map<string, CsPlatStat>;
  joint: Map<string, Map<string, Map<string, number[]>>>;
  /* 大类 → 小类 → 平台 → 逐日打标次数（小类=csTag 本名，仅命中问题管理配置的小类计入；逐日支撑时间范围筛选） */
  subs: Map<string, Map<string, Map<string, number[]>>>;
}
const AGENT_OF_NAME = new Map(RC_AGENTS.map((a) => [a.name, a]));
const zeroDays = () => Array<number>(CS_DAYS.length).fill(0);
const newPlat = (): CsPlatStat => ({ sessions: 0, tagged: 0, noNeed: 0, daily: zeroDays(), dailyTagged: zeroDays(), dailyNoNeed: zeroDays() });
const newStat = (): CsStat => ({
  sessions: 0, tagged: 0, noNeed: 0, daily: zeroDays(), dailyTagged: zeroDays(), dailyNoNeed: zeroDays(), plats: new Map(),
  silentSessions: 0, silentTagged: 0, silentDaily: zeroDays(), silentDailyTagged: zeroDays(), silentPlats: new Map(),
  joint: new Map(), subs: new Map(),
});

let statCache: Map<number, CsStat> | null = null;
const csStats = (): Map<number, CsStat> => {
  if (statCache) return statCache;
  const m = new Map<number, CsStat>();
  for (const s of onlineSeries()) {
    for (const o of onlineAfterOrdersOf(s)) {
      if (!o.agent) continue;
      const a = AGENT_OF_NAME.get(o.agent);
      const di = DAY_IDX.get(o.appliedAt.slice(0, 10));
      if (!a || di === undefined) continue;
      let st = m.get(a.id);
      if (!st) { st = newStat(); m.set(a.id, st); }
      /* 静默接待：买家发起售后未发言，计入客服静默会话/打标（无聊天记录本体，不入 joint/subs 问题排行） */
      if (o.silent) {
        st.silentSessions += 1;
        st.silentDaily[di] += 1;
        if (o.csTag) { st.silentTagged += 1; st.silentDailyTagged[di] += 1; }
        let sp = st.silentPlats.get(o.platform);
        if (!sp) { sp = newPlat(); st.silentPlats.set(o.platform, sp); }
        sp.sessions += 1;
        sp.daily[di] += 1;
        if (o.csTag) { sp.tagged += 1; sp.dailyTagged[di] += 1; }
        continue;
      }
      if (!o.sessionId) continue;
      const tagged = !!o.csTag;
      const noNeed = !!o.noNeedTag;
      st.sessions += 1;
      st.daily[di] += 1;
      if (tagged) { st.tagged += 1; st.dailyTagged[di] += 1; }
      if (noNeed) { st.noNeed += 1; st.dailyNoNeed[di] += 1; }
      let ps = st.plats.get(o.platform);
      if (!ps) { ps = newPlat(); st.plats.set(o.platform, ps); }
      ps.sessions += 1;
      ps.daily[di] += 1;
      if (noNeed) { ps.noNeed += 1; ps.dailyNoNeed[di] += 1; }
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

/* ---------- 看板公司维度（品控本地·10 公司，看板与接待明细共用） ----------
   把真实售后单池确定性细分到 10 个看板公司（非静默按客服 id、静默按单号哈希），合计＝各公司之和＝真实单池总量（与售后列表钻取计数仍逐一对账）；
   不改动聚合接待源数据（RC_AGENTS 名单不变）。接待明细的公司/组别两条件与列同用此维度，故看板组别卡「明细」代入公司+组别可精确对账。
   每公司 2~3 组，公司＝其组之和。 */
export const CS_BOARD_COMPANIES = [
  '宝妈接待有限公司', '天猫接待有限公司', '星辰接待有限公司',
  '云锦接待有限公司', '启明接待有限公司', '澜庭接待有限公司', '悦达接待有限公司',
  '恒信接待有限公司', '嘉禾接待有限公司', '北辰接待有限公司',
];
const BOARD_CN = ['一', '二', '三', '四'];
export const CS_BOARD_GROUPS: Record<string, string[]> = Object.fromEntries(
  CS_BOARD_COMPANIES.map((c, i) => {
    const prefix = c.replace('接待有限公司', '');
    const n = 2 + (i % 2);
    return [c, Array.from({ length: n }, (_, g) => `${prefix}${BOARD_CN[g]}组`)];
  }),
);
const boardCompanyOf = (key: string | number) => CS_BOARD_COMPANIES[(typeof key === 'number' ? key : hashOf(key)) % CS_BOARD_COMPANIES.length];
const boardGroupOf = (company: string, key: string | number) => {
  const gs = CS_BOARD_GROUPS[company] ?? [];
  return gs[hashOf(`${key}|bg`) % gs.length] ?? gs[0];
};

/* 客服基础维表（公司/组别＝看板10公司维度，接待类型与数据无关，一次构建） */
interface CsBase { agentId: number; name: string; company: string; group: string; c2: string; c3: string; rtype: CsRType }
const CS_BASES: CsBase[] = RC_AGENTS.map((a) => {
  const c3 = csC3Of(a);
  const company = boardCompanyOf(a.id);
  return { agentId: a.id, name: a.name, company, group: boardGroupOf(company, a.id), c2: csC2OfC3(c3), c3, rtype: csRTypeOf(a) };
});

/* ---------- 筛选口径 ---------- */
export interface CsFilter {
  /** 公司已选（看板10公司维度，单公司名；空=全部公司） */
  cos: string[];
  /** 组别已选（看板公司下组别名，空=全部组别；随公司联动） */
  grp: string;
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
export const CS_FILTER_ALL: CsFilter = { cos: [], grp: '', agent: '', plat: CS_PLAT_PH, rtype: CS_RTYPE_PH, range: { ...CS_RANGE_FULL } };
export const CS_PLAT_OPTIONS = ['全部', ...AFTER_PLATFORMS] as string[];
export const csPlatIsAll = (p: string) => p === '全部' || !CS_PLAT_OPTIONS.includes(p);
export const csRtypeIsAll = (p: string) => p === '全部' || !CS_RTYPE_OPTIONS.includes(p);
export const csMatch = (r: CsBase, f: CsFilter) =>
  (!f.cos.length || f.cos.some((c) => r.company === c || r.c2 === c || r.c3 === c)) &&
  (!f.grp || r.group === f.grp) &&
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
    const rawNoNeed = csPlatIsAll(f.plat) ? (s?.dailyNoNeed ?? zeroDays()) : (p?.dailyNoNeed ?? zeroDays());
    /* 静默接待：买家发起售后未发言仍挂接待客服，与非静默分桶（平台口径同取该客服静默平台子集） */
    const sp = csPlatIsAll(f.plat) ? null : s?.silentPlats.get(f.plat);
    const rawSilDaily = csPlatIsAll(f.plat) ? (s?.silentDaily ?? zeroDays()) : (sp?.daily ?? zeroDays());
    const rawSilTagged = csPlatIsAll(f.plat) ? (s?.silentDailyTagged ?? zeroDays()) : (sp?.dailyTagged ?? zeroDays());
    /* 时间范围收敛：窗外日置 0，KPI/趋势/明细同窗口径 */
    const daily = rawDaily.map((v, i) => (i >= i0 && i <= i1 ? v : 0));
    const dailyTagged = rawTagged.map((v, i) => (i >= i0 && i <= i1 ? v : 0));
    const dailyNoNeed = rawNoNeed.map((v, i) => (i >= i0 && i <= i1 ? v : 0));
    const silentDaily = rawSilDaily.map((v, i) => (i >= i0 && i <= i1 ? v : 0));
    const silentDailyTagged = rawSilTagged.map((v, i) => (i >= i0 && i <= i1 ? v : 0));
    const noNeed = dailyNoNeed.reduce((x, y) => x + y, 0);
    const sessions = daily.reduce((x, y) => x + y, 0);
    const tagged = dailyTagged.reduce((x, y) => x + y, 0);
    const silent = silentDaily.reduce((x, y) => x + y, 0);
    const silentTagged = silentDailyTagged.reduce((x, y) => x + y, 0);
    /* 打标率分母＝接待会话数−无需打标（与看板非静默口径一致）；未打标＝分母−已打标 */
    const denom = sessions - noNeed;
    const untagged = denom - tagged;
    out.push({
      ...b, sessions, silent, silentTagged, tagged, untagged, noNeed,
      silentRate: silent ? Math.round((silentTagged / silent) * 1000) / 10 : 0,
      rate: denom ? Math.round((tagged / denom) * 1000) / 10 : 0,
      rateUntagged: denom ? Math.round((untagged / denom) * 1000) / 10 : 0,
      daily, dailyTagged, dailyNoNeed, silentDaily, silentDailyTagged,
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

/* ---------- 趋势序列（售后接待趋势：会话数 + 已打标 两折线 + 打标率柱状；按全部/静默/非静默口径切换） ---------- */
export type CsTrendScope = 'all' | 'silent' | 'non';
export const CS_TREND_SCOPES: { key: CsTrendScope; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'silent', label: '静默' },
  { key: 'non', label: '非静默' },
];
export const CS_TREND_COLORS: Record<string, string> = {
  售后接待会话数: '#4f7cff',
  已打标会话数: '#22b07d',
  打标率: '#f0a02c',
};
/** 售后接待趋势：按口径返回两条折线（接待会话数/已打标）＋打标率（0-100，一位小数，分母＝会话数−无需打标）。
   全部＝非静默接待＋静默接待；非静默＝买家有发言的售后接待会话；静默＝买家发起售后未发言的接待会话（无无需打标，打标率分母＝静默会话数）。
   静默/非静默均实测自同一客服行的逐日分桶（csRowsOf 同窗同平台口径），故合计逐日单量与看板 KPI 闭合。 */
export const csRecvTrend = (f: CsFilter, scope: CsTrendScope = 'all') => {
  const rows = csRowsOf(f);
  const nonTotal = CS_DAY_LABELS.map((_, i) => rows.reduce((x, r) => x + r.daily[i], 0));
  const nonTagged = CS_DAY_LABELS.map((_, i) => rows.reduce((x, r) => x + r.dailyTagged[i], 0));
  const nonNoNeed = CS_DAY_LABELS.map((_, i) => rows.reduce((x, r) => x + r.dailyNoNeed[i], 0));
  const silTotal = CS_DAY_LABELS.map((_, i) => rows.reduce((x, r) => x + r.silentDaily[i], 0));
  const silTagged = CS_DAY_LABELS.map((_, i) => rows.reduce((x, r) => x + r.silentDailyTagged[i], 0));
  const useNon = scope !== 'silent';
  const useSil = scope !== 'non';
  const total = CS_DAY_LABELS.map((_, i) => (useNon ? nonTotal[i] : 0) + (useSil ? silTotal[i] : 0));
  const tagged = CS_DAY_LABELS.map((_, i) => (useNon ? nonTagged[i] : 0) + (useSil ? silTagged[i] : 0));
  const noNeed = CS_DAY_LABELS.map((_, i) => (useNon ? nonNoNeed[i] : 0));
  const rate = total.map((t, i) => {
    const denom = t - noNeed[i];
    return denom ? Math.round((tagged[i] / denom) * 1000) / 10 : 0;
  });
  return {
    series: [
      { type: '售后接待会话数', color: CS_TREND_COLORS['售后接待会话数'], points: total },
      { type: '已打标会话数', color: CS_TREND_COLORS['已打标会话数'], points: tagged },
    ],
    rate,
  };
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

/* ---------- 公司维度打标看板（接待看板总览下方：合计/公司/组别三级下钻，接待会话数＋打标数/打标率分静默·非静默） ----------
   非静默＝买家有发言的售后接待会话（接待会话/已打标/无需打标）；静默＝买家发起售后未发言的接待会话（仍挂接待客服，无无需打标）。
   两者均实测自同一售后单池、按接待客服 id 确定性细分到 10 看板公司·组别聚合（csRowsOf 同口径施加平台/接待类型/时间范围/公司筛选），
   故公司块静默/非静默合计与总览 KPI、与接待明细逐客服行逐一对账闭合。 */
/** 公司/组别行共用打标指标（非静默接待＋静默接待，率一位小数） */
export interface CsTagMetrics {
  /** 非静默接待会话数（有会话售后单） */
  sessions: number;
  /** 无需打标会话数（豁免打标，从非静默打标率分母排除） */
  noNeed: number;
  /** 非静默打标数（已打标会话） */
  taggedNonSilent: number;
  /** 非静默打标率 %（0-100，一位小数；分母＝接待会话数−无需打标会话数） */
  rateNonSilent: number;
  /** 非静默未打标数（需打标会话中尚未打标＝接待会话数−无需打标−非静默打标） */
  untaggedNonSilent: number;
  /** 非静默未打标率 %（0-100，一位小数；分母同非静默打标率） */
  rateUntaggedNonSilent: number;
  /** 静默售后单量 */
  silentTotal: number;
  /** 静默打标数（承接公司主动打标） */
  taggedSilent: number;
  /** 静默打标率 %（0-100，一位小数） */
  rateSilent: number;
  /** 关联客服数（有接待会话的客服人数） */
  agents: number;
}
export interface CsGroupRow extends CsTagMetrics { group: string }
export interface CsCompanyRow extends CsTagMetrics { company: string; groups: CsGroupRow[] }
const rateOf = (tagged: number, total: number) => (total ? Math.round((tagged / total) * 1000) / 10 : 0);
const metricsOf = (sessions: number, noNeed: number, taggedNonSilent: number, silentTotal: number, taggedSilent: number, agents: number): CsTagMetrics => {
  const denom = sessions - noNeed;
  const untagged = denom - taggedNonSilent;
  return {
    sessions, noNeed, taggedNonSilent, rateNonSilent: rateOf(taggedNonSilent, denom),
    untaggedNonSilent: untagged, rateUntaggedNonSilent: rateOf(untagged, denom),
    silentTotal, taggedSilent, rateSilent: rateOf(taggedSilent, silentTotal), agents,
  };
};
/** 各公司打标数据（含组别）：公司＝其组别之和，合计＝公司之和＝看板会话 KPI（非静默口径闭合） */
export const csCompanyRank = (f: CsFilter): CsCompanyRow[] => {
  /* 非静默＋静默：客服行按看板公司 → 组别累加（客服 id 确定性细分到 10 公司，静默/非静默同挂该客服，合计仍＝真实单池） */
  const ns = new Map<string, Map<string, { sessions: number; tagged: number; noNeed: number; silentTotal: number; taggedSilent: number; agents: number }>>();
  for (const c of CS_BOARD_COMPANIES) {
    const gm = new Map<string, { sessions: number; tagged: number; noNeed: number; silentTotal: number; taggedSilent: number; agents: number }>();
    for (const g of CS_BOARD_GROUPS[c] ?? []) gm.set(g, { sessions: 0, tagged: 0, noNeed: 0, silentTotal: 0, taggedSilent: 0, agents: 0 });
    ns.set(c, gm);
  }
  for (const r of csRowsOf(f)) {
    const e = ns.get(r.company)?.get(r.group);
    if (!e) continue;
    e.sessions += r.sessions;
    e.tagged += r.tagged;
    e.noNeed += r.noNeed;
    e.silentTotal += r.silent;
    e.taggedSilent += r.silentTagged;
    if (r.sessions > 0 || r.silent > 0) e.agents += 1;
  }
  return CS_BOARD_COMPANIES.map((c) => {
    const groups: CsGroupRow[] = (CS_BOARD_GROUPS[c] ?? []).map((g) => {
      const e = ns.get(c)!.get(g)!;
      return { group: g, ...metricsOf(e.sessions, e.noNeed, e.tagged, e.silentTotal, e.taggedSilent, e.agents) };
    });
    const sum = groups.reduce((a, x) => ({
      sessions: a.sessions + x.sessions, noNeed: a.noNeed + x.noNeed, taggedNonSilent: a.taggedNonSilent + x.taggedNonSilent,
      silentTotal: a.silentTotal + x.silentTotal, taggedSilent: a.taggedSilent + x.taggedSilent, agents: a.agents + x.agents,
    }), { sessions: 0, noNeed: 0, taggedNonSilent: 0, silentTotal: 0, taggedSilent: 0, agents: 0 });
    return { company: c, groups, ...metricsOf(sum.sessions, sum.noNeed, sum.taggedNonSilent, sum.silentTotal, sum.taggedSilent, sum.agents) };
  });
};
