import type { PlayableModel } from '../../../contracts';

/**
 * L3 · B+ 树查找路径
 *
 * 这里不是"画一棵树"，是真的插入 1..rows 建出一棵 B+ 树，再沿着分隔键下探。
 * 为什么坚持真建：扇出从 4 拖到 64 时，树高必须自己变矮；每层节点数、叶子
 * 使用率、候选区间的收缩幅度，全部由插入算法算出来，不能写死。
 *
 * 纯逻辑放在这里，渲染件只负责把某一帧画出来——同一份帧数据既能给课堂用，
 * 也能被测试直接断言。
 */

export const MIN_FANOUT = 4;
export const MAX_FANOUT = 64;

/**
 * extends Record<string, unknown> 是契约要求的：PlayableModel 的 TParams
 * 必须能当字符串键的字典用。interface 默认没有索引签名，加上它才满足约束。
 */
export interface BtreeParams extends Record<string, unknown> {
  /** 每个内部节点最多几个孩子，4~64。 */
  fanout: number;
  /** 顺序插入键 1..rows，不用随机数。 */
  rows: number;
  /** 要查的键。 */
  targetKey: number;
}

export interface BtreeNodeView {
  id: string;
  /** 0 = 根。 */
  level: number;
  /** 内部节点是分隔键，叶子是数据键。 */
  keys: number[];
  isLeaf: boolean;
  childIds: string[];
  /** 叶子链表的下一个叶子；内部节点为 null。 */
  nextId: string | null;
}

export interface BtreeTreeView {
  fanout: number;
  /** 插进去的键总数。 */
  totalKeys: number;
  height: number;
  /** 每层从左到右的节点 id。 */
  levels: string[][];
  nodesPerLevel: number[];
  nodes: Record<string, BtreeNodeView>;
  rootId: string;
  /** 叶子实际使用率 = 键数 ÷（叶子数 × 每叶容量）。顺序插入是最坏情况。 */
  leafFill: number;
}

export interface BtreeFrame {
  /** 当前读到的节点在第几层（0 = 根）。 */
  levelIndex: number;
  /** 根到当前节点的 id 路径，含当前节点。长度 = levelIndex + 1。 */
  visitedIds: string[];
  currentNodeId: string;
  /** 候选键区间一路收窄的轨迹，例如 `[1..2000] → [129..2000] → 叶子[129..136]`。 */
  path: string;
  narration: string;
  treeHeight: number;
  nodesPerLevel: number[];
  /** 当前节点里的键（叶子是数据键，内部是分隔键）。 */
  nodeKeys: number[];
  /** 走到当前节点时，候选键的整数区间。 */
  range: [number, number];
  /** 内部节点：选中的是第几个孩子（0..keys.length）；叶子为 -1。 */
  branchIndex: number;
  /** 叶子：目标键在叶子里的下标；没命中为 -1。 */
  matchIndex: number;
  found: boolean;
  /** 当前帧对应的目标键，渲染件不需要再从 params 里翻。 */
  targetKey: number;
  /** 整棵树的结构。所有帧共享同一个对象，不是每帧复制一份。 */
  tree: BtreeTreeView;
}

/* ---------------------------------------------------------------- 建树 */

interface BuildNode {
  id: string;
  keys: number[];
  children: BuildNode[];
  isLeaf: boolean;
  next: BuildNode | null;
}

interface BuildContext {
  fanout: number;
  maxKeys: number;
  seq: number;
}

interface SplitResult {
  /** 分裂后要插进父节点的键。 */
  promote: number;
  /** 分裂出来的右半节点。 */
  right: BuildNode;
}

function makeNode(ctx: BuildContext, isLeaf: boolean): BuildNode {
  return { id: `n${ctx.seq++}`, keys: [], children: [], isLeaf, next: null };
}

/** 第一个 >= key 的下标。 */
function lowerBound(sorted: number[], key: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < key) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * 内部节点里，目标键该走第几个孩子（0..keys.length）。
 *
 * 分隔键就是右子树的最小键，所以"第一个 > target 的分隔键"左边那个孩子，
 * 就是 target 可能落在的子树。target 等于分隔键时要往右走（键在右子树里）。
 */
