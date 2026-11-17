/** 商品策略页：策略管理列表数据（冲量相关字段按需求删除） */
export interface StStrategy {
  id: string;
  name: string;
  /** 策略类型：淘宝平台策略 / 视频号平台策略 / 通用类型 */
  type: string;
  /** 适用平台（列表名称列子行展示；通用类型＝全平台） */
  platforms: string[];
  status: '启用中' | '停用';
  /** 报入活动 */
  joinActivity: string;
  /** 活动类型 */
  activityType: string;
  /** 控制模式 */
  mode: string;
  /** 利润设置 */
  rate: string;
  /** 是否推广 */
  promoted: string;
  /** 推广类型 */
  promoType: string;
  creator: string;
  createdAt: string;
}

/** 活动类型词表；列表/筛选/抽屉三处共用单一出口 */
export const ACT_TYPES_DEFAULT = ['顺买', '秒杀'];

/** 发布策略适用平台词表（全平台） */
export const ST_PLATS = ['淘宝', '京东', '拼多多', '抖音', '快手', '视频号'];

/** 动销策略（控价玩法）适用平台词表：仅视频号；筛选/列表/新建共用单一出口 */
export const DS_PLATS = ['视频号'];

/** 涨价条件行：连接词（首行展示「当」）＋指标＋运算符＋阈值；单位随指标固定 */
export interface DsCond {
  conj: '且' | '或';
  metric: string;
  op: string;
  val: string;
  unit: string;
}
/** 再涨价判断指标词表（单位：多数指标固定，销量涨幅支持 %/件 二选一） */
export const DS_COND_METRICS: { name: string; units: string[] }[] = [
  { name: '销量涨幅', units: ['%', '件'] },
  { name: '动销天数', units: ['天'] },
];
export const DS_COND_OPS = ['≥', '>', '≤', '<', '='];

/** 降价判断指标词表（单位：多数指标固定，销量降幅支持 %/件 二选一） */
export const DS_CUT_METRICS: { name: string; units: string[] }[] = [
  { name: '销量降幅', units: ['%', '件'] },
  { name: '无动销天数', units: ['天'] },
];

/** 动销策略：控价玩法配置（利润率阶梯 → 涨价条件 → 回退与退出），与发布策略并列的策略类型 */
/** 判断条件固定首行：固定周期词表（首行选周期，其余行再选指标） */
export const DS_PERIODS = ['近7天', '近14天', '近30天'] as const;

export interface DsStrategy {
  id: string;
  name: string;
  /** 适用平台（可多平台） */
  platforms: string[];
  status: '启用中' | '停用';
  /** 利润率阶梯：最低利润 / 最高利润率 / 每档涨幅（%）；起步利润率已下线不展示 */
  floorRate: string;
  targetRate: string;
  stepRate: string;
  /** 再涨价判断：首行固定为观察周期，其后条件满足则继续涨一档（行式条件组） */
  risePeriod: string;
  riseConds: DsCond[];
  /** 降价判断：首行固定为观察周期，其后任一条件触发则回退一档（行式条件组） */
  cutPeriod: string;
  cutConds: DsCond[];
  creator: string;
  createdAt: string;
}

export const dsStrategies: DsStrategy[] = [
  { id: 'ds01', name: '新品低价起量·稳步提利', platforms: ['视频号'], status: '启用中', floorRate: '0.00', targetRate: '20.00', stepRate: '2.00', risePeriod: '近7天', riseConds: [{ conj: '且', metric: '销量涨幅', op: '≥', val: '10', unit: '%' }, { conj: '且', metric: '动销天数', op: '≥', val: '2', unit: '天' }], cutPeriod: '近7天', cutConds: [{ conj: '且', metric: '无动销天数', op: '≥', val: '2', unit: '天' }, { conj: '或', metric: '销量降幅', op: '≥', val: '30', unit: '%' }], creator: '李四', createdAt: '2026/04/12 12:00:00' },
  { id: 'ds02', name: '视频号爆款控价·快速回利', platforms: ['视频号'], status: '停用', floorRate: '2.00', targetRate: '25.00', stepRate: '3.00', risePeriod: '近14天', riseConds: [{ conj: '且', metric: '销量涨幅', op: '≥', val: '15', unit: '%' }, { conj: '且', metric: '动销天数', op: '≥', val: '3', unit: '天' }], cutPeriod: '近14天', cutConds: [{ conj: '且', metric: '无动销天数', op: '≥', val: '3', unit: '天' }, { conj: '或', metric: '销量降幅', op: '≥', val: '40', unit: '%' }], creator: '张三', createdAt: '2026/04/12 12:00:00' },
  { id: 'ds03', name: '短视频渠道动销提价', platforms: ['视频号'], status: '启用中', floorRate: '1.00', targetRate: '18.00', stepRate: '1.50', risePeriod: '近30天', riseConds: [{ conj: '且', metric: '销量涨幅', op: '≥', val: '8', unit: '%' }, { conj: '且', metric: '动销天数', op: '≥', val: '4', unit: '天' }], cutPeriod: '近30天', cutConds: [{ conj: '且', metric: '销量降幅', op: '≥', val: '25', unit: '%' }, { conj: '或', metric: '无动销天数', op: '≥', val: '4', unit: '天' }], creator: '李四', createdAt: '2026/04/12 12:00:00' },
];

export const stStrategies: StStrategy[] = [
  { id: 'st01', name: 'Nike Sock durk 男子运动鞋采用高端材质制作的商品', type: '通用类型', platforms: ['淘宝', '京东', '拼多多', '抖音', '快手', '视频号'], status: '启用中', joinActivity: '-', activityType: '-', mode: '控活动价利润', rate: '4元', promoted: '-', promoType: '-', creator: '李四', createdAt: '2026/04/12 12:00:00' },
  { id: 'st02', name: 'Nike Sock durk 男子运动鞋采用高端材质制作的商品', type: '淘宝平台策略', platforms: ['淘宝'], status: '停用', joinActivity: '否', activityType: '-', mode: '控利润率', rate: '10%', promoted: '否', promoType: '-', creator: '张三', createdAt: '2026/04/12 12:00:00' },
  { id: 'st03', name: 'Nike Sock durk 男子运动鞋采用高端材质制作的商品', type: '视频号平台策略', platforms: ['视频号'], status: '启用中', joinActivity: '是', activityType: '秒杀', mode: '控活动价利润', rate: '20%', promoted: '-', promoType: '-', creator: '李四', createdAt: '2026/04/12 12:00:00' },
];
