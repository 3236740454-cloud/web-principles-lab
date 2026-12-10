import type { ControlSpec, PlayableModel } from '../../../contracts';

/**
 * L2 · HTTP 请求瀑布 —— 帧生成（纯函数，可测）
 *
 * 这个模型只干一件事：把「一条请求从敲下回车到收完最后一个字节」拆成五段
 * 可以单独指着讲的时间，每一段的长度都由网络参数推出来，没有魔法数字。
 *
 * 为什么不在组件里用 rAF 让它自己流：帧序列必须先一次算完再播，
 * 讲师才能停在任意一格讲「这一毫秒在等谁」。动画是讲不清延迟的，
 * 能停下的一格一格才能。
 */

/**
 * 注意 `extends Record<string, unknown>`：合约里 PlayableModel 的泛型约束是
 * `TParams extends Record<string, unknown>`，而 TypeScript 只给 type 别名推隐式
 * 索引签名，不给 interface 推。少了这一句，buildWaterfall 的返回类型过不了编译。
 */
export interface WaterfallParams extends Record<string, unknown> {
  /** 一个来回的耗时。同城宽带 20–80ms、跨洋 150–300ms，都是量级。 */
  rttMs: number;
  /** DNS 命中本地缓存时整段消失，不是变短。 */
  dnsCached: boolean;
  /** TLS 会话复用：不用重验证书，两个来回压成一个。 */
  tlsResumed: boolean;
  /** 服务端自己算的时间，不含网络。 */
  serverMs: number;
  bodyKb: number;
}

export interface WaterfallPhase {
  key: string;
  label: string;
  kind: 'dns' | 'tcp' | 'tls' | 'ttfb' | 'download';
  startMs: number;
  durMs: number;
  /** 这一段为什么必须存在/为什么这么长。每一段都要能指着讲。 */
  why: string;
}

export interface WaterfallFrame {
  /** 完整时间轴随每一帧一起走：学员随时能看到整条瀑布的轮廓。 */
  phases: WaterfallPhase[];
  totalMs: number;
  cursorMs: number;
  activeKey: string | null;
  narration: string;
}

/** RFC 6928 允许的初始拥塞窗口：10 个 MSS；以太网 MSS 1460 字节，约 14.6KB。 */
const INIT_CWND_KB = 14.6;

/** 带宽量级：10 Mbps ≈ 1250 KB/s，家用宽带和 4G 都在这个数量级附近。 */
const BANDWIDTH_KBPS = 1250;

export interface DownloadEstimate {
  ms: number;
  /** 走完了几个完整的来回。慢启动吃掉的回合数比毫秒数更能说明问题。 */
  rounds: number;
}

/**
 * 下载耗时：慢启动 → 撞带宽上限 → 匀速。
 *
 * 每个来回把发送窗口翻一倍，但一个来回内能放行的量受带宽限制，
 * 所以窗口涨到 `带宽 × RTT` 就停住。这就自然产生了「前段慢、后段快」的
 * 非线性：小文件几乎全程都在慢启动里，大文件只有开头几个来回受影响。
 */
export function estimateDownloadMs(bodyKb: number, rttMs: number): DownloadEstimate {
  if (bodyKb <= 0) return { ms: 0, rounds: 0 };

  const rtt = Math.max(1, rttMs);
  const perRoundCapKb = (BANDWIDTH_KBPS * rtt) / 1000;
  let windowKb = Math.min(INIT_CWND_KB, perRoundCapKb);
  let leftKb = bodyKb;
  let ms = 0;
  let rounds = 0;

  // 500 个来回已经超过任何真实文件的传输时长；这个上限只防参数异常时死循环。
  while (leftKb > 0 && rounds < 500) {
    const sendKb = Math.min(windowKb, perRoundCapKb);
    if (leftKb <= sendKb) {
      // 最后一段不足一个来回，按比例折时间。
      ms += (leftKb / sendKb) * rtt;
      leftKb = 0;
      break;
    }
    leftKb -= sendKb;
    ms += rtt;
    rounds += 1;
    windowKb = Math.min(windowKb * 2, perRoundCapKb);
  }

  return { ms: Math.round(ms), rounds };
}

/* ------------------------------------------------------------------ 文案 */

const DNS_HIT_WHY =
  '缓存里还留着没到期的记录，一个字节都不用上路。所以 0ms 不是「很快」，是「没发生」—— 同一秒里打开第二个页面会明显更快，省的就是这一段。';

function dnsMissWhy(rtt: number): string {
  return `本机没有这条记录，只能让递归解析器替你跑一趟：问根、问顶级域、问权威。你只等它一个来回（${rtt}ms），它替你问了三个地方 —— 这一个 RTT 买到的就是这份跑腿。`;
}

