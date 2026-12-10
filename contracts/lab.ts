/**
 * C2 · Lab 契约（可停的时间机器）
 *
 * 教室里最真实的需求：讲师要停在任意一帧讲，学员要倒回去看第二遍。
 * 所以 lab 不是自由动画，而是「确定性帧序列 + 手动步进」。
 *
 * 硬约束：lab 内不许用 requestAnimationFrame 做视觉推进，
 * 自动播放只能由统一的 LabShell 按固定间隔调 nextFrame。
 * 违反这条，"暂停讲解"就做不到，`prefers-reduced-motion` 也无从降级。
 */

export type LabId = 'handshake' | 'waterfall' | 'btree' | 'lsm' | 'render';

export interface PlayableModel<TParams extends Record<string, unknown>, TFrame> {
  /** 纯函数生成，可测试、可导出、可回放。 */
  frames: TFrame[];
  meta: {
    totalSteps: number;
    /** 值得停顿讲解的帧下标，LabShell 会标记成"重点帧"。 */
    keyFrames: number[];
    params: TParams;
  };
}

/* ---------------------------------------------------------------- controls */

export type ControlSpec =
  | {
      id: string;
      kind: 'toggle';
      label: string;
      default: boolean;
      hint?: string;
    }
  | {
      id: string;
      kind: 'select';
      label: string;
      default: string;
      options: { value: string; label: string }[];
      hint?: string;
    }
  | {
      id: string;
      kind: 'range';
      label: string;
      default: number;
      min: number;
      max: number;
      step: number;
      unit?: string;
      hint?: string;
    }
  | {
      id: string;
      kind: 'button';
      label: string;
      /** 由 LabShell 转成对 build 的 params 覆盖或一次性动作。 */
      action: string;
      hint?: string;
    };

/**
 * 一个 lab 的静态描述。渲染由 LabShell 统一负责：
 * 控件渲染、上一步/下一步/播放/暂停/重置、键盘支持、帧指示器、
 * 减弱动效下的行为，全部由 core 提供，lab 作者只写 build 与 renderFrame。
 */
export interface LabDescriptor<TParams extends Record<string, unknown>, TFrame> {
  id: LabId;
  title: string;
  subtitle: string;
  /** 这个 lab 让人明白的那一句话。 */
  takeaway: string;
  controls: ControlSpec[];
  build: (params: TParams) => PlayableModel<TParams, TFrame>;
  /**
   * 帧下标对应的讲解旁白。缺失即不显示。
   * 这是"停在这一帧让讲师开口"的抓手，不是字幕。
   */
  narration?: string[];
}
