import { Fragment, useMemo, useState } from 'react';
import { LabShell } from '../../core/labs/LabShell';
import type { LabShellModel } from '../../core/labs/LabShell';
import {
  buildBtree,
  childIndex,
  DEFAULT_PARAMS,
  heightOf,
  MAX_FANOUT,
  MIN_FANOUT,
  type BtreeFrame,
  type BtreeNodeView,
  type BtreeParams,
  type BtreeTreeView,
} from './model';

/**
 * 渲染件只做一件事：把 model 算好的一帧画成"一层一行"的树。
 *
 * 为什么把树按层横排、而不是画成上窄下宽的二叉树：B+ 树的重点不是形状，
 * 是"每层有扇出个分叉，所以高度很低"。横排能让每层的节点数直接可见，
 * 也方便把 4 阶和 64 阶的差别摆在同一块屏幕上。
 *
 * 所有状态都留在 model 里：换扇出/行数/查找键 = 重新建树 + 重新算帧，
 * 交给 LabShell 的播放/单步去走。
 */

export interface BtreeLabProps {
  /** 宿主传进来的现成模型。不传时组件自己建树并接管控件（当前 app 就是这样用）。 */
  model?: LabShellModel<BtreeFrame>;
}

/** 单层最多显示多少个节点；超出部分用省略计数，避免 64 阶把屏幕撑爆。 */
const MAX_VISIBLE = 14;

/**
 * 100 万行只需要几层？这个数在拖动扇出滑杆时会反复用到，
 * 而 heightOf 要跑 100 万次自增。按扇出缓存，16 个可能值各算一次。
 */
const millionHeightCache = new Map<number, number>();

function millionHeightFor(fanout: number): number {
  const cached = millionHeightCache.get(fanout);
  if (cached !== undefined) return cached;
  const height = heightOf(fanout, 1_000_000);
  millionHeightCache.set(fanout, height);
  return height;
}

export function BtreeLab({ model: injected }: BtreeLabProps = {}) {
  const [params, setParams] = useState<BtreeParams>(DEFAULT_PARAMS);
  const built = useMemo(() => buildBtree(params), [params]);
  const model = injected ?? built;
  const tree = model.frames[0]?.tree;

  const millionHeight = tree ? millionHeightFor(tree.fanout) : 0;
  const narration = useMemo(() => model.frames.map((frame) => frame.narration), [model]);
  const controls = injected ? null : <BtreeControls params={params} onChange={setParams} />;

  return (
    <LabShell
      // LabShell 的帧下标不会随 model 变短而收敛，换参数时用 key 重新挂载，
      // 否则会把旧下标对到新帧数组上，直接白屏。
      key={injected ? 'injected' : `${params.fanout}-${params.rows}-${params.targetKey}`}
      title={`B+ 树查找 · ${tree ? tree.fanout : params.fanout} 阶`}
      model={model}
      narration={narration}
      controls={controls}
      renderFrame={(frame) => <FrameStage frame={frame} millionHeight={millionHeight} />}
    />
  );
}

function BtreeControls({
  params,
  onChange,
}: {
  params: BtreeParams;
  onChange: (next: BtreeParams) => void;
}) {
  const target = Math.min(Math.max(1, params.targetKey), params.rows);

  return (
    <>
      <label className="lab-ctl bt-ctl">
        扇出
        <input
          type="range"
          min={MIN_FANOUT}
          max={MAX_FANOUT}
          step={4}
          value={params.fanout}
          onChange={(event) => {
            onChange({ ...params, fanout: Number(event.currentTarget.value), targetKey: target });
          }}
        />
        <span className="bt-ctl-value">{params.fanout} 阶</span>
      </label>
      <label className="lab-ctl bt-ctl">
        行数
        <input
          type="range"
          min={100}
          max={5000}
          step={100}
          value={params.rows}
          onChange={(event) => {
            const rows = Number(event.currentTarget.value);
            onChange({ ...params, rows, targetKey: Math.min(target, rows) });
          }}
        />
        <span className="bt-ctl-value">{params.rows.toLocaleString()}</span>
      </label>
      <label className="lab-ctl bt-ctl">
        查找键
        <input
          type="range"
          min={1}
          max={params.rows}
          step={1}
          value={target}
          onChange={(event) => {
            onChange({ ...params, targetKey: Number(event.currentTarget.value) });
          }}
        />
        <span className="bt-ctl-value">#{target}</span>
      </label>
    </>
  );
}

