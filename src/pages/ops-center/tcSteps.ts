import type { SubTask } from './data';

/** 统一节点展示态：dot=圆点样式，v=结果文案，cls=文案样式 */
export interface StepView {
  dot: string;
  v: string;
  cls: string;
}

const ok: StepView = { dot: 'ok', v: '成功', cls: '' };
const dash: StepView = { dot: 'wait', v: '–', cls: 'wait' };
/* 参照版：节点结果文案统一黑字，红/蓝仅体现在圆点 */
const fail: StepView = { dot: 'fail', v: '失败', cls: '' };
const wait: StepView = { dot: 'wait', v: '待执行', cls: 'wait' };
const confirmV: StepView = { dot: 'confirm', v: '待确认', cls: 'confirm' };

/** 发布/铺货/搬家类任务：获取链接信息下增加「校验管控商品」节点（任务中心脑图：商品发布组＋自动搬家/自动发布） */
const PUB_TYPES = ['商品发布', '自动发布', '自动搬家'];
/** 下架类任务两节点（获取商品信息→商品下架） */
const OFF_TYPES = ['自动下架', '批量下架'];
/** 调价类任务三节点（商品信息校验→利润测算→商品信息发布） */
const PRICE_TYPES = ['批量调价', '批量涨价'];
/** 节点标签集：下架类两节点；调价类三节点；发布/铺货/搬家类四节点（含校验管控商品）；素材发布两节点（合规校验→发布店铺）；其余三节点兜底 */
export const stepLabelsOf = (type: string): string[] => {
  if (OFF_TYPES.includes(type)) return ['获取商品信息', '商品下架'];
  if (PRICE_TYPES.includes(type)) return ['商品信息校验', '利润测算', '商品信息发布'];
  if (PUB_TYPES.includes(type)) return ['获取链接信息', '校验管控商品', '定价策略计算', '商品发布店铺'];
  if (type === '素材发布') return ['素材合规校验', '素材发布店铺'];
  return ['获取链接信息', '定价策略计算', '商品发布店铺'];
};
export const isPub = (type: string) => PUB_TYPES.includes(type);

/** 校验管控商品节点结果：x/y 通过；失败/待确认时追加计数 */
function verifyOf(s: SubTask, state: 'ok' | 'fail' | 'confirm'): StepView {
  const v =
    s.verify ??
    (state === 'ok'
      ? { total: 4, pass: 4, fail: 0, pending: 0 }
      : state === 'fail'
        ? { total: 4, pass: 0, fail: 1, pending: 0 }
        : { total: 4, pass: 0, fail: 0, pending: 1 });
  const txt =
    state === 'ok'
      ? `${v.pass}/${v.total} 通过`
      : state === 'fail'
        ? `${v.pass}/${v.total} 通过 ${v.fail} 失败`
        : `${v.pass}/${v.total} 通过 ${v.pending} 待确认`;
  return { dot: state === 'ok' ? 'ok' : state === 'fail' ? 'fail' : 'confirm', v: txt, cls: '' };
}

/** 统一节点（除末节点外）：校验管控商品节点位置随任务类型 */
export function headStepsOf(s: SubTask, type = ''): StepView[] {
  const n = stepLabelsOf(type).length - 1;
  const rest = (k: number) => Array.from({ length: k }, () => dash);
  /* 队列中：首节点待执行，后续节点未触及 */
  if (s.status === 'queued') return [wait, ...rest(n - 1)];
  /* 待确认：风控类暂停在校验管控商品节点（命中待确认商品）；SKU名称超长类已过校验，暂停在末节点 */
  if (s.status === 'confirm' && s.confirmKind !== 'skuName') return isPub(type) ? [ok, verifyOf(s, 'confirm'), ...rest(n - 2)] : [confirmV, ...rest(n - 1)];
  /* 执行失败且失败在统一节点：失败节点及其后续统一节点均失败（校验节点展示通过/失败计数） */
  if (s.status === 'failed' && s.failStep !== undefined && s.failStep < n) {
    return Array.from({ length: n }, (_, i) => (i < s.failStep! ? ok : i === s.failStep && i === 1 ? verifyOf(s, 'fail') : fail));
  }
  /* 已进入末节点：统一节点均通过 */
  return Array.from({ length: n }, (_, i) => (i === 1 && isPub(type) ? verifyOf(s, 'ok') : ok));
}

/** 末节点（商品发布店铺）：一品一店一任务，直接取单店行状态 */
export function step3Of(s: SubTask, type = ''): StepView {
  if (s.status === 'queued') return wait;
  /* 待确认：风控类暂停在校验节点、店铺未触达；SKU名称超长类卡在店铺节点 */
  if (s.status === 'confirm') return (isPub(type) && s.confirmKind !== 'skuName') ? dash : confirmV;
  /* 统一节点失败：店铺未触达 */
  if (s.status === 'failed' && s.failStep !== undefined) return dash;
  if (s.status === 'running') return { dot: '', v: '执行中', cls: '' };
  if (s.status === 'success') return ok;
  return fail;
}

/** 首节点（获取链接信息）是否失败：失败任务不提供商品创建详情入口 */
export const firstStepFailed = (s: SubTask, type = '') => headStepsOf(s, type)[0].dot === 'fail';

/** 商品创建子页键：与侧边栏商品创建分组一致 */
export type CreatePageKey = 'createTaobao' | 'createVideo' | 'createJm';
/** 按发布平台映射商品创建子页（微信视频号小店→视频号、京东→京麦、其余→淘宝） */
export const createPageOf = (platform: string): CreatePageKey =>
  (platform === '微信视频号小店' ? 'createVideo' : platform === '京东' ? 'createJm' : 'createTaobao');
