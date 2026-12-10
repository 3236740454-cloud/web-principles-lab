import { describe, expect, it } from 'vitest';
import { buildBtree, childIndex, heightOf } from './model';
import type { BtreeNodeView, BtreeParams, BtreeTreeView } from './model';

const base: BtreeParams = { fanout: 16, rows: 2000, targetKey: 133 };

type Overrides = Partial<Pick<BtreeParams, 'fanout' | 'rows' | 'targetKey'>>;

function build(overrides: Overrides = {}) {
  return buildBtree({ ...base, ...overrides });
}

function leavesOf(tree: BtreeTreeView): BtreeNodeView[] {
  return (tree.levels[tree.height - 1] ?? []).map((id) => tree.nodes[id]);
}

function subtreeMin(tree: BtreeTreeView, node: BtreeNodeView): number {
  let current = node;
  while (!current.isLeaf) current = tree.nodes[current.childIds[0]];
  return current.keys[0];
}

describe('heightOf：先算高度，不建对象', () => {
  it('四阶、100 行是 5 层（手工推导见注释）', () => {
    // 叶子容量 3（4 阶 → 最多 3 个键）。
    // 键 1..3 撑满第 1 层；插第 4 个键时叶子分成 2+2，新根出现 → 2 层。
    // 第 10 个键把根挤裂 → 3 层；第 28 个键 → 4 层；第 82 个键 → 5 层。
    // 100 个键时仍是 5 层，所以 4 阶 100 行 = 5 层。
    expect(heightOf(4, 100)).toBe(5);
    expect(build({ fanout: 4, rows: 100 }).frames[0].tree.height).toBe(5);
  });

  it('和真实建出来的树逐点一致', () => {
    for (const fanout of [4, 8, 16, 64]) {
      for (const rows of [1, 17, 100, 2000]) {
        const tree = build({ fanout, rows, targetKey: 1 }).frames[0].tree;
        expect(tree.height, `fanout=${fanout} rows=${rows}`).toBe(heightOf(fanout, rows));
      }
    }
  });

  it('一百万行的量级：16 阶 7 层，64 阶 4 层', () => {
    // 正文里"100 万行只要 7 层"引用的就是这两个数。
    expect(heightOf(16, 1_000_000)).toBe(7);
    expect(heightOf(64, 1_000_000)).toBe(4);
  });

  it('零行是空树，零层', () => {
    expect(heightOf(4, 0)).toBe(0);
    expect(heightOf(4, -10)).toBe(0);
  });
});

describe('两个单调性：扇出压高度，行数抬高度', () => {
  it('扇出越大，树只会更矮', () => {
    const heights = [4, 8, 16, 32, 64].map((fanout) => heightOf(fanout, 5000));
    for (let i = 1; i < heights.length; i++) {
      expect(heights[i]).toBeLessThanOrEqual(heights[i - 1]);
    }
    expect(heights[heights.length - 1]).toBeLessThan(heights[0]);
  });

  it('行数越多，树只会更高', () => {
    const heights = [10, 100, 1000, 5000].map((rows) => heightOf(8, rows));
    for (let i = 1; i < heights.length; i++) {
      expect(heights[i]).toBeGreaterThanOrEqual(heights[i - 1]);
    }
    expect(heights[heights.length - 1]).toBeGreaterThan(heights[0]);
  });
});

describe('查找路径 = 树高', () => {
  it('每一帧只下探一层，最后一帧正好是树高', () => {
    const model = build({ fanout: 8, rows: 500, targetKey: 481 });
    const tree = model.frames[0].tree;

    expect(model.frames).toHaveLength(tree.height);
    model.frames.forEach((frame, i) => {
      expect(frame.levelIndex).toBe(i);
      expect(frame.visitedIds).toHaveLength(i + 1);
      expect(frame.visitedIds[frame.visitedIds.length - 1]).toBe(frame.currentNodeId);
    });

    const last = model.frames[model.frames.length - 1];
    expect(last.visitedIds).toHaveLength(tree.height);
    expect(last.found).toBe(true);
    expect(model.meta.keyFrames).toContain(model.frames.length - 1);
  });

  it('候选区间逐层收窄，目标键始终落在区间里', () => {
    const model = build({ fanout: 16, rows: 2000, targetKey: 133 });
    let prevWidth = Number.POSITIVE_INFINITY;

    for (const frame of model.frames) {
      const [lo, hi] = frame.range;
      expect(lo).toBeLessThanOrEqual(frame.targetKey);
      expect(hi).toBeGreaterThanOrEqual(frame.targetKey);
      expect(hi - lo + 1).toBeLessThanOrEqual(prevWidth);
      prevWidth = hi - lo + 1;
    }

    const last = model.frames[model.frames.length - 1];
    expect(last.range[0]).toBe(last.nodeKeys[0]);
    expect(last.range[1]).toBe(last.nodeKeys[last.nodeKeys.length - 1]);
  });

  it('childIndex 的边界：等于分隔键时走右子树', () => {
    const keys = [10, 20, 30];
    expect(childIndex(keys, 9)).toBe(0);
    expect(childIndex(keys, 10)).toBe(1);
    expect(childIndex(keys, 19)).toBe(1);
    expect(childIndex(keys, 20)).toBe(2);
    expect(childIndex(keys, 30)).toBe(3);
    expect(childIndex(keys, 31)).toBe(3);
  });
});

