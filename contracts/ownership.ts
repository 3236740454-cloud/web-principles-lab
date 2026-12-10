/**
 * C5 · 所有权契约（防并发交叉覆盖）
 *
 * 八个 agent 同时写代码，唯一的死法就是互相覆盖。所以先划地盘：
 * 每个 agent 只许写自己的目录，共享文件只有 lead 能动。
 * 巡场（M1）按这张表判越界，QA 按这张表抽查。
 */

export interface OwnershipRule {
  agent: string;
  role: string;
  /** 可写路径前缀，相对项目根。 */
  writable: string[];
  /** 只读路径前缀：能看，不能动。 */
  readonly: string[];
}

export const OWNERSHIP: OwnershipRule[] = [
  {
    agent: 'lead',
    role: '契约、骨架、设计系统、路由、整合、部署',
    writable: ['contracts/', 'src/core/', 'src/app/', 'src/styles/', 'vite.config.ts', 'tsconfig.json', 'package.json', 'index.html'],
    readonly: ['*'],
  },
  {
    agent: 'A1-web-content',
    role: 'web 线 5 节内容（URL/DNS、TCP、HTTP、TLS、渲染、服务端中除握手外）',
    writable: ['src/content/web/'],
    readonly: ['contracts/', 'src/core/', 'src/labs/'],
  },
  {
    agent: 'A2-tcp-content',
    role: '三次握手专章 + 报文数据集（12 点硬清单）',
    writable: ['src/content/tcp/'],
    readonly: ['contracts/', 'src/core/', 'src/labs/handshake/'],
  },
  {
    agent: 'A3-db-content',
    role: 'db 线 7 节内容',
    writable: ['src/content/db/'],
    readonly: ['contracts/', 'src/core/'],
  },
  {
    agent: 'A4-lab-handshake',
    role: 'L1 握手时间机器',
    writable: ['src/labs/handshake/'],
    readonly: ['contracts/', 'src/core/', 'src/content/'],
  },
  {
    agent: 'A5-lab-network',
    role: 'L2 一次点击的全链路瀑布',
    writable: ['src/labs/waterfall/'],
    readonly: ['contracts/', 'src/core/', 'src/content/'],
  },
  {
    agent: 'A6-lab-storage',
    role: 'L3 B+ 树拆解台 + L4 LSM 写入与压缩',
    writable: ['src/labs/btree/', 'src/labs/lsm/'],
    readonly: ['contracts/', 'src/core/', 'src/content/'],
  },
  {
    agent: 'A7-lab-render',
    role: 'L5 渲染管线红绿灯',
    writable: ['src/labs/render/'],
    readonly: ['contracts/', 'src/core/', 'src/content/'],
  },
  {
    agent: 'A8-quiz',
    role: '45+ 题目与判分数据',
    writable: ['src/content/quiz/'],
    readonly: ['contracts/', 'src/core/', 'src/content/web/', 'src/content/tcp/', 'src/content/db/'],
  },
  {
    agent: 'M1-monitor',
    role: '巡场：跨全部 worker 的状态监视（错半个层级）',
    writable: ['qa/monitor/'],
    readonly: ['*'],
  },
  {
    agent: 'QA',
    role: '只读核查：内容事实、答案正确性、无障碍、构建',
    writable: ['qa/reports/'],
    readonly: ['*'],
  },
];

/** 判断某个相对路径是否落在某 agent 的可写范围内。 */
export function canWrite(agent: string, relPath: string): boolean {
  const rule = OWNERSHIP.find((r) => r.agent === agent);
  if (!rule) return false;
  return rule.writable.some((prefix) =>
    prefix === '*' ? true : relPath === prefix || relPath.startsWith(prefix),
  );
}

/** 共享文件：任何非 lead 的 agent 碰了都算越界。 */
export const SHARED_FILES = [
  'contracts/',
  'src/core/',
  'src/styles/tokens.css',
  'vite.config.ts',
  'tsconfig.json',
  'package.json',
  'index.html',
] as const;
