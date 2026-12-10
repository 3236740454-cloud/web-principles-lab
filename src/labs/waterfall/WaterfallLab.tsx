import { useMemo, useState } from 'react';
import { LabShell, type LabShellModel } from '../../core/labs/LabShell';
import {
  buildWaterfall,
  DEFAULT_PARAMS,
  WATERFALL_CONTROLS,
  type WaterfallFrame,
  type WaterfallParams,
  type WaterfallPhase,
} from './model';

/**
 * L2 渲染件。只负责「第 N 帧画成什么样」：
 * 播放、暂停、单步、键盘、进度条全部由 LabShell 提供。
 *
 * 这里唯一的状态是「鼠标停在哪一段」，它只影响高亮和下方那段解释，
 * 不参与时间推进 —— 时间只来自 model 的帧。
 */

/** 参数变一次就把播放器重挂载回第一帧：改了网络条件，就该从头看一遍。 */
function paramsKey(p: WaterfallParams): string {
  return [p.rttMs, p.dnsCached ? 1 : 0, p.tlsResumed ? 1 : 0, p.serverMs, p.bodyKb].join('|');
}

function controlHint(id: string): string | undefined {
  return WATERFALL_CONTROLS.find((c) => c.id === id)?.hint;
}

function segmentState(phase: WaterfallPhase, cursorMs: number): 'done' | 'active' | 'pending' {
  const endMs = phase.startMs + phase.durMs;
  if (phase.durMs === 0) return cursorMs >= endMs ? 'done' : 'pending';
  if (cursorMs >= endMs) return 'done';
  if (cursorMs >= phase.startMs) return 'active';
  return 'pending';
}

function axisMarks(phases: WaterfallPhase[]): { ms: number; pct: number }[] {
  const tail = phases[phases.length - 1];
  const total = tail ? tail.startMs + tail.durMs : 0;
  const seen = new Set<number>();
  const marks: { ms: number; pct: number }[] = [];

  for (const phase of phases) {
    for (const ms of [phase.startMs, phase.startMs + phase.durMs]) {
      if (seen.has(ms)) continue;
      seen.add(ms);
      marks.push({ ms, pct: total > 0 ? (ms / total) * 100 : 0 });
    }
  }
  return marks;
}

/* ------------------------------------------------------------------ 一段 */

