import type { PlayableModel } from '../../../contracts';

/**
 * L1 · 三次握手时间机器 —— 帧生成（纯函数，可测）
 *
 * 这里只做算术，不碰 DOM。好处是：同一份帧数据既能画成序列图，
 * 也能直接当成题目里的抓包表格用（一份真相，三处使用）。
 */

export type HandshakeParams = {
  clientIsn: number;
  serverIsn: number;
  /** 故意把第一个 SYN 丢掉，用来演示超时重传。 */
  dropFirstSyn: boolean;
};

export interface WirePacket {
  from: 'client' | 'server';
  flags: string;
  seq: number;
  ack?: number;
  title: string;
  /** 这一帧在防什么、在证明什么。每帧必须有，否则就是一张废图。 */
  guard: string;
  dropped?: boolean;
}

export interface HandshakeFrame {
  clientState: string;
  serverState: string;
  /** 半连接队列里挂着的请求数。 */
  halfOpen: number;
  /** accept 队列里等应用取走的连接数。 */
  acceptQueue: number;
  packet?: WirePacket;
  /** 当前这一步是"谁在动作"，用于高亮。 */
  actor: 'client' | 'server' | 'both' | 'none';
  narration: string;
}

const CLOSED = 'CLOSED';
const LISTEN = 'LISTEN';
const SYN_SENT = 'SYN-SENT';
const SYN_RCVD = 'SYN-RCVD';
const ESTABLISHED = 'ESTABLISHED';

export function buildHandshake(
  p: HandshakeParams,
): PlayableModel<HandshakeParams, HandshakeFrame> {
  const c = p.clientIsn;
  const s = p.serverIsn;
  const frames: HandshakeFrame[] = [];
  const push = (f: HandshakeFrame) => frames.push(f);

  push({
    clientState: CLOSED,
    serverState: LISTEN,
    halfOpen: 0,
    acceptQueue: 0,
    actor: 'none',
    narration: '服务端在 LISTEN，等人来敲门。客户端这边还没有任何连接存在。',
  });

  push({
    clientState: SYN_SENT,
    serverState: LISTEN,
    halfOpen: 0,
    acceptQueue: 0,
    actor: 'client',
    packet: {
      from: 'client',
      flags: 'SYN',
      seq: c,
      title: 'SYN',
      // 一个报文同时干两件事，这是 SYN 的关键
      guard: 'SYN 一句话干两件事：我想连你，而且我的起始序号是 ' + c + '。',
      dropped: p.dropFirstSyn || undefined,
    },
    narration: p.dropFirstSyn
      ? 'SYN 发出去了，但在路上被丢了。客户端并不知道，它只会等。'
      : '客户端进入 SYN-SENT，开始等待回应。',
  });

  if (p.dropFirstSyn) {
    push({
      clientState: SYN_SENT,
      serverState: LISTEN,
      halfOpen: 0,
      acceptQueue: 0,
      actor: 'client',
      narration:
        '超时器到点，客户端重发 SYN。注意它没有"更好的办法"——只能重试，因为丢包这件事它无法知道。',
    });
    push({
      clientState: SYN_SENT,
      serverState: SYN_RCVD,
      halfOpen: 1,
      acceptQueue: 0,
      actor: 'server',
      packet: {
        from: 'client',
        flags: 'SYN',
        seq: c,
        title: 'SYN（重传）',
        guard: '重传的还是同一个序号 ' + c + '：服务端据此认出这不是新请求。',
      },
      narration: '第二次终于到了。服务端把这次请求挂进半连接队列——先记住，但还不算连上。',
    });
  } else {
    push({
      clientState: SYN_SENT,
      serverState: SYN_RCVD,
      halfOpen: 1,
      acceptQueue: 0,
      actor: 'server',
      narration:
        '服务端收到 SYN，进入 SYN-RCVD，把这次请求挂进半连接队列。注意：此刻连接还没建立，只是"记了一笔"。',
    });
  }

  push({
    clientState: SYN_SENT,
    serverState: SYN_RCVD,
    halfOpen: 1,
    acceptQueue: 0,
    actor: 'server',
    packet: {
      from: 'server',
      flags: 'SYN, ACK',
      seq: s,
      ack: c + 1,
      title: 'SYN + ACK',
      guard:
        '一个报文同时回两件事：ACK ' + (c + 1) + ' 表示"你的 ' + c + ' 我收到了，下一个要 ' + (c + 1) + '"；SYN ' + s + ' 表示"我的起始序号是 ' + s + '"。',
    },
    narration: 'SYN 和 ACK 被合并在一个报文里发回。这就是"三次"里省不掉的第二次。',
  });

  push({
    clientState: ESTABLISHED,
    serverState: SYN_RCVD,
    halfOpen: 1,
    acceptQueue: 0,
    actor: 'client',
    narration:
      '客户端收到 SYN+ACK，直接进入 ESTABLISHED —— 它此刻已经握有全部证据：自己能发、对方收到了、对方也在发。',
  });

  push({
    clientState: ESTABLISHED,
    serverState: ESTABLISHED,
    halfOpen: 0,
    acceptQueue: 1,
    actor: 'client',
    packet: {
      from: 'client',
      flags: 'ACK',
      seq: c + 1,
      ack: s + 1,
      title: 'ACK',
      guard:
        '这一步补上服务端缺的那个证明：它的 SYN+ACK 也被收到了（ack ' + (s + 1) + '）。',
    },
    narration:
      '服务端收到这个 ACK，才有完整证据。连接从半连接队列移到 accept 队列，等应用来取。',
  });

  push({
    clientState: ESTABLISHED,
    serverState: ESTABLISHED,
    halfOpen: 0,
    acceptQueue: 0,
    actor: 'both',
    narration:
      '应用调用 accept 把连接取走，队列清空，开始传数据。握手到此结束——一共 1 个 RTT，双方各证明了自己。',
  });

  // 关键帧不写死下标：丢包分支会让所有索引后移。
  // 规则是"所有真正发出去的报文" + 最后一帧，天然自适应。
  const keyFrames = frames
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => f.packet !== undefined && !f.packet.dropped)
    .map(({ i }) => i);
  if (frames.length > 0) keyFrames.push(frames.length - 1);

  return {
    frames,
    meta: {
      totalSteps: frames.length,
      keyFrames,
      params: p,
    },
  };
}

/** 默认参数：序号用两个不整的数，避免学员误以为从 0 开始。 */
export const DEFAULT_PARAMS: HandshakeParams = {
  clientIsn: 1001,
  serverIsn: 7001,
  dropFirstSyn: false,
};