function FrameStage({ frame, millionHeight }: { frame: BtreeFrame; millionHeight: number }) {
  const tree = frame.tree;
  const current = tree.nodes[frame.currentNodeId];
  const leafCount = tree.nodesPerLevel[tree.height - 1] ?? 0;
  const fillPercent = Math.round(tree.leafFill * 100);
  // 理想平衡二叉树：n 个键、每个节点 1 个键，高度 ≈ log2(n+1) 向上取整。
  const bstHeight = tree.totalKeys > 0 ? Math.ceil(Math.log2(tree.totalKeys + 1)) : 0;

  return (
    <div className="bt-stage">
      <header className="bt-head">
        <span className="bt-target">
          查找键 <b>{frame.targetKey}</b>
        </span>
        <span className="bt-head-path">{frame.path}</span>
      </header>

      <div className="bt-legend" aria-hidden="true">
        <span className="bt-dot is-current" /> 当前
        <span className="bt-dot is-visited" /> 已读
        <span className="bt-dot is-ahead" /> 下一步
      </div>

      <div className="bt-tree">
        {tree.levels.map((_, level) => (
          <LevelRow key={level} tree={tree} level={level} frame={frame} />
        ))}
      </div>

      <FocusStrip frame={frame} node={current} />

      <p className="bt-verdict">
        <b>树高 {tree.height} 层</b>，装下 {tree.totalKeys.toLocaleString()} 行；如果按同样的扇出攒到
        <b> 100 万行</b>，也只需要 <b>{millionHeight} 层</b>。这条路径读完 {frame.visitedIds.length} 个节点，
        走到底一共 {tree.height} 个。
      </p>

      <ul className="bt-stats">
        <li>每层节点数：{tree.nodesPerLevel.join(' → ')}</li>
        <li>
          叶子 {leafCount} 个，使用率 {fillPercent}%。顺序插进去是最坏情况，每次分裂只把一半留给新页；
          换随机顺序或批量装载能填得更满
        </li>
        <li>
          对照：理想平衡的二叉树要约 {bstHeight} 层。B+ 树一层有 {tree.fanout} 个分叉，二叉树只有 2 个
        </li>
      </ul>
    </div>
  );
}

function LevelRow({
  tree,
  level,
  frame,
}: {
  tree: BtreeTreeView;
  level: number;
  frame: BtreeFrame;
}) {
  const ids = tree.levels[level] ?? [];
  const focus = nodeIdAtLevel(tree, level, frame.targetKey) ?? ids[0];
  const win = windowOf(ids, focus, MAX_VISIBLE);
  const visited = new Set(frame.visitedIds);
  const label =
    level === 0 && level === tree.height - 1
      ? '根 · 叶'
      : level === 0
        ? '根'
        : level === tree.height - 1
          ? '叶'
          : '中间';

  return (
    <div className={level === frame.levelIndex ? 'bt-level is-active' : 'bt-level'}>
      <div className="bt-level-label">
        L{level} {label}
        <span>{tree.nodesPerLevel[level]} 个</span>
      </div>
      <div className="bt-level-row">
        {win.before > 0 ? <span className="bt-omit">← {win.before} 个</span> : null}
        {win.ids.map((id, i) => {
          const node = tree.nodes[id];
          const prev = i > 0 ? tree.nodes[win.ids[i - 1]] : null;
          const isVisited = visited.has(id);
          const isCurrent = id === frame.currentNodeId;
          const isAhead = !isVisited && id === focus;

          return (
            <Fragment key={id}>
              {node.isLeaf && prev && prev.nextId === id ? (
                <span className="bt-link" aria-hidden="true" />
              ) : null}
              <span
                className={nodeClass(node, isCurrent, isVisited, isAhead)}
                title={nodeTitle(node)}
              >
                {nodeBrief(node)}
              </span>
            </Fragment>
          );
        })}
        {win.after > 0 ? <span className="bt-omit">{win.after} 个 →</span> : null}
      </div>
    </div>
  );
}