describe('树是真的：所有键都装得下、找得到', () => {
  it('1..rows 里每个键都能命中', () => {
    for (const fanout of [4, 7, 16]) {
      for (let key = 1; key <= 160; key++) {
        const model = build({ fanout, rows: 160, targetKey: key });
        const last = model.frames[model.frames.length - 1];
        expect(last.found, `fanout=${fanout} key=${key}`).toBe(true);
        expect(last.nodeKeys[last.matchIndex]).toBe(key);
      }
    }
  });

  it('叶子恰好装下 1..rows：不重、不漏、有序', () => {
    const rows = 500;
    const tree = build({ fanout: 7, rows, targetKey: 1 }).frames[0].tree;
    const all = leavesOf(tree).flatMap((leaf) => leaf.keys);

    expect(all).toHaveLength(rows);
    expect(all).toEqual(Array.from({ length: rows }, (_, i) => i + 1));
  });

  it('叶子串成有序链表，最后一个没有后继', () => {
    const tree = build({ fanout: 8, rows: 700, targetKey: 1 }).frames[0].tree;
    const leaves = leavesOf(tree);
    expect(leaves.length).toBeGreaterThan(1);

    leaves.forEach((leaf, i) => {
      expect(leaf.isLeaf).toBe(true);
      expect(leaf.nextId).toBe(i === leaves.length - 1 ? null : leaves[i + 1].id);
      if (i > 0) {
        const prev = leaves[i - 1].keys;
        expect(leaf.keys[0]).toBeGreaterThan(prev[prev.length - 1]);
      }
    });
  });

  it('内部节点的分隔键等于右子树的最小键', () => {
    const tree = build({ fanout: 5, rows: 400, targetKey: 1 }).frames[0].tree;
    const internals = Object.values(tree.nodes).filter((node) => !node.isLeaf);
    expect(internals.length).toBeGreaterThan(0);

    for (const node of internals) {
      expect(node.keys).toHaveLength(node.childIds.length - 1);
      for (let i = 1; i < node.keys.length; i++) {
        expect(node.keys[i]).toBeGreaterThan(node.keys[i - 1]);
      }
      node.childIds.forEach((childId, i) => {
        if (i > 0) expect(subtreeMin(tree, tree.nodes[childId])).toBe(node.keys[i - 1]);
      });
    }
  });

  it('同一个参数建两次，结构完全一样', () => {
    const a = build({ fanout: 9, rows: 300 });
    const b = build({ fanout: 9, rows: 300 });
    expect(JSON.stringify(a.frames[0].tree)).toBe(JSON.stringify(b.frames[0].tree));
  });
});

describe('旁白与不存在的键', () => {
  it('内部帧的旁白带目标键和真实分隔键', () => {
    const model = build({ fanout: 8, rows: 300, targetKey: 250 });
    for (const frame of model.frames.slice(0, -1)) {
      expect(frame.narration).toContain(String(frame.targetKey));
      expect(frame.narration).toMatch(/分隔键/);
      const mentioned = frame.nodeKeys.filter((key) => frame.narration.includes(String(key)));
      expect(mentioned.length).toBeGreaterThan(0);
    }
    const leaf = model.frames[model.frames.length - 1];
    expect(leaf.narration).toContain(String(leaf.targetKey));
    expect(leaf.narration).toMatch(/命中/);
  });

  it('查不存在的键时，最后一帧诚实说找不到', () => {
    const model = build({ rows: 200, targetKey: 0 });
    const last = model.frames[model.frames.length - 1];
    expect(last.found).toBe(false);
    expect(last.matchIndex).toBe(-1);
    expect(last.narration).toContain('不在里面');
    expect(model.frames.every((frame) => !frame.found)).toBe(true);
  });

  it('越界参数被夹回合法范围', () => {
    const model = buildBtree({ fanout: 100, rows: 250, targetKey: 999 });
    expect(model.meta.params.fanout).toBe(64);
    expect(model.meta.params.rows).toBe(250);
    expect(model.frames[model.frames.length - 1].found).toBe(false);
  });
});
