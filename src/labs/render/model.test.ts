import { describe, expect, it } from 'vitest';
import {
  buildRenderTimeline,
  DEFAULT_PARAMS,
  demoTasks,
  type FrameSlot,
  type RenderFrame,
} from './model';

/**
 * 这个模型的测试重点不是"帧数对不对"，而是**帧预算的算术**：
 * 80ms 该吃掉几个 vsync、16ms 和 17ms 为什么一个是按时一个是迟到、
 * 被吞掉的那几格到底该不该记成 0ms。这些算错，学员看到的整张图就是错的，
 * 而且错得很像对的。
 */

const build = (tasksMs: number[]) =>
  buildRenderTimeline({ ...DEFAULT_PARAMS, tasksMs });

const finalFrame = (frames: RenderFrame[]): RenderFrame => frames[frames.length - 1];

const kinds = (slots: FrameSlot[]) => slots.map((s) => s.kind);

describe('一帧的生命周期：帧序列与掉帧算术', () => {
  it('任务全都很短（< 1ms）时，一帧都不掉', () => {
    // 20 × 0.5ms = 10ms，一帧就装得下
    const last = finalFrame(build(Array.from({ length: 20 }, () => 0.5)).frames);

    expect(last.frames).toHaveLength(1);
    expect(last.frames[0].kind).toBe('ok');
    expect(last.droppedCount).toBe(0);
  });

  it('一个 80ms 的长任务会吃掉 5 个 vsync 窗口', () => {
    const last = finalFrame(build([80]).frames);

    // 80 / 16 = 5：任务自己那一格 + 被它整段吞掉的 4 格
    expect(last.droppedCount).toBe(5);
    expect(kinds(last.frames)).toEqual([
      'dropped',
      'dropped',
      'dropped',
      'dropped',
      'dropped',
      'ok',
    ]);

    // 被吞掉的格子没有自己的任务，耗时为 0 —— 那 80ms 不能重复计一遍
    expect(last.frames.slice(1, 5).map((s) => s.usedMs)).toEqual([0, 0, 0, 0]);
  });

  it('worstMs 落在最长的那一个任务上', () => {
    const tasks = demoTasks(80);
    const last = finalFrame(build(tasks).frames);

    expect(Math.max(...tasks)).toBe(80);
    expect(last.worstMs).toBe(Math.max(...tasks));
  });

  it('总任务时长越长，帧数越多', () => {
    const one = build([8]);
    const two = build([8, 8, 8, 8]);
    const four = build([8, 8, 8, 8, 8, 8, 8, 8]);

    expect(one.frames).toHaveLength(1);
    expect(two.frames).toHaveLength(2);
    expect(four.frames).toHaveLength(4);
    expect(one.frames.length).toBeLessThan(two.frames.length);
    expect(two.frames.length).toBeLessThan(four.frames.length);
  });

  it('16ms 算按时，17ms 只是迟到，都不掉帧', () => {
    const onBudget = finalFrame(build([16]).frames);
    expect(onBudget.frames[0].kind).toBe('ok');
    expect(onBudget.droppedCount).toBe(0);

    const overBudget = finalFrame(build([17]).frames);
    expect(overBudget.frames[0].kind).toBe('late');
    expect(overBudget.droppedCount).toBe(0);
  });

  it('超过 50ms 才标成卡顿帧，并把它挡住的 vsync 记成空块', () => {
    const last = finalFrame(build([51]).frames);

    expect(last.frames[0].kind).toBe('dropped');

    const swallowed = last.frames.filter((s) => s.kind === 'dropped' && s.usedMs === 0);
    expect(swallowed.length).toBeGreaterThan(0);
    // 空块必须点名是谁把它挡住的，否则图上只剩一个红色空格
    expect(swallowed[0].reason).toContain('51ms');
  });

  it('每一步只揭示到当前帧，下标和位置一一对应', () => {
    const model = build(demoTasks(80));

    expect(model.meta.totalSteps).toBe(model.frames.length);
    model.frames.forEach((snap, i) => {
      expect(snap.currentSlot).toBe(i);
      expect(snap.frames).toHaveLength(i + 1);
      snap.frames.forEach((slot, j) => expect(slot.index).toBe(j));
      expect(snap.droppedCount).toBe(
        snap.frames.filter((s) => s.kind === 'dropped').length,
      );
    });
  });

  it('旁白要点名肇事的长任务，而不是只说「掉帧了」', () => {
    const model = build(demoTasks(80));

    // 第 2 帧就是那个 80ms 的任务；第 3 帧起是被它吞掉的 vsync
    expect(model.frames[1].narration).toContain('80ms');
    expect(model.frames[2].narration).toContain('80ms');
    expect(model.frames[2].narration).toContain('长任务');
  });

  it('关键帧标在开头、长任务那一帧和收尾帧上', () => {
    const model = build(demoTasks(80));

    expect(model.meta.keyFrames).toContain(0);
    expect(model.meta.keyFrames).toContain(1);
    expect(model.meta.keyFrames).toContain(model.frames.length - 1);
  });
});
