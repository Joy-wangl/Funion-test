import { cbProducts } from './codeKbData';

/* ---------- 采集任务管理（2026-11-15 新增列表页） ----------
   一行一任务：每人指标＝人均采集指标，领取/达标＝已领取素材数/达标数，通过视频＝审核通过视频数；
   系列编码/商品名称/样品间图片复用素材库系列与商品封面，不新增资源 */
export type CtExec = '待执行' | '执行中' | '已完成';
export type CtReview = '待审核' | '已通过' | '已驳回';
export const CT_EXEC_OPTIONS: string[] = ['全部', '待执行', '执行中', '已完成'];
export const CT_REVIEW_OPTIONS: string[] = ['全部', '待审核', '已通过', '已驳回'];

export interface CollectTask {
  id: string;
  seriesId: string;
  goodsName: string;
  thumb: string;
  perTarget: number;
  received: number;
  reached: number;
  passedVideo: number;
  deadline: string;
  exec: CtExec;
  review: CtReview;
  creator: string;
  createdAt: string;
}

const goodsOf = (seriesId: string) => cbProducts.find((p) => p.seriesId === seriesId);
const task = (
  id: string, seriesId: string, perTarget: number, received: number, reached: number, passedVideo: number,
  deadline: string, exec: CtExec, review: CtReview, creator: string, createdAt: string,
): CollectTask => {
  const g = goodsOf(seriesId);
  return { id, seriesId, goodsName: g?.name ?? seriesId, thumb: g?.cover ?? '', perTarget, received, reached, passedVideo, deadline, exec, review, creator, createdAt };
};

export const collectTasks: CollectTask[] = [
  task('CT-2611-001', 'XL-A100', 10, 24, 18, 6, '2026-11-18 18:00', '执行中', '待审核', '王龙', '2026-11-10 09:20'),
  task('CT-2611-002', 'XL-B200', 8, 16, 12, 4, '2026-11-20 18:00', '执行中', '待审核', '李欣', '2026-11-11 14:05'),
  task('CT-2611-003', 'XL-C300', 12, 36, 30, 9, '2026-11-08 18:00', '已完成', '已通过', '张宁', '2026-11-02 10:40'),
  task('CT-2611-004', 'XL-D400', 6, 6, 4, 2, '2026-11-12 18:00', '已完成', '已驳回', '苏晓', '2026-11-05 16:25'),
  task('CT-2611-005', 'XL-E500', 10, 0, 0, 0, '2026-11-25 18:00', '待执行', '待审核', '陈默', '2026-11-14 09:00'),
  task('CT-2611-006', 'XL-F600', 8, 10, 6, 3, '2026-11-16 18:00', '执行中', '已通过', '林悦', '2026-11-09 11:15'),
];

export interface CtFilter { kw: string; exec: string; review: string }
export const CT_FILTER_ALL: CtFilter = { kw: '', exec: '全部', review: '全部' };

/* 系列编码条件按编码模糊匹配（大小写不敏感）；状态档「全部」不限 */
export const ctRows = (f: CtFilter): CollectTask[] => {
  const k = f.kw.trim().toLowerCase();
  return collectTasks.filter((t) => {
    if (k && !t.seriesId.toLowerCase().includes(k)) return false;
    if (f.exec !== '全部' && t.exec !== f.exec) return false;
    if (f.review !== '全部' && t.review !== f.review) return false;
    return true;
  });
};
