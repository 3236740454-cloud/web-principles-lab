/**
 * C7 · 熔断契约
 *
 * 同一手段第二次失败即停，不许第三次。熔断针对"手段"，不针对"任务"：
 * 任务换了路还能继续，只有路被彻底堵死才升级到 lead。
 *
 * 判定"同一手段"不按命令文本，按 friction + 关键错误行 ——
 * 否则 agent 改个文件名重试就能骗过文本比较，自己以为换了路，其实撞的是同一面墙。
 */

export type Friction =
  | 'env'
  | 'contract'
  | 'logic'
  | 'permission'
  | 'unknown';

export interface FailureReport {
  taskId: string;
  agent: string;
  /** 第几次尝试。到 2 必须停。 */
  attempt: 1 | 2;
  /** 具体做了什么：命令原文或操作路径。 */
  step: string;
  exitCode?: number;
  /** 报错原文。禁改写、禁摘要成"大概是…"、禁翻译成"执行失败"。 */
  errorExcerpt: string;
  friction: Friction;
  /** 我原本假设什么，哪一点被证伪。这一栏逼 agent 承认假设错了，而不是怪环境。 */
  brokenAssumption: string;
  /** 换什么手段。禁止同一手段第三次。 */
  nextMeans: string;
}

export type Disposition =
  | 'revise-contract'
  | 'swap-agent'
  | 'degrade-with-todo'
  | 'retry-new-means';

export interface FuseDecision {
  taskId: string;
  decidedAt: string;
  disposition: Disposition;
  note: string;
}

/** 两次失败是否算"同一手段"：friction 相同且关键错误行相同。 */
export function isSameMeans(a: FailureReport, b: FailureReport): boolean {
  if (a.friction !== b.friction) return false;
  return keyErrorLine(a.errorExcerpt) === keyErrorLine(b.errorExcerpt);
}

/**
 * 取报错里的"关键行"：优先报错类型行，其次第一条非空行。
 * 刻意做得保守 —— 判不准时倾向于认定"不同手段"，避免误熔断；
 * 但 attempt 计数仍然独立生效，所以不会放过真正的重复。
 */
export function keyErrorLine(excerpt: string): string {
  const lines = excerpt
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';
  const errorish = lines.find((l) =>
    /\b(error|failed|exception|denied|refused|timeout|cannot|unexpected)\b/i.test(l),
  );
  return (errorish ?? lines[0]).slice(0, 200);
}
