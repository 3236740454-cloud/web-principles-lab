import { useMemo, useState } from 'react';
import type { PlayableModel } from '../../../contracts';
import { LabShell } from '../../core/labs/LabShell';
import {
  buildRenderTimeline,
  DEFAULT_PARAMS,
  demoTasks,
  type FrameSlot,
  type RenderFrame,
  type RenderParams,
} from './model';

/**
 * L5 渲染件。只负责"第 N 步画成什么样"：帧序列、结论、旁白全部来自 model，
 * 播放 / 暂停 / 单步 / 跳帧由 LabShell 提供。这里一行 time 推进都没有 ——
 * 没有 rAF、没有定时器，每一格都是纯函数一次算好的。
 */

/** 长任务的候选值。8ms 自己不吃预算，24ms 让一帧迟到，80ms 直接吞掉几格。 */
const LONG_TASK_CHOICES = [8, 24, 80];

/** 默认长任务：和 DEFAULT_PARAMS 里的演示队列保持一致。 */
const DEFAULT_LONG_TASK_MS = 80;

const fmt = (n: number): string =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);

interface RenderLabProps {
  /**
   * 外部（注册表 / 章节）给的模型。不传就地按控件建一个：
   * 注册表里的 ComponentType 不接受必填 props，所以这里必须是可选的。
   */
  model?: PlayableModel<RenderParams, RenderFrame>;
}

export function RenderLab({ model }: RenderLabProps = {}) {
  const [longTaskMs, setLongTaskMs] = useState<number>(DEFAULT_LONG_TASK_MS);

  const local = useMemo(
    () => buildRenderTimeline({ ...DEFAULT_PARAMS, tasksMs: demoTasks(longTaskMs) }),
    [longTaskMs],
  );

  const active = model ?? local;
  const narration = active.frames.map((f) => f.narration);
  const budget = active.meta.params.frameBudgetMs;
  const jank = active.meta.params.jankThresholdMs;

  // 纵轴上限固定用整条时间轴的最差帧来算，不看当前这一步：
  // 否则每按一次下一步，柱子都会重新缩放，前后两帧的高度就没法比较了。
  const worstOverall = active.frames[active.frames.length - 1].worstMs;
  const scaleMax = Math.max(jank * 1.2, worstOverall * 1.1, budget * 3, 1);
  const pct = (ms: number): number => Math.min(100, (ms / scaleMax) * 100);

  const budgetPct = pct(budget);
  const jankPct = pct(jank);

  const isSwamped = (slot: FrameSlot): boolean =>
    slot.kind === 'dropped' && slot.usedMs === 0;

  return (
    <LabShell
      model={active}
      narration={narration}
      controls={
        model ? undefined : (
          <div className="lab-ctl">
            <label htmlFor="rd-long-task">主线程里塞一个多长的任务</label>
            <select
              id="rd-long-task"
              value={longTaskMs}
              onChange={(e) => setLongTaskMs(Number(e.target.value))}
            >
              {LONG_TASK_CHOICES.map((ms) => (
                <option key={ms} value={ms}>
                  {ms} ms
                </option>
              ))}
            </select>
            <span className="lab-ctl-hint">
              8ms 自己不吃预算，但它和后面排队的任务挤在同一帧，这一帧照样会超。
            </span>
          </div>
        )
      }
      renderFrame={(frame: RenderFrame) => (
        <div className="rd">
          <div className="rd-head">
            <p className="rd-verdict">
              共{' '}
              <span className="rd-num mono">{frame.frames.length}</span> 帧，掉{' '}
              <span
                className={`rd-num mono ${frame.droppedCount > 0 ? 'is-bad' : 'is-good'}`}
              >
                {frame.droppedCount}
              </span>{' '}
              帧，最差一帧 <span className="rd-num mono">{fmt(frame.worstMs)}</span> ms
            </p>
            <p className="rd-meta mono">
              预算 {fmt(budget)}ms · 卡顿阈值 {fmt(jank)}ms · 每格 = 一次 vsync
            </p>
          </div>

          <div className="rd-legend">
            <span className="rd-legend-item">
              <span className="rd-sw is-ok" aria-hidden="true" />
              按时
            </span>
            <span className="rd-legend-item">
              <span className="rd-sw is-late" aria-hidden="true" />
              迟到（超预算，但画出来了）
            </span>
            <span className="rd-legend-item">
              <span className="rd-sw is-dropped" aria-hidden="true" />
              卡顿帧（超 50ms）
            </span>
            <span className="rd-legend-item">
              <span className="rd-sw is-swamped" aria-hidden="true" />
              被长任务吞掉的 vsync
            </span>
            <span className="rd-legend-item">
              <span className="rd-sw is-line" aria-hidden="true" />
              虚线 = 预算 / 卡顿阈值
            </span>
          </div>

          <div className="rd-plot">
            <div className="rd-cols">
              {frame.frames.map((slot) => {
                const swamped = isSwamped(slot);
                const height = swamped ? budgetPct : pct(slot.usedMs);
                const classes = [
                  'rd-slot',
                  `is-${slot.kind}`,
                  swamped ? 'is-swamped' : '',
                  slot.index === frame.currentSlot ? 'is-current' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <div
                    key={slot.index}
                    className={classes}
                    title={slot.reason}
                    aria-label={`第 ${slot.index + 1} 帧：${slot.reason}`}
                  >
                    <div className="rd-bar" style={{ height: `${height}%` }} />
                  </div>
                );
              })}
            </div>

            <div className="rd-line is-budget" style={{ bottom: `${budgetPct}%` }}>
              <span className="rd-line-tag is-budget">{fmt(budget)}ms 预算</span>
            </div>
            <div className="rd-line is-jank" style={{ bottom: `${jankPct}%` }}>
              <span className="rd-line-tag is-jank">{fmt(jank)}ms 卡顿阈值</span>
            </div>
          </div>

          <div className="rd-caps">
            {frame.frames.map((slot) => {
              const swamped = isSwamped(slot);
              return (
                <div
                  key={slot.index}
                  className={[
                    'rd-cap',
                    swamped ? 'is-swamped' : '',
                    slot.index === frame.currentSlot ? 'is-current' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className="rd-cap-idx">#{slot.index + 1}</span>
                  <span className="rd-cap-ms">
                    {swamped ? '被占' : slot.kind === 'idle' ? '空转' : `${fmt(slot.usedMs)}ms`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    />
  );
}
