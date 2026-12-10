import type { PlayableModel } from '../../../contracts';

/**
 * L5 · 浏览器一帧的生命周期 —— 帧生成（纯函数，可测）
 *
 * 这个 lab 只回答一个问题：页面为什么卡。
 *
 * 答案不是"任务多"，而是"该交画面的时候，主线程还没空出来"。
 * 浏览器每一帧有 16ms（60Hz 屏幕的一次 vsync）去跑 JS、算样式、布局、绘制。
 * 它没有权利把一段正在跑的 JS 拦腰截断 —— 这是单线程带来的硬约束，
 * 也是所有卡顿的物理来源。所以模型只做一件事：把一串主线程任务按
 * "开始时刻"摊到一个个 16ms 窗口上，看每一次 vsync 到底有没有交出画面。
 *
 * 三条规则不是简化，是浏览器的真实行为：
 *
 * 1. 只要还没到这一帧的截止时刻，主线程就会接着跑队首的任务。它不知道
 *    下一个任务有多长，所以一帧可能超预算 —— 超了就只能晚到。
 * 2. 任务不切分。一个 80ms 的任务完整算在它开始的那一格里；它跨过的后面
 *    每一个 vsync 都会作废：主线程被占着，没人来做那一帧的绘制。这些作废
 *    的窗口记成 usedMs = 0 的空块，不把 80ms 重复计一遍 —— 否则一根 80ms
 *    的柱子在图上会被算成 144ms，学员会以为任务时长会凭空变长。
 * 3. 超过 jankThresholdMs（50ms）才算卡顿帧。16ms 到 50ms 之间只是迟到：
 *    画面还是出来了，只是和上一帧的间隔变长，眼睛看到的是"顿"一下。
 *    把 17ms 和 80ms 都涂成一个颜色，就等于告诉学员"超过 16 就完蛋"，
 *    这是错的 —— 真正让人感觉到卡的是错过好几个 vsync。
 *
 * 一个显式的取舍：这里不模拟样式 / 布局 / 绘制各自花多久，只算 JS 任务占的
 * 时间。真实浏览器里主线程还要在这些缝隙里做渲染工作，所以真实的卡顿
 * 只会比图上更早、更频繁。这一点写进旁白比藏起来好。
 */

export interface RenderParams extends Record<string, unknown> {
  /** 主线程要按顺序跑完的任务，单位 ms。 */
  tasksMs: number[];
  /** 一帧的时间预算，默认 16ms：60Hz 屏幕的一次 vsync。 */
  frameBudgetMs: number;
  /** 超过这个时长才算卡顿帧，默认 50ms。 */
  jankThresholdMs: number;
}

export type SlotKind = 'idle' | 'ok' | 'late' | 'dropped';

export interface FrameSlot {
  index: number;
  /** 这一帧的窗口从什么时候开始，单位 ms。 */
  scheduledAtMs: number;
  /**
   * 这一帧「开始执行」的任务总时长。
   * 它可以超过 frameBudgetMs：任务不能中途掐断，所以一帧的活干不完就是干不完。
   * 被长任务整段吞掉的帧属于"没有自己的活"，这里是 0，不是 16。
   */
  usedMs: number;
  kind: SlotKind;
  /** 为什么是这种状态。每一格都要能自解释，否则图上就只剩颜色。 */
  reason: string;
}

export interface RenderFrame {
  /** 到这一步为止已经揭示的帧（前缀），index 与数组位置一一对应。 */
  frames: FrameSlot[];
  /** 已经作废的 vsync 数：既包括超时的长任务帧，也包括被它吞掉的空格。 */
  droppedCount: number;
  /** 已揭示的帧里，占用主线程最久的那一帧。 */
  worstMs: number;
  /** 当前正在讲的那一格，等于这一次快照的下标。 */
  currentSlot: number;
  /** 停在这一帧时讲师要开口说的那句话。 */
  narration: string;
}

/* ---------------------------------------------------------------- 小工具 */

/** 毫秒留三位小数：浮点累加会出现 10.000000000000002 这种数字，屏幕上很难看。 */
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

const fmt = (n: number): string => String(r3(n));

interface SlotNote {
  slot: FrameSlot;
  narration: string;
}

/* ---------------------------------------------------------------- 三种格子 */