function tcpWhy(rtt: number): string {
  return `SYN 出去，要等 SYN+ACK 回来，正好一个来回（${rtt}ms）。第三次 ACK 不额外花 RTT —— 它跟着第一个数据段一起走。所以「三次握手 = 1 个 RTT」，不是 1.5 个。`;
}

function tlsFullWhy(rtt: number): string {
  return `证书要下发给客户端验证，密钥材料要双方各出一半，这需要两个来回（${rtt * 2}ms）：先谈算法和证书，再换密钥。TLS 1.3 把这两个来回压成了 1 个 —— 换协议版本比换服务器便宜。`;
}

const TLS_RESUMED_WHY =
  '会话复用时不用再验证书：双方都还记着上次谈好的密钥材料，一个来回就能重新激活。TLS 1.3 的 0-RTT 甚至能在握手没完成时就把请求发出去，代价是重放风险。';

function ttfbWhy(serverMs: number, rtt: number): string {
  return `请求本身要走一个来回（${rtt}ms）：上行到服务端，首字节再下行回来。夹在中间的那 ${serverMs}ms 才是服务器自己想事情的时间 —— 整条瀑布里唯一一段不花在路上的时间。`;
}

function downloadWhy(bodyKb: number, rounds: number, rtt: number): string {
  return `${bodyKb}KB 不是匀速下来的。TCP 慢启动让发送窗口每个来回翻一倍，开头几个来回只能发出很小一段（这一趟只走了 ${rounds} 个完整来回，RTT ${rtt}ms），之后才接近匀速。文件越小，被慢启动吃掉的比例越大 —— 小文件拼延迟，大文件拼带宽。`;
}

function startNarration(ph: WaterfallPhase): string {
  if (ph.kind === 'dns') {
    return `光标停在 ${ph.startMs}ms。一个字节都还没上路，浏览器正在问：这个名字对应哪台机器？这一格在等解析器的回答。`;
  }
  if (ph.kind === 'tcp') {
    return '名字换成了地址，开始敲门。这一格在等 SYN+ACK 回来 —— RTT 有多长，这一格就有多长。';
  }
  if (ph.kind === 'tls') {
    return '连接通了，但还不能放心传东西。这一格在等证书和密钥协商：双方要先确认「我在跟谁说话」。';
  }
  if (ph.kind === 'ttfb') {
    return '请求上路了。这一格在等服务器：它要先收完请求、再算、再把第一个字节吐回来。';
  }
  return '首字节到了，剩下的身体开始往下走。注意这一格不是匀速的 —— 开头几段像挤牙膏。';
}

function endNarration(ph: WaterfallPhase, totalMs: number, p: WaterfallParams): string {
  const endMs = ph.startMs + ph.durMs;
  if (ph.kind === 'dns') {
    return `DNS 花了 ${ph.durMs}ms。如果它比一个 RTT 长出一截，问题在解析器，不在你的服务器上 —— 这就是排查必须先分段量的原因。`;
  }
  if (ph.kind === 'tcp') {
    return `TCP 用了 ${ph.durMs}ms，正好一个来回。握手不传任何数据，它只换来一个结论：双方都确认对方能收能发。`;
  }
  if (ph.kind === 'tls') {
    return `TLS 用了 ${ph.durMs}ms。从这一刻起，后面的字节才是加密的；在这之前，连要访问哪个域名都是明文可见的。`;
  }
  if (ph.kind === 'ttfb') {
    return `首字节在 ${endMs}ms 到达。其中 ${p.serverMs}ms 是服务端算出来的，剩下的是路上花的 —— 而「路上」这一段你改代码改不动。`;
  }
  return `全部 ${totalMs}ms：${totalMs - p.serverMs}ms 在路上和握手上，${p.serverMs}ms 是服务端算的。把上面的 RTT 拖到 200ms（跨洋的量级）再走一遍，变长的不是服务器，是路。`;
}

function zeroNarration(ph: WaterfallPhase): string {
  return `${ph.label} 这一格是 0ms —— 它不是「很快」，是整段没有发生。瀑布图上少一格，就是省掉了一整个来回。`;
}

/* ------------------------------------------------------------------ 阶段 */

/**
 * 五段按顺序排，startMs 累加得到。
 *
 * 关于 TTFB 段的长度：它不止 serverMs，还要加一个 RTT。因为请求本身要上行、
 * 首字节要下行，这一来一回跑不掉；浏览器 devtools 的 "Waiting for server response"
 * 也是这么算的。只有 serverMs 那一段才是服务器自己想事情的时间 —— 分清这两者，
 * 是「网站慢」能不能定位到代码的分水岭。
 */
