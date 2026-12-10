import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 统一的 lab 播放器外壳：所有 lab 共用一个，作者只写"第 N 帧画什么"。
 *
 * 为什么不让 lab 自带动画：课堂上讲师要停在任意一帧讲，学员要倒回去看
 * 第二遍。一旦某个 lab 用 requestAnimationFrame 自己跑，就停不住。
 * 所以这里是唯一的时间源。
 *
 * props 用结构化类型而不是 PlayableModel<TParams, TFrame>，是为了让
 * 各 lab 带自己的参数类型时不会被泛型不变性卡住。
 */

const STEP_MS = 1200;

export interface LabShellModel<TFrame> {
  frames: TFrame[];
  meta: {
    totalSteps: number;
    keyFrames: number[];
  };
}

interface LabShellProps<TFrame> {
  model: LabShellModel<TFrame>;
  narration?: string[];
  renderFrame: (frame: TFrame, index: number) => ReactNode;
  /** 参数控件，渲染在播放器上方。 */
  controls?: ReactNode;
  title?: string;
}

export function LabShell<TFrame>({
  model,
  narration,
  renderFrame,
  controls,
  title,
}: LabShellProps<TFrame>) {
  const total = model.frames.length;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (next: number) => setIndex(Math.min(Math.max(next, 0), Math.max(total - 1, 0))),
    [total],
  );

  useEffect(() => {
    if (!playing) return;
    if (index >= total - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setIndex((i) => i + 1), STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, index, total]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPlaying(false);
      go(index - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPlaying(false);
      go(index + 1);
    } else if (e.key === ' ') {
      e.preventDefault();
      setPlaying((p) => !p);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setPlaying(false);
      go(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setPlaying(false);
      go(total - 1);
    }
  };

  const frame = model.frames[index];
  const isKeyFrame = model.meta.keyFrames.includes(index);
  const progress = total <= 1 ? 100 : (index / (total - 1)) * 100;

  return (
    <div className="lab">
      {title ? <div className="lab-title">{title}</div> : null}
      {controls ? <div className="lab-controls">{controls}</div> : null}

      <div
        className="lab-stage"
        ref={boxRef}
        tabIndex={0}
        role="group"
        aria-label={`${title ?? '演示'}：用左右方向键逐帧，空格播放暂停`}
        onKeyDown={onKeyDown}
      >
        {frame === undefined ? (
          <div className="lab-empty">没有可播放的帧</div>
        ) : (
          renderFrame(frame, index)
        )}
      </div>

      <div className="lab-bar">
        <div className="lab-progress" aria-hidden="true">
          <div className="lab-progress-fill" style={{ width: `${progress}%` }} />
          {model.meta.keyFrames.map((k) => (
            <span
              key={k}
              className="lab-progress-key"
              style={{ left: `${total <= 1 ? 0 : (k / (total - 1)) * 100}%` }}
            />
          ))}
        </div>

        <div className="lab-transport">
          <button type="button" onClick={() => { setPlaying(false); go(0); }} aria-label="回到第一帧">
            ⏮
          </button>
          <button
            type="button"
            onClick={() => { setPlaying(false); go(index - 1); }}
            disabled={index === 0}
            aria-label="上一帧"
          >
            ←
          </button>
          <button
            type="button"
            className="lab-play"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? '暂停' : '播放'}
          >
            {playing ? '暂停' : '播放'}
          </button>
          <button
            type="button"
            onClick={() => { setPlaying(false); go(index + 1); }}
            disabled={index >= total - 1}
            aria-label="下一帧"
          >
            →
          </button>
          <span className="lab-counter">
            <span className="mono">{String(index + 1).padStart(2, '0')}</span>
            <span className="lab-counter-sep">/</span>
            <span className="mono">{String(total).padStart(2, '0')}</span>
            {isKeyFrame ? <span className="lab-keyflag">重点帧</span> : null}
          </span>
        </div>

        {narration?.[index] ? (
          <p className="lab-narration">{narration[index]}</p>
        ) : null}
      </div>
    </div>
  );
}
