import { describe, expect, it } from 'vitest';
import {
  buildWaterfall,
  DEFAULT_PARAMS,
  estimateDownloadMs,
  type WaterfallFrame,
  type WaterfallParams,
  type WaterfallPhase,
} from './model';

/**
 * 这里测的不是「帧数对不对」，是**时间轴上的算术关系**。
 * 如果 RTT 和某一段对不上，学员看到的那条瀑布就是错的，而且看不出来 ——
 * 一条画得很漂亮的假瀑布比没有更糟。
 */

const base: WaterfallParams = {
  ...DEFAULT_PARAMS,
  rttMs: 60,
  dnsCached: false,
  tlsResumed: false,
  serverMs: 120,
  bodyKb: 96,
};

function phaseOf(frames: WaterfallFrame[], kind: WaterfallPhase['kind']): WaterfallPhase {
  const found = frames[0]?.phases.find((p) => p.kind === kind);
  if (!found) throw new Error(`帧里没有 ${kind} 阶段`);
  return found;
}

function lastFrame(frames: WaterfallFrame[]): WaterfallFrame {
  const f = frames[frames.length - 1];
  if (!f) throw new Error('一帧都没有');
  return f;
}

describe('HTTP 请求瀑布 · 时间轴', () => {
  it('每一帧的总时长都等于各阶段之和（不许有账外时间）', () => {
    const model = buildWaterfall(base);
    expect(model.frames.length).toBeGreaterThan(0);
    for (const frame of model.frames) {
      const sum = frame.phases.reduce((acc, p) => acc + p.durMs, 0);
      expect(frame.totalMs).toBe(sum);
      const tail = frame.phases[frame.phases.length - 1];
      expect(tail.startMs + tail.durMs).toBe(frame.totalMs);
    }
    expect(model.meta.totalSteps).toBe(model.frames.length);
  });

  it('分段首尾相接，没有空隙也没有重叠', () => {
    const phases = buildWaterfall(base).frames[0].phases;
    expect(phases[0].startMs).toBe(0);
    for (let i = 1; i < phases.length; i += 1) {
      const prev = phases[i - 1];
      expect(phases[i].startMs).toBe(prev.startMs + prev.durMs);
    }
  });

  it('DNS 命中缓存省掉整整一个 RTT，且那一段变成 0ms', () => {
    const miss = buildWaterfall({ ...base, dnsCached: false });
    const hit = buildWaterfall({ ...base, dnsCached: true });

    expect(phaseOf(miss.frames, 'dns').durMs).toBe(base.rttMs);
    expect(phaseOf(hit.frames, 'dns').durMs).toBe(0);
    expect(lastFrame(miss.frames).totalMs - lastFrame(hit.frames).totalMs).toBe(base.rttMs);
  });

  it('TLS 会话复用把两个来回压成一个，总时长跟着少一个 RTT', () => {
    const full = buildWaterfall({ ...base, tlsResumed: false });
    const resumed = buildWaterfall({ ...base, tlsResumed: true });

    expect(phaseOf(full.frames, 'tls').durMs).toBe(base.rttMs * 2);
    expect(phaseOf(resumed.frames, 'tls').durMs).toBe(base.rttMs);
    expect(lastFrame(resumed.frames).totalMs).toBe(lastFrame(full.frames).totalMs - base.rttMs);
  });

  it('RTT 翻倍，握手相关三段（DNS / TCP / TLS）也跟着翻倍', () => {
    const slow = buildWaterfall({ ...base, rttMs: 50 });
    const slower = buildWaterfall({ ...base, rttMs: 100 });
    const kinds: WaterfallPhase['kind'][] = ['dns', 'tcp', 'tls'];

    for (const kind of kinds) {
      const a = phaseOf(slow.frames, kind).durMs;
      const b = phaseOf(slower.frames, kind).durMs;
      expect(a).toBeGreaterThan(0);
      expect(b).toBe(a * 2);
    }
  });

  it('首字节至少要吃掉一个往返：服务端再快也不能是 0ms', () => {
    const instant = buildWaterfall({ ...base, serverMs: 0 });
    expect(phaseOf(instant.frames, 'ttfb').durMs).toBe(base.rttMs);

    const slowServer = buildWaterfall({ ...base, serverMs: 300 });
    expect(phaseOf(slowServer.frames, 'ttfb').durMs).toBe(300 + base.rttMs);
  });

  it('光标单调向前，最后一帧停在总时长的终点', () => {
    const model = buildWaterfall(base);
    let prev = -1;
    for (const frame of model.frames) {
      expect(frame.cursorMs).toBeGreaterThanOrEqual(prev);
      prev = frame.cursorMs;
    }
    expect(lastFrame(model.frames).cursorMs).toBe(model.frames[0].totalMs);
  });

  it('关键帧全部落在阶段终点，且每个阶段都有一个关键帧', () => {
    const model = buildWaterfall(base);
    const ends = new Set(
      model.frames[0].phases.map((p) => p.startMs + p.durMs),
    );

    for (const idx of model.meta.keyFrames) {
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(model.frames.length);
      expect(ends.has(model.frames[idx].cursorMs)).toBe(true);
    }

    for (const phase of model.frames[0].phases) {
      const end = phase.startMs + phase.durMs;
      const covered = model.meta.keyFrames.some((idx) => model.frames[idx].cursorMs === end);
      expect(covered).toBe(true);
    }
  });

  it('0ms 的阶段只产出一帧（它没有进入和完成两个状态）', () => {
    const miss = buildWaterfall({ ...base, dnsCached: false });
    const hit = buildWaterfall({ ...base, dnsCached: true });
    expect(miss.frames.length - hit.frames.length).toBe(1);
  });

  it('下载不是线性的：体积翻倍，耗时不到翻倍', () => {
    const small = estimateDownloadMs(10, base.rttMs);
    const big = estimateDownloadMs(20, base.rttMs);
    const huge = estimateDownloadMs(2000, base.rttMs);

    expect(big.ms).toBeGreaterThan(small.ms);
    // 小文件几乎全程在慢启动里，所以毫秒数远高于按带宽均摊的想象值
    expect(big.ms / small.ms).toBeLessThan(2);
    // 大文件摊薄了慢启动，比值会接近线性，但还是低于 2
    expect(huge.ms / estimateDownloadMs(1000, base.rttMs).ms).toBeLessThan(2);
  });

  it('每段都能指着讲：label 与 why 都不为空，旁白与 activeKey 都指向真实阶段', () => {
    const model = buildWaterfall(base);
    const keys = new Set(model.frames[0].phases.map((p) => p.key));

    for (const phase of model.frames[0].phases) {
      expect(phase.label.length).toBeGreaterThan(0);
      expect(phase.why.length).toBeGreaterThan(20);
    }

    for (const frame of model.frames) {
      expect(frame.narration.length).toBeGreaterThan(10);
      expect(frame.activeKey === null || keys.has(frame.activeKey)).toBe(true);
    }
  });

  it('参数被归一化进 meta，外部读数与画面一致', () => {
    const model = buildWaterfall({ ...base, rttMs: 60.4, serverMs: 99.6, bodyKb: 96 });
    expect(model.meta.params.rttMs).toBe(60);
    expect(model.meta.params.serverMs).toBe(100);
  });
});