function FocusStrip({ frame, node }: { frame: BtreeFrame; node: BtreeNodeView }) {
  const isLeaf = node.isLeaf;

  return (
    <div className="bt-focus">
      <div className="bt-focus-label">
        当前节点：{isLeaf ? '叶子' : `第 ${frame.levelIndex + 1} 层内部节点`} · 键 {node.keys.length} 个
        {isLeaf ? '' : ' · ▼ 指向被选中的子树'}
      </div>
      <div className="bt-cells">
        {isLeaf ? null : <Gap chosen={frame.branchIndex === 0} />}
        {node.keys.map((key, index) => {
          const isHit = isLeaf && frame.matchIndex === index;
          return (
            <Fragment key={key}>
              <span className={isHit ? 'bt-cell is-hit' : 'bt-cell'}>{key}</span>
              {isLeaf ? null : <Gap chosen={frame.branchIndex === index + 1} />}
            </Fragment>
          );
        })}
      </div>
      <div className="bt-focus-note">
        {isLeaf
          ? frame.found
            ? `目标 ${frame.targetKey} 命中第 ${(frame.matchIndex ?? 0) + 1} 个键，叶子是最后一站。`
            : `目标 ${frame.targetKey} 不在这页；叶子下面没有节点，所以这个键不存在。`
          : '分隔键就是右子树的最小键：目标落在两个键的缝里，那条缝就是下一步要读的子树。'}
      </div>
    </div>
  );
}

function Gap({ chosen }: { chosen: boolean }) {
  return (
    <span className={chosen ? 'bt-gap is-chosen' : 'bt-gap'} aria-hidden="true">
      {chosen ? '▼' : '·'}
    </span>
  );
}

/* ---------------------------------------------------------------- 小工具 */

/** 从根按目标键往下走 level 步，得到该层"应该被读"的节点。 */
function nodeIdAtLevel(tree: BtreeTreeView, level: number, target: number): string | null {
  if (level < 0 || level >= tree.height) return null;
  let node = tree.nodes[tree.rootId];
  for (let depth = 0; depth < level; depth += 1) {
    if (node.isLeaf || node.childIds.length === 0) return null;
    const index = childIndex(node.keys, target);
    const childId = node.childIds[Math.min(index, node.childIds.length - 1)];
    node = tree.nodes[childId];
  }
  return node.id;
}

/** 以焦点节点为中心，只取一层里的一小段；返回窗口两侧被藏起来的数量。 */
function windowOf(
  ids: string[],
  focus: string,
  max: number,
): { ids: string[]; before: number; after: number } {
  const total = ids.length;
  if (total <= max) return { ids, before: 0, after: 0 };

  const index = ids.indexOf(focus);
  const half = Math.floor(max / 2);
  let start = (index >= 0 ? index : 0) - half;
  if (start < 0) start = 0;
  if (start + max > total) start = total - max;
  const end = start + max;

  return { ids: ids.slice(start, end), before: start, after: total - end };
}

function nodeBrief(node: BtreeNodeView): string {
  const keys = node.keys;
  if (keys.length === 0) return '空';
  if (keys.length <= 3) return keys.join(' ');
  return `${keys[0]} … ${keys[keys.length - 1]}`;
}

function nodeTitle(node: BtreeNodeView): string {
  const first = node.keys[0];
  const last = node.keys[node.keys.length - 1];
  const kind = node.isLeaf ? '叶子' : '内部节点';
  return `${kind} · ${node.keys.length} 个键 · ${first}..${last}`;
}

function nodeClass(
  node: BtreeNodeView,
  isCurrent: boolean,
  isVisited: boolean,
  isAhead: boolean,
): string {
  const parts = ['bt-node'];
  if (node.isLeaf) parts.push('is-leaf');
  if (isVisited) parts.push('is-visited');
  if (isCurrent) parts.push('is-current');
  if (isAhead) parts.push('is-ahead');
  return parts.join(' ');
}