export function childIndex(keys: number[], target: number): number {
  let lo = 0;
  let hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function insertInto(node: BuildNode, key: number, ctx: BuildContext): SplitResult | null {
  if (node.isLeaf) {
    node.keys.splice(lowerBound(node.keys, key), 0, key);
    if (node.keys.length <= ctx.maxKeys) return null;

    // 叶子溢出：前半留左、后半给右，右半的最小键上提当分隔键。
    const leftCount = Math.ceil(ctx.fanout / 2);
    const right = makeNode(ctx, true);
    right.keys = node.keys.slice(leftCount);
    node.keys = node.keys.slice(0, leftCount);
    right.next = node.next;
    node.next = right;
    return { promote: right.keys[0], right };
  }

  const idx = childIndex(node.keys, key);
  const split = insertInto(node.children[idx], key, ctx);
  if (!split) return null;

  node.keys.splice(idx, 0, split.promote);
  node.children.splice(idx + 1, 0, split.right);
  if (node.keys.length <= ctx.maxKeys) return null;

  // 内部节点溢出：中间那个键上提，左右各留一半孩子。
  const mid = Math.floor(ctx.fanout / 2);
  const promote = node.keys[mid];
  const right = makeNode(ctx, false);
  right.keys = node.keys.slice(mid + 1);
  right.children = node.children.slice(mid + 1);
  node.keys = node.keys.slice(0, mid);
  node.children = node.children.slice(0, mid + 1);
  return { promote, right };
}

function buildTree(fanout: number, rows: number): BuildNode {
  const ctx: BuildContext = { fanout, maxKeys: fanout - 1, seq: 0 };
  let root = makeNode(ctx, true);
  for (let key = 1; key <= rows; key++) {
    const split = insertInto(root, key, ctx);
    if (split) {
      const nextRoot = makeNode(ctx, false);
      nextRoot.keys = [split.promote];
      nextRoot.children = [root, split.right];
      root = nextRoot;
    }
  }
  return root;
}

/* ---------------------------------------------------------------- 结构视图 */

function viewTree(root: BuildNode, fanout: number, rows: number): BtreeTreeView {
  const levels: BuildNode[][] = [];
  let frontier: BuildNode[] = [root];
  while (frontier.length > 0) {
    levels.push(frontier);
    const next: BuildNode[] = [];
    for (const node of frontier) next.push(...node.children);
    frontier = next;
  }

  const nodes: Record<string, BtreeNodeView> = {};
  levels.forEach((levelNodes, level) => {
    for (const node of levelNodes) {
      nodes[node.id] = {
        id: node.id,
        level,
        keys: node.keys.slice(),
        isLeaf: node.isLeaf,
        childIds: node.children.map((child) => child.id),
        nextId: node.next ? node.next.id : null,
      };
    }
  });

  const leafCount = levels[levels.length - 1]?.length ?? 0;
  const leafSlots = leafCount * (fanout - 1);

  return {
    fanout,
    totalKeys: rows,
    height: levels.length,
    levels: levels.map((levelNodes) => levelNodes.map((node) => node.id)),
    nodesPerLevel: levels.map((levelNodes) => levelNodes.length),
    nodes,
    rootId: root.id,
    leafFill: leafSlots > 0 ? rows / leafSlots : 0,
  };
}

/* ---------------------------------------------------------------- 帧生成 */

const WHY = '分隔键是右子树的最小键，比一次就能整段排除一侧；一层只读一个节点，树高因此直接等于查找要读几个节点。';

function briefKeys(keys: number[]): string {
  if (keys.length <= 8) return keys.join(' | ');
  const head = keys.slice(0, 4).join(' | ');
  const tail = keys.slice(-2).join(' | ');
  return `${head} | … | ${tail}`;
}

function internalNarration(
  level: number,
  keys: number[],
  target: number,
  branch: number,
  width: number,
  childWidth: number,
): string {
  const head = `第 ${level + 1} 层：读到 ${keys.length} 个分隔键 [${briefKeys(keys)}]。`;
  let move: string;
  if (branch === 0) {
    move = `目标 ${target} < ${keys[0]}，走最左子树`;
  } else if (branch === keys.length) {
    move = `目标 ${target} ≥ ${keys[keys.length - 1]}，走最右子树`;
  } else {
    move = `${keys[branch - 1]} ≤ 目标 ${target} < ${keys[branch]}，走第 ${branch + 1} 个子树`;
  }
  return `${head}${move}，候选键从 ${width} 个缩到 ${childWidth} 个。${WHY}`;
}

function leafNarration(
  level: number,
  keys: number[],
  target: number,
  pos: number,
  found: boolean,
  rows: number,
): string {
  const first = keys[0];
  const last = keys[keys.length - 1];
  const head = `第 ${level + 1} 层：到叶子了。这一页存着 ${keys.length} 个键（${first}..${last}）`;
  if (found) {
    return `${head}，目标 ${target} 就在第 ${pos + 1} 个位置——命中。整条路径只读了 ${level + 1} 个节点，表里却有 ${rows} 行。叶子按大小串成链表：点查走一条竖线，范围查询可以横着扫。`;
  }
  let where: string;
  if (pos === 0) where = `比最小的键 ${first} 还小，会插在最前面`;
  else if (pos === keys.length) where = `比最大的键 ${last} 还大，会插在最后面`;
  else where = `夹在 ${keys[pos - 1]} 和 ${keys[pos]} 之间，会插在这里`;
  return `${head}，目标 ${target} 不在里面：它${where}。叶子是最底层，没有更深的节点可去，所以这个键不存在。`;
}

function buildFrames(
  root: BuildNode,
  tree: BtreeTreeView,
  params: BtreeParams,
): BtreeFrame[] {
  const frames: BtreeFrame[] = [];
  const target = params.targetKey;
  let node = root;
  let lo = 1;
  let hi = params.rows;
  let level = 0;
  const visited: string[] = [];
  const ranges: string[] = [];

  for (;;) {
    visited.push(node.id);

    if (node.isLeaf) {
      const first = node.keys[0];
      const last = node.keys[node.keys.length - 1];
      ranges.push(`叶子[${first}..${last}]`);
      const pos = lowerBound(node.keys, target);
      const found = pos < node.keys.length && node.keys[pos] === target;

      frames.push({
        levelIndex: level,
        visitedIds: visited.slice(),
        currentNodeId: node.id,
        path: ranges.join(' → '),
        narration: leafNarration(level, node.keys, target, pos, found, params.rows),
        treeHeight: tree.height,
        nodesPerLevel: tree.nodesPerLevel,
        nodeKeys: node.keys.slice(),
        range: [first, last],
        branchIndex: -1,
        matchIndex: found ? pos : -1,
        found,
        targetKey: target,
        tree,
      });
      break;
    }

    ranges.push(`[${lo}..${hi}]`);
    const branch = childIndex(node.keys, target);
    const childLo = branch === 0 ? lo : node.keys[branch - 1];
    const childHi = branch === node.keys.length ? hi : node.keys[branch] - 1;
    const childWidth = childHi - childLo + 1;

    frames.push({
      levelIndex: level,
      visitedIds: visited.slice(),
      currentNodeId: node.id,
      path: ranges.join(' → '),
      narration: internalNarration(level, node.keys, target, branch, hi - lo + 1, childWidth),
      treeHeight: tree.height,
      nodesPerLevel: tree.nodesPerLevel,
      nodeKeys: node.keys.slice(),
      range: [lo, hi],
      branchIndex: branch,
      matchIndex: -1,
      found: false,
      targetKey: target,
      tree,
    });

    node = node.children[branch];
    lo = childLo;
    hi = childHi;
    level += 1;
  }

  return frames;
}

/* ---------------------------------------------------------------- 出口 */

export function clampFanout(fanout: number): number {
  if (!Number.isFinite(fanout)) return MIN_FANOUT;
  return Math.min(MAX_FANOUT, Math.max(MIN_FANOUT, Math.round(fanout)));
}

function normalizeParams(p: BtreeParams): BtreeParams {
  const fanout = clampFanout(p.fanout);
  const rows = Math.max(1, Math.floor(Number.isFinite(p.rows) ? p.rows : 1));
  const targetKey = Math.floor(Number.isFinite(p.targetKey) ? p.targetKey : 1);
  return { fanout, rows, targetKey };
}

export function buildBtree(p: BtreeParams): PlayableModel<BtreeParams, BtreeFrame> {
  const params = normalizeParams(p);
  const root = buildTree(params.fanout, params.rows);
  const tree = viewTree(root, params.fanout, params.rows);
  const frames = buildFrames(root, tree, params);

  return {
    frames,
    meta: {
      totalSteps: frames.length,
      // 到达叶子那一帧：前面每一帧都只是"还在下探"。
      keyFrames: [Math.max(frames.length - 1, 0)],
      params,
    },
  };
}

/**
 * 只算高度，不建对象。
 *
 * 为什么能 O(rows) 还这么便宜：顺序插入时每一次分裂都发生在"最右路径"上，
 * 其它节点永远冻结。于是只需要记最右路径上每层节点的键数，不用把整棵树
 * 建出来。1,000,000 行也只是 100 万次自增。
 *
 * 分裂规则必须和 buildTree 完全一致，否则这个数会和画出来的树打架：
 *  - 叶子溢出 fanout 个键 → 左 ceil(f/2)、右 f-ceil(f/2)；
 *  - 内部节点溢出 fanout 个键 → 中间键上提，右半 f-floor(f/2)-1 个键。
 */
export function heightOf(fanout: number, rows: number): number {
  const f = clampFanout(fanout);
  const total = Math.max(0, Math.floor(Number.isFinite(rows) ? rows : 0));
  if (total === 0) return 0;

  const maxKeys = f - 1;
  // path[i] = 最右路径上第 i 层节点的键数；path[0] 最初是根（也是叶子）。
  const path: number[] = [0];

  for (let key = 1; key <= total; key++) {
    let i = path.length - 1;
    if (path[i] < maxKeys) {
      path[i] += 1;
      continue;
    }

    // 叶子分裂。
    const leftCount = Math.ceil(f / 2);
    path[i] = f - leftCount;
    i -= 1;

    // 上提的键逐层找位置；到顶就长出新根，树高 +1。
    for (;;) {
      if (i < 0) {
        path.unshift(1);
        break;
      }
      if (path[i] < maxKeys) {
        path[i] += 1;
        break;
      }
      const mid = Math.floor(f / 2);
      path[i] = f - mid - 1;
      i -= 1;
    }
  }

  return path.length;
}

export const DEFAULT_PARAMS: BtreeParams = {
  fanout: 16,
  rows: 2000,
  targetKey: 133,
};