export function buildPhases(p: WaterfallParams): WaterfallPhase[] {
  const rtt = Math.max(1, Math.round(p.rttMs));
  const serverMs = Math.max(0, Math.round(p.serverMs));
  const bodyKb = Math.max(0, p.bodyKb);

  const phases: WaterfallPhase[] = [];
  let at = 0;

  const push = (
    key: string,
    label: string,
    kind: WaterfallPhase['kind'],
    durMs: number,
    why: string,
  ) => {
    phases.push({ key, label, kind, startMs: at, durMs, why });
    at += durMs;
  };

  push('dns', 'DNS', 'dns', p.dnsCached ? 0 : rtt, p.dnsCached ? DNS_HIT_WHY : dnsMissWhy(rtt));
  push('tcp', 'TCP', 'tcp', rtt, tcpWhy(rtt));
  push('tls', 'TLS', 'tls', p.tlsResumed ? rtt : rtt * 2, p.tlsResumed ? TLS_RESUMED_WHY : tlsFullWhy(rtt));
  push('ttfb', 'TTFB', 'ttfb', serverMs + rtt, ttfbWhy(serverMs, rtt));

  const dl = estimateDownloadMs(bodyKb, rtt);
  push('download', '下载', 'download', dl.ms, downloadWhy(bodyKb, dl.rounds, rtt));

  return phases;
}

/* ------------------------------------------------------------------ 帧 */

export function buildWaterfall(
  p: WaterfallParams,
): PlayableModel<WaterfallParams, WaterfallFrame> {
  // 先把参数归一化，让 meta.params 和真正画出来的帧永远一致。
  const params: WaterfallParams = {
    rttMs: Math.max(1, Math.round(p.rttMs)),
    dnsCached: p.dnsCached,
    tlsResumed: p.tlsResumed,
    serverMs: Math.max(0, Math.round(p.serverMs)),
    bodyKb: Math.max(0, p.bodyKb),
  };

  const phases = buildPhases(params);
  const last = phases[phases.length - 1];
  const totalMs = last.startMs + last.durMs;

  const frames: WaterfallFrame[] = [];
  const keyFrames: number[] = [];

  const emit = (cursorMs: number, activeKey: string, narration: string) => {
    frames.push({ phases, totalMs, cursorMs, activeKey, narration });
  };

  for (const ph of phases) {
    if (ph.durMs === 0) {
      // 0ms 的段落没有「进入 / 完成」两个状态可讲，它压根没发生，只留一帧说明。
      emit(ph.startMs, ph.key, zeroNarration(ph));
      keyFrames.push(frames.length - 1);
      continue;
    }
    emit(ph.startMs, ph.key, startNarration(ph));
    emit(ph.startMs + ph.durMs, ph.key, endNarration(ph, totalMs, params));
    // 阶段的结束帧才是值得停下来讲的位置：此刻这一格的代价已经结算完了。
    keyFrames.push(frames.length - 1);
  }

  return {
    frames,
    meta: {
      totalSteps: frames.length,
      keyFrames,
      params,
    },
  };
}

/** 默认参数：一个还算正常的冷启动首屏 HTML 请求，量级 0.6 秒。 */
export const DEFAULT_PARAMS: WaterfallParams = {
  rttMs: 60,
  dnsCached: false,
  tlsResumed: false,
  serverMs: 120,
  bodyKb: 96,
};

/**
 * 控件规格放这里而不是组件里：谁登记这个 lab 都能直接拿去用，
 * 也让「有哪些旋钮」这件事和帧模型待在同一层。
 */
export const WATERFALL_CONTROLS: ControlSpec[] = [
  {
    id: 'rttMs',
    kind: 'range',
    label: '一个来回（RTT）',
    default: DEFAULT_PARAMS.rttMs,
    min: 20,
    max: 300,
    step: 10,
    unit: 'ms',
    hint: '同城约 20ms，跨洋约 200ms —— 量级',
  },
  {
    id: 'dnsCached',
    kind: 'toggle',
    label: 'DNS 命中缓存',
    default: DEFAULT_PARAMS.dnsCached,
    hint: '整段消失，不是变短',
  },
  {
    id: 'tlsResumed',
    kind: 'toggle',
    label: 'TLS 会话复用',
    default: DEFAULT_PARAMS.tlsResumed,
    hint: '两个来回压成一个',
  },
  {
    id: 'serverMs',
    kind: 'range',
    label: '服务端处理',
    default: DEFAULT_PARAMS.serverMs,
    min: 0,
    max: 400,
    step: 10,
    unit: 'ms',
    hint: '唯一不花在路上的时间',
  },
  {
    id: 'bodyKb',
    kind: 'range',
    label: '响应体大小',
    default: DEFAULT_PARAMS.bodyKb,
    min: 8,
    max: 2000,
    step: 8,
    unit: 'KB',
    hint: '越过慢启动之后才按带宽算',
  },
];
