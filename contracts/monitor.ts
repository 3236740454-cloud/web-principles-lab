/**
 * C8 · 监管契约（M1 巡场 · 错半个层级）
 *
 * 组织位置：lead 的直接子 agent，但观察范围横跨 lead 之下所有 agent。
 * 位置低半步（受 lead 拉起与汇总），视野高一格（能看全部兄弟）。
 *
 * 为什么必须独立于 lead：lead 在等 N 路返回时是阻塞的，看不见
 * "某一路已经死了但还在装活" —— 不报错的失败才是并发真正的杀手。
 *
 * 为什么不能给它派活权：一旦它能指挥 worker，它就成了第二个 lead。
 * 两个 lead 等于零个 lead，职责重叠、出事没人认。
 */

export type ViolationKind =
  | 'out-of-scope-write'
  | 'contract-edit'
  | 'silent-fuse'
  | 'stall';

export interface Violation {
  kind: ViolationKind;
  detail: string;
}

export interface WorkerStatus {
  agent: string;
  phase: 'stage1' | 'stage2' | 'stage3';
  liveness: 'running' | 'inactive' | 'unknown';
  progress: 'no-output' | 'partial' | 'delivered';
  /** 已落盘、且落在该 agent 所有权目录内的文件。 */
  ownedFiles: string[];
  violations: Violation[];
  /** 若有未结熔断，原样带上，不摘要。 */
  fuse?: unknown;
}

export interface MonitorSnapshot {
  at: string;
  workers: WorkerStatus[];
  /** 这一轮新发现、需要 lead 立刻处理的事件。 */
  escalate: { agent: string; violation: Violation }[];
}

/** 卡死判定的默认阈值（分钟）；10 分钟无产出且无失败报告即上报。 */
export const STALL_MINUTES = 10;

/** 状态表的最小间隔（分钟）。 */
export const SNAPSHOT_INTERVAL_MINUTES = 6;
