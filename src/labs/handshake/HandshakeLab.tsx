import { useState } from 'react';
import { LabShell } from '../../core/labs/LabShell';
import { buildHandshake, DEFAULT_PARAMS, type HandshakeFrame } from './model';

/**
 * L1 渲染件。只负责"第 N 帧画成什么样"，
 * 播放、暂停、键盘、进度条全部由 LabShell 提供。
 */

function Arrow({ frame }: { frame: HandshakeFrame }) {
  const p = frame.packet;
  if (!p) {
    return <div className="hs-idle">— — —</div>;
  }
  return (
    <div className={`hs-arrow hs-arrow-${p.from} ${p.dropped ? 'is-dropped' : ''}`}>
      <div className="hs-arrow-head">
        <span className="hs-flags">{p.flags}</span>
        {p.dropped ? <span className="hs-dropped">丢了</span> : null}
      </div>
      <div className="hs-arrow-line" aria-hidden="true" />
      <div className="hs-arrow-nums mono">
        seq={p.seq}
        {p.ack !== undefined ? `  ack=${p.ack}` : ''}
      </div>
      <div className="hs-guard">{p.guard}</div>
    </div>
  );
}

export function HandshakeLab() {
  const [dropFirstSyn, setDropFirstSyn] = useState(DEFAULT_PARAMS.dropFirstSyn);
  const model = buildHandshake({ ...DEFAULT_PARAMS, dropFirstSyn });
  const narration = model.frames.map((f) => f.narration);

  return (
    <LabShell
      title="三次握手 · 逐帧看"
      model={model}
      narration={narration}
      controls={
        <div className="lab-ctl lab-ctl-toggle">
          <input
            id="hs-drop"
            type="checkbox"
            checked={dropFirstSyn}
            onChange={(e) => setDropFirstSyn(e.target.checked)}
          />
          <label htmlFor="hs-drop">让第一个 SYN 在路上丢掉</label>
          <span className="lab-ctl-hint">看客户端怎么补救，以及它为什么只能重试</span>
        </div>
      }
      renderFrame={(frame: HandshakeFrame) => (
        <div className="hs">
          <div className="hs-col">
            <div className="hs-party">
              <span className="hs-party-dot hs-party-you" />
              你的电脑
            </div>
            <div className="hs-state" data-active={frame.actor === 'client'}>
              {frame.clientState}
            </div>
          </div>

          <div className="hs-wire">
            <Arrow frame={frame} />
          </div>

          <div className="hs-col">
            <div className="hs-party">
              <span className="hs-party-dot hs-party-them" />
              服务器
            </div>
            <div className="hs-state" data-active={frame.actor === 'server'}>
              {frame.serverState}
            </div>
            <div className="hs-queues">
              <div className={`hs-queue ${frame.halfOpen > 0 ? 'is-filled' : ''}`}>
                半连接队列 <span className="mono">{frame.halfOpen}</span>
              </div>
              <div className={`hs-queue ${frame.acceptQueue > 0 ? 'is-filled' : ''}`}>
                accept 队列 <span className="mono">{frame.acceptQueue}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    />
  );
}