function Segment({
  phase,
  frame,
  emphasis,
  onHover,
}: {
  phase: WaterfallPhase;
  frame: WaterfallFrame;
  emphasis: 'hover' | 'active' | 'none';
  onHover: (key: string | null) => void;
}) {
  const zero = phase.durMs === 0;
  const state = segmentState(phase, frame.cursorMs);
  const pct = frame.totalMs > 0 ? (phase.durMs / frame.totalMs) * 100 : 0;
  const wide = pct >= 9;
  const ratio = zero
    ? 1
    : Math.min(1, Math.max(0, (frame.cursorMs - phase.startMs) / phase.durMs));

  return (
    <div
      className="wf-seg"
      data-kind={phase.kind}
      data-state={state}
      data-emphasis={emphasis}
      data-zero={zero ? 'true' : undefined}
      style={zero ? undefined : { width: `${pct}%` }}
      onMouseEnter={() => onHover(phase.key)}
      onMouseLeave={() => onHover(null)}
    >
      {zero ? null : (
        <span className="wf-seg-fill" style={{ width: `${ratio * 100}%` }} aria-hidden="true" />
      )}
      {wide ? <span className="wf-seg-label">{phase.label}</span> : null}
      {wide && !zero ? <span className="wf-seg-ms">{phase.durMs}ms</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ 时间轴 */

function WaterfallTimeline({
  frame,
  hoverKey,
  onHover,
}: {
  frame: WaterfallFrame;
  hoverKey: string | null;
  onHover: (key: string | null) => void;
}) {
  const shown = frame.phases.find((p) => p.key === (hoverKey ?? frame.activeKey)) ?? null;
  const marks = axisMarks(frame.phases);

  return (
    <div className="wf">
      <div className="wf-head">
        <span className="wf-stat">
          合计 <strong className="mono">{frame.totalMs}ms</strong>
        </span>
        <span className="wf-stat">
          光标 <strong className="mono">{frame.cursorMs}ms</strong>
        </span>
      </div>

      <div
        className="wf-track"
        role="img"
        aria-label={`一条请求的五段耗时，合计 ${frame.totalMs} 毫秒，光标停在 ${frame.cursorMs} 毫秒`}
      >
        {frame.phases.map((phase) => (
          <Segment
            key={phase.key}
            phase={phase}
            frame={frame}
            emphasis={
              phase.key === hoverKey ? 'hover' : phase.key === frame.activeKey ? 'active' : 'none'
            }
            onHover={onHover}
          />
        ))}
      </div>

      <div className="wf-axis" aria-hidden="true">
        {marks.map((m) => (
          <span key={`${m.ms}-${m.pct}`} className="wf-mark" style={{ left: `${m.pct}%` }}>
            {m.ms}
          </span>
        ))}
      </div>

      {shown ? (
        <div className="wf-detail" data-kind={shown.kind}>
          <div className="wf-detail-head">
            <span className="wf-detail-label">{shown.label}</span>
            <span className="wf-detail-span mono">
              {shown.startMs}–{shown.startMs + shown.durMs}ms
            </span>
            <span className="wf-detail-dur mono">{shown.durMs}ms</span>
          </div>
          <p className="wf-detail-why">{shown.why}</p>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ 控件 */

function RangeField({
  id,
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const inputId = `wf-${id}`;
  const hint = controlHint(id);

  return (
    <div className="wf-field">
      <label className="wf-field-label" htmlFor={inputId}>
        {label}
      </label>
      <div className="wf-field-input">
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="wf-field-value mono">
          {value}
          {unit}
        </span>
      </div>
      {hint ? <span className="wf-field-hint">{hint}</span> : null}
    </div>
  );
}

function ToggleField({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const inputId = `wf-${id}`;
  const hint = controlHint(id);

  return (
    <div className="wf-field wf-field-check">
      <div className="wf-check">
        <input
          id={inputId}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <label htmlFor={inputId}>{label}</label>
      </div>
      {hint ? <span className="wf-field-hint">{hint}</span> : null}
    </div>
  );
}

function WaterfallControls({
  params,
  onPatch,
}: {
  params: WaterfallParams;
  onPatch: (next: Partial<WaterfallParams>) => void;
}) {
  return (
    <div className="wf-ctl">
      <RangeField
        id="rttMs"
        label="一个来回（RTT）"
        value={params.rttMs}
        min={20}
        max={300}
        step={10}
        unit="ms"
        onChange={(rttMs) => onPatch({ rttMs })}
      />
      <RangeField
        id="serverMs"
        label="服务端处理"
        value={params.serverMs}
        min={0}
        max={400}
        step={10}
        unit="ms"
        onChange={(serverMs) => onPatch({ serverMs })}
      />
      <RangeField
        id="bodyKb"
        label="响应体大小"
        value={params.bodyKb}
        min={8}
        max={2000}
        step={8}
        unit="KB"
        onChange={(bodyKb) => onPatch({ bodyKb })}
      />
      <ToggleField
        id="dnsCached"
        label="DNS 命中缓存"
        checked={params.dnsCached}
        onChange={(dnsCached) => onPatch({ dnsCached })}
      />
      <ToggleField
        id="tlsResumed"
        label="TLS 会话复用"
        checked={params.tlsResumed}
        onChange={(tlsResumed) => onPatch({ tlsResumed })}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ 出口 */

export interface WaterfallLabProps {
  /** 外部构建好的帧序列。省略时用内置参数面板现场构建。 */
  model?: LabShellModel<WaterfallFrame>;
}

export function WaterfallLab({ model }: WaterfallLabProps = {}) {
  const [params, setParams] = useState<WaterfallParams>(DEFAULT_PARAMS);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const built = useMemo(() => buildWaterfall(params), [params]);
  const active = model ?? built;
  const narration = useMemo(() => active.frames.map((f) => f.narration), [active]);

  const onPatch = (next: Partial<WaterfallParams>) =>
    setParams((cur) => ({ ...cur, ...next }));

  return (
    <LabShell
      key={model ? 'external' : paramsKey(params)}
      model={active}
      narration={narration}
      controls={model ? undefined : <WaterfallControls params={params} onPatch={onPatch} />}
      renderFrame={(frame: WaterfallFrame) => (
        <WaterfallTimeline frame={frame} hoverKey={hoverKey} onHover={setHoverKey} />
      )}
    />
  );
}