/** 一帧自己跑了任务：按时 / 迟到 / 卡顿，三选一。 */
function ownerNote(
  index: number,
  scheduledAtMs: number,
  usedMs: number,
  budget: number,
  jank: number,
): SlotNote {
  const frameNo = index + 1;
  const start = `第 ${frameNo} 帧（${fmt(scheduledAtMs)}ms 起）`;

  if (usedMs > jank) {
    return {
      slot: {
        index,
        scheduledAtMs,
        usedMs,
        kind: 'dropped',
        reason: `这一帧要跑 ${fmt(usedMs)}ms，越过 ${fmt(jank)}ms 卡顿阈值 ${fmt(usedMs - jank)}ms：画面没交出来。`,
      },
      narration:
        `${start}：这一帧排进去的任务要 ${fmt(usedMs)}ms，越过 ${fmt(jank)}ms 的卡顿阈值。` +
        `主线程不能把任务拦腰截断，这 ${fmt(usedMs)}ms 里它没空算样式、布局和绘制 —— 屏幕停在上一帧，用户看到的就是"卡死"。`,
    };
  }

  if (usedMs > budget) {
    return {
      slot: {
        index,
        scheduledAtMs,
        usedMs,
        kind: 'late',
        reason: `这一帧要跑 ${fmt(usedMs)}ms，超出 ${fmt(budget)}ms 预算 ${fmt(usedMs - budget)}ms，但没碰到 ${fmt(jank)}ms 卡顿阈值。`,
      },
      narration:
        `${start}：这一帧要跑 ${fmt(usedMs)}ms，超出 ${fmt(budget)}ms 预算 ${fmt(usedMs - budget)}ms。` +
        `浏览器不会为了守住预算把任务掐断，只能等它跑完；这一帧还是画出来了，只是迟到 —— 它和上一帧的间隔一下变长，眼睛看到的就是"顿"了一下。`,
    };
  }

  const slack = r3(budget - usedMs);
  return {
    slot: {
      index,
      scheduledAtMs,
      usedMs,
      kind: 'ok',
      reason:
        slack === 0
          ? `这一帧刚好把 ${fmt(budget)}ms 用满，没超预算。`
          : `这一帧用掉 ${fmt(usedMs)}ms，离 ${fmt(budget)}ms 预算还有 ${fmt(slack)}ms 余量。`,
    },
    narration:
      slack === 0
        ? `${start}：排队的任务刚好把 ${fmt(budget)}ms 用满，一毫秒余量都没剩，但没超 —— 仍然算按时交出画面。`
        : `${start}：这一帧用掉 ${fmt(usedMs)}ms，还剩 ${fmt(slack)}ms 留给样式、布局和绘制。按时上屏。`,
  };
}

/** 被前面那个长任务整段吞掉的 vsync：它本来该画，但主线程没还回来。 */
function swallowedNote(
  index: number,
  scheduledAtMs: number,
  ownerIndex: number,
  ownerUsedMs: number,
): SlotNote {
  const frameNo = index + 1;
  const ownerNo = ownerIndex + 1;
  return {
    slot: {
      index,
      scheduledAtMs,
      usedMs: 0,
      kind: 'dropped',
      reason: `这一帧被第 ${ownerNo} 帧那个 ${fmt(ownerUsedMs)}ms 的任务占着主线程，到点没人来画。`,
    },
    narration:
      `第 ${frameNo} 帧（本该在 ${fmt(scheduledAtMs)}ms 出图）：它本来要画，可主线程还在跑第 ${ownerNo} 帧那个 ${fmt(ownerUsedMs)}ms 的长任务。` +
      `任务不结束，就没人做这一帧的样式、布局和绘制 —— 这一格的时间被整段吞掉，算一次掉帧。`,
  };
}

/** 收尾帧：长任务结束后，主线程第一次空出来，画面终于能更新。 */
function settleNote(
  index: number,
  scheduledAtMs: number,
  freeAtMs: number,
  budget: number,
): SlotNote {
  const frameNo = index + 1;
  const slack = r3(scheduledAtMs + budget - freeAtMs);
  return {
    slot: {
      index,
      scheduledAtMs,
      usedMs: 0,
      kind: 'ok',
      reason: `主线程在 ${fmt(freeAtMs)}ms 才空出来，这一帧剩 ${fmt(slack)}ms 把积压的改动画出来。`,
    },
    narration:
      `第 ${frameNo} 帧（${fmt(scheduledAtMs)}ms 起）：长任务跑完，主线程在第 ${fmt(freeAtMs)}ms 还了回来，这一帧剩下 ${fmt(slack)}ms 把攒下的改动一次画出来。` +
      `用户看到的是：屏幕静止了一整段，然后内容"跳"到新位置 —— 卡顿的体感长度由最长的那一个任务决定，不是所有任务加起来。`,
  };
}

/* ---------------------------------------------------------------- 主函数 */

export function buildRenderTimeline(
  p: RenderParams,
): PlayableModel<RenderParams, RenderFrame> {
  const budget =
    Number.isFinite(p.frameBudgetMs) && p.frameBudgetMs > 0
      ? p.frameBudgetMs
      : DEFAULT_PARAMS.frameBudgetMs;
  const jank =
    Number.isFinite(p.jankThresholdMs) && p.jankThresholdMs > budget
      ? p.jankThresholdMs
      : Math.max(DEFAULT_PARAMS.jankThresholdMs, budget);

  // 0 和负数会让游标原地踏步，直接当成"没有这个任务"。
  const tasks = p.tasksMs.filter((d) => Number.isFinite(d) && d > 0);

  const notes: SlotNote[] = [];

  if (tasks.length === 0) {
    notes.push({
      slot: {
        index: 0,
        scheduledAtMs: 0,
        usedMs: 0,
        kind: 'idle',
        reason: '队列空了：没有新东西要画，浏览器不会为了一帧没有变化的画面重画一遍。',
      },
      narration:
        '没有任务排队，这一帧没有新东西要画 —— 空转不等于掉帧：掉帧是"该画没画成"，这里是"本来就不用画"。',
    });
  } else {
    let cursor = 0;
    let next = 0;

    while (next < tasks.length) {
      const slotIndex = Math.floor(cursor / budget);
      const deadline = (slotIndex + 1) * budget;

      // 浏览器不知道下一个任务有多长：只要还没到这一帧的截止时刻，
      // 它就会把队首的任务拿起来接着跑。任务不能中途掐断，所以这一帧可能超预算。
      let used = 0;
      while (next < tasks.length && cursor < deadline) {
        const d = tasks[next];
        used += d;
        cursor += d;
        next += 1;
      }

      const usedR = r3(used);
      notes.push(ownerNote(slotIndex, slotIndex * budget, usedR, budget, jank));

      // 游标越过了截止时刻 → 中间那些 vsync 窗口被这个任务整段吞掉了。
      // 只把「整个窗口都落在超时段里」的帧记成作废；半截窗口留给下一轮，
      // 因为任务在窗口中间结束，主线程还来得及画（那属于"晚"而不是"没画"）。
      if (cursor > deadline) {
        const lastSwallowed = Math.floor(cursor / budget) - 1;
        for (let k = slotIndex + 1; k <= lastSwallowed; k += 1) {
          notes.push(swallowedNote(k, k * budget, slotIndex, usedR));
        }
      }
    }

    // 时间轴停在"没画出来"的画面上时，补一帧恢复帧。
    // 没有这一帧，学员就看不到画面重新出现的那一刻，会以为卡顿是永久的。
    const last = notes[notes.length - 1].slot;
    if (last.kind === 'dropped') {
      const settleIndex = last.index + 1;
      notes.push(settleNote(settleIndex, settleIndex * budget, r3(cursor), budget));
    }
  }

  // 每一步揭示一格：第 i 步只看得到 0..i 帧，结论也跟着长出来。
  const snapshots: RenderFrame[] = notes.map((note, i) => {
    const visible = notes.slice(0, i + 1).map((n) => n.slot);
    let worstMs = 0;
    for (const s of visible) {
      if (s.usedMs > worstMs) worstMs = s.usedMs;
    }
    return {
      frames: visible,
      droppedCount: visible.filter((s) => s.kind === 'dropped').length,
      worstMs,
      currentSlot: i,
      narration: note.narration,
    };
  });

  // 重点帧：开头、真正跑出问题的那几帧（迟到 / 卡顿）、以及收尾。
  // 被吞掉的空格不单独标 —— 它们是长任务那一帧的后果，讲一次就够。
  const keyFrames: number[] = [0];
  notes.forEach((note, i) => {
    const kind = note.slot.kind;
    if (i > 0 && (kind === 'late' || (kind === 'dropped' && note.slot.usedMs > 0))) {
      keyFrames.push(i);
    }
  });
  const lastIndex = notes.length - 1;
  if (lastIndex > 0 && !keyFrames.includes(lastIndex)) {
    keyFrames.push(lastIndex);
  }

  return {
    frames: snapshots,
    meta: {
      totalSteps: snapshots.length,
      keyFrames,
      // 写回真正生效的参数：界面上那两条阈值线画在哪，必须和这里算的一致。
      params: {
        tasksMs: tasks.slice(),
        frameBudgetMs: budget,
        jankThresholdMs: jank,
      },
    },
  };
}

/** 默认参数：四个 4ms 的小任务刚好铺满第一帧，然后一个 80ms 的长任务把后面几帧一起吃掉。 */
export const DEFAULT_PARAMS: RenderParams = {
  tasksMs: demoTasks(80),
  frameBudgetMs: 16,
  jankThresholdMs: 50,
};

/**
 * 演示用的任务队列。前半段四个 4ms 的任务刚好把一帧铺满，
 * 让学员先看见"正常的一帧长什么样"，再看见长任务砸下来的样子。
 */
export function demoTasks(longTaskMs: number): number[] {
  return [4, 4, 4, 4, longTaskMs, 4, 3, 2];
}
