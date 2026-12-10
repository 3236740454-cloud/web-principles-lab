import type { Question } from '../../../contracts';

/**
 * 真实网站工作表 · 题库（siteQuestions）
 *
 * 设计原则：题干不是"什么是 X"，是"这里有一段工具输出，你读出来"。
 * 每题的 artifact 都是真实工具的格式（curl -w / DevTools 瀑布 / 抓包帧 / EXPLAIN / 建表语句），
 * 数值是教学样例，但内部关系严格自洽、可以自己复算：
 *   - curl 的 time_* 是累计值，相邻相减等于该段耗时，四段加总等于 total；
 *   - 握手里 ack = 对端 seq + 1；
 *   - 抓包里重复 ACK 三次触发快速重传（RFC 5681 §3.2）；
 *   - 瀑布里 784ms × 2 ≈ 1570ms，差额就是排队等连接的时长。
 * 复算不出来就说明题目错了——这是这批题的自检线。
 *
 * 关于 hints / minutes：contracts/question.ts 的 Question 没有这两个字段，
 * 这里用交叉类型挂上可选 hints 与 minutes（只增不改，仍然可赋给 Question[]）。
 * 报告里已点明；若 lead 后续把它们加进契约，本文件无需改动。
 */
type SiteQuestion = Question & { hints?: string[]; minutes?: number };

export const siteQuestions: SiteQuestion[] = [
  /* ------------------------------------------------------------ 1 · DNS（读时间） */
  {
    id: 'q-web-dns-1',
    track: 'web',
    difficulty: 1,
    minutes: 3,
    scenario:
      '运营说「商品页卡了五六秒」，让你先看看。你在自己机器上对着同一个域名跑了一次 curl，只量时间不下载内容，输出原样贴在下面。注意这台机器刚开机，没访问过这个站点。',
    prompt:
      '这段输出里，最可能出问题的是哪一步？别只看最大的那个数字，先弄清楚每个数字量的是哪一段。',
    artifact: {
      type: 'curl',
      content: `$ curl -o /dev/null -s \\
    -w 'dns=%{time_namelookup}s connect=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s total=%{time_total}s\\n' \\
    https://shop.example.com/
dns=5.011s connect=5.034s tls=5.512s ttfb=6.209s total=6.212s

$ echo $?
0`,
    },
    explain: {
      why:
        '`dns=5.011s`，而 `total=6.212s`——名字解析一个人就吃掉了 80% 以上的时间。关键在 curl 的这五个数字**都是从进程启动开始累计的**，不是每段独立：做减法才拿到真正的段落耗时，DNS 5.011 秒、TCP 握手 23 毫秒、TLS 478 毫秒、等首字节 697 毫秒、传输 3 毫秒，加起来正好 6.212 秒。DNS 一结束（5.011s），后面所有事只花了 1.2 秒。再看那个数字本身的形状：5 秒不像网络的正常往返（那是几十毫秒的量级），它更像撞上了某个超时定时器的整数节拍——解析器问了某一跳没人应答，只能等到超时再换下一个问。',
      whyNot: [
        {
          key: 'b',
          reason:
            '`connect` 是"从 curl 启动到 TCP 握手完成"的累计值，里面已经包含 DNS 那 5.011 秒。5.034 − 5.011 = **23 毫秒**，这是一次本地到接入点的正常往返量级。把累计值直接当段落耗时，是读 curl 输出最常见的错，也是这道题唯一的坑。',
        },
        {
          key: 'c',
          reason:
            '478 毫秒（5.512 − 5.034）在四段里排第二，不是最长——最长的是 DNS 的 5,011 毫秒。而且这个量级对一个新连接上的完整 TLS 握手（证书链 + 密钥交换 + 一两次额外往返）来说属于正常范围，它解释不了另外那 5 秒。',
        },
        {
          key: 'd',
          reason:
            '697 毫秒（6.209 − 5.512）确实比 478 长，但它仍然只有 DNS 那段的一个零头。另外这一段的语义也要小心：`ttfb − tls` 里混着请求走出去的半个往返、服务器处理、响应走回来的半个往返，**它不是纯粹的服务器处理时间**，别顺手把它叫作"服务器慢了 697 毫秒"。',
        },
      ],
      takeaway:
        'curl 的 `time_*` 是累计值，相邻两项相减才是那一段。先算 `dns / total` 的比例，超过一半就不要再往服务器上想了。',
    },
    tags: ['web', 'dns', 'curl', 'timing'],
    hints: [
      '先把五个数字两两相减，得到四段各自的耗时，再去比大小。',
      '看 `dns` 占 `total` 的比例，而不是看谁的数字位数最多。',
    ],
    kind: 'single',
    options: [
      { key: 'a', text: 'DNS 解析：`dns=5.011s` 占了 `total` 的 80% 以上，名字换 IP 这一步出了问题' },
      { key: 'b', text: 'TCP 握手：`connect=5.034s`，说明握手本身花了 5 秒' },
      { key: 'c', text: 'TLS 握手：478 毫秒是四段里最长的一段' },
      { key: 'd', text: '服务器处理：`ttfb − tls` 的 697 毫秒是四段里最长的一段' },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------ 2 · DNS（读瀑布） */
  {
    id: 'q-web-dns-2',
    track: 'web',
    difficulty: 2,
    minutes: 4,
    scenario:
      '商品详情页首屏 3.3 秒才出字。你打开 DevTools 的 Network，勾上 Disable cache、限速选 No throttling，刷新后把第一个请求的各阶段耗时和第二个请求对照着看。两个请求打的是同一个域名。',
    prompt:
      '这组数字指向哪一个环节？把第一行的耗时拆开看，再对比第二个请求的同一列。',
    artifact: {
      type: 'devtools',
      waterfall: [
        { label: '① 请求 index.html · DNS 查询', ms: 2940, note: '首次解析，本地无缓存' },
        { label: '① 请求 index.html · TCP 连接', ms: 41 },
        { label: '① 请求 index.html · TLS 握手', ms: 88 },
        { label: '① 请求 index.html · 等待首字节', ms: 210 },
        { label: '① 请求 index.html · 内容下载', ms: 12, note: 'HTML 8.4 KB' },
        { label: '② 请求 app.css · DNS 查询', ms: 0, note: '同域名，命中缓存' },
        { label: '② 请求 app.css · 连接复用', ms: 0, note: '复用 ① 的连接，无握手' },
        { label: '② 请求 app.css · 等待首字节', ms: 64 },
        { label: '② 请求 app.css · 内容下载', ms: 4, note: 'CSS 11 KB' },
      ],
    },
    explain: {
      why:
        '第一行 2,940 毫秒吞掉了整页 3.3 秒的近九成；而第二个请求打同一个域名，DNS 那一段是 **0 毫秒**。同一台机器、同一条链路、几十毫秒之后，解析瞬间完成——网络可达，服务器也健康，慢的只有"第一次真去问一个陌生人"这个动作本身。再看它后面三段：TCP 41 毫秒、TLS 88 毫秒、首字节 210 毫秒，全部是正常量级，合起来才 339 毫秒。所以账只能记在解析环节：解析器要先问根、再问顶级域、再问权威，其中某一跳没应答，它就只能等超时再换下一个——2,940 毫秒这个形状（不是 30 毫秒、不是 300 毫秒，而是将近 3 秒）正是"等了两三个超时"的样子。',
      whyNot: [
        {
          key: 'b',
          reason:
            '服务器慢会让"等待首字节"这一列变长，而这里是 210 毫秒。更硬的排除法是第二行：第二个请求的首字节只有 64 毫秒，同一台服务器、同一秒内。服务器如果真慢了，它不会只对第一个请求慢。',
        },
        {
          key: 'c',
          reason:
            '带宽不足会体现在"内容下载"列：这里 HTML 8.4 KB 用了 12 毫秒、CSS 11 KB 用了 4 毫秒，都很快。而且带宽问题是持续性的，不会只让一行里的 DNS 段独自变长——带宽瓶颈对每个请求一视同仁。',
        },
        {
          key: 'd',
          reason:
            '证书链有问题通常是**直接报错**（`ERR_CERT_*` 一类）而不是慢；就算慢，账也记在 TLS 握手那一列，而这里是 88 毫秒，一个正常的新连接握手。',
        },
        {
          key: 'e',
          reason:
            '主线程被 JS 阻塞会让请求的**排队（Stalled / Queueing）**段变长——请求压根发不出去。DNS 段是"请求已经发出、在等解析结果"的时间，主线程忙不忙不影响它。这是瀑布图里最容易读串的两列：一个卡在浏览器里，一个卡在网络上。',
        },
      ],
      takeaway:
        '瀑布先找最长的那一段，再看**同域名的第二个请求同一段是不是接近 0**：接近 0 就说明问题在"第一次"，不在链路和服务器。',
    },
    tags: ['web', 'dns', 'devtools', 'waterfall'],
    hints: [
      '先只看第一行的 DNS 列，再横向看第二个请求的 DNS 列。',
      '第二请求的"连接复用"是 0 毫秒，说明它没重新握手——这也顺手排掉了 TCP/TLS 的嫌疑。',
    ],
    kind: 'diagnose',
    options: [
      { key: 'a', text: '解析环节：首次 DNS 查询 2,940ms 走了两三次超时，链路与服务器本身正常' },
      { key: 'b', text: '服务器处理慢：首字节 210ms 说明后端要算很久' },
      { key: 'c', text: '带宽不足：HTML 和 CSS 的下载段被挤长了' },
      { key: 'd', text: 'TLS 证书链有问题：握手 88ms 里在等证书校验' },
      { key: 'e', text: '主线程被 JS 阻塞：解析 HTML 时卡住，所以 DNS 段被动变长' },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------ 3 · 握手（排顺序） */
  {
    id: 'q-tcp-hs-1',
    track: 'tcp',
    difficulty: 2,
    minutes: 4,
    scenario:
      '同事在排查"为什么第一次连接要多花一个往返"，抓了三帧握手包发给你。他为了看真实的 ISN（怀疑中间设备改过初始序号），**把 Wireshark 的相对序号关了**，并把 tshark 导出的三行按源端口排了序——所以你看到的顺序不是时间顺序。',
    prompt:
      '把这三帧按时间先后排好。帧号你可以拿来对答案，但先试试只看 `flags`、`seq`、`ack` 三个字段能不能排出来——真实排查里你需要的是这个能力。',
    artifact: {
      type: 'pcap',
      frames: [
        {
          no: 15,
          source: '93.184.216.34:443',
          destination: '10.0.4.17:51842',
          flags: 'SYN, ACK',
          seq: 1856932040,
          ack: 2684723162,
          win: 65535,
          note: 'MSS=1440, SACK_PERM, WS=64',
        },
        {
          no: 14,
          source: '10.0.4.17:51842',
          destination: '93.184.216.34:443',
          flags: 'SYN',
          seq: 2684723161,
          ack: 0,
          win: 64240,
          note: 'MSS=1460, SACK_PERM, WS=256',
        },
        {
          no: 16,
          source: '10.0.4.17:51842',
          destination: '93.184.216.34:443',
          flags: 'ACK',
          seq: 2684723162,
          ack: 1856932041,
          win: 131072,
          note: 'len=0（纯确认，不带数据）',
        },
      ],
    },
    explain: {
      why:
        '顺序写在 `ack` 里，不在帧号里。帧 15 的 `ack=2684723162` 恰好等于帧 14 的 `seq` 加一——它在说"你的序号 2684723161 我收到了，下一个我要 2684723162"。帧 16 的 `ack=1856932041` 又恰好等于帧 15 的 `seq` 加一。**ACK 只能确认已经收到的字节**，所以这三个数字本身就把先后锁死了：先有 2684723161 被发出，才可能有 ack 2684723162 出现；先有 1856932040 被发出，才可能有 ack 1856932041。而 SYN 的 `ack=0` 说明它没在确认任何人，只能是第一句。',
      whyNot: [
        {
          key: 'f14',
          reason:
            '这一帧的 `ack=0`，它没有确认任何东西——握手的第一步不可能在确认谁。把它排到帧 15 之后，就等于"先收到对方的应答，再发出请求"，而帧 15 的 `ack` 里那个 2684723162 只有在这一帧发出去之后才可能存在。',
        },
        {
          key: 'f15',
          reason:
            '它同时带 SYN 和 ACK：SYN 表示"我的初始序号是 1856932040"，ACK 表示"你的 2684723161 我收到了"。两个动作压在一帧里，只有"双方都说过第一句话、但后一句还没被确认"这个瞬间才成立，所以它只能夹在中间。',
        },
        {
          key: 'f16',
          reason:
            '`ack=1856932041` 是服务端的 ISN 加一，说明它已经收到了帧 15；而它自己不带 SYN，说明它不再要求对方确认什么——握手到这里结束。把它排前面，会出现"确认一个还没发出的序号"这种不可能的报文。',
        },
      ],
      takeaway:
        '握手三帧靠 `ack = 对端 seq + 1` 互相咬合，跟帧号无关。真实排查里记住这一点：帧号只告诉你"谁先到"，不告诉你"为什么必须这样"——重传的帧号更大，但它在逻辑上是"更早那段数据的补发"。',
    },
    tags: ['tcp', 'handshake', 'pcap', 'wireshark'],
    hints: [
      '拿每一帧的 `ack` 去前面对照别人的 `seq`，看谁等于谁加一。',
      '`ack=0` 的那一帧只能是最前面那一个。',
    ],
    kind: 'order',
    items: [
      {
        id: 'f15',
        text: '帧 15：服务端 → 客户端，`flags=SYN,ACK`，`seq=1856932040`，`ack=2684723162`',
      },
      {
        id: 'f16',
        text: '帧 16：客户端 → 服务端，`flags=ACK`，`seq=2684723162`，`ack=1856932041`',
      },
      {
        id: 'f14',
        text: '帧 14：客户端 → 服务端，`flags=SYN`，`seq=2684723161`，`ack=0`',
      },
    ],
    answer: ['f14', 'f15', 'f16'],
  },

  /* ------------------------------------------------------------ 4 · 重传（读数字） */
  {
    id: 'q-tcp-hs-2',
    track: 'tcp',
    difficulty: 3,
    minutes: 5,
    scenario:
      '用户说"上传大文件老是卡一下再继续"。同事抓了一段服务端到客户端的流量给你，只看得到发送方这半边（相对序号已打开，从 1 起算）。他要你指出：哪一帧是重传，凭什么认出来的。',
    prompt:
      '下面四个选项里，哪一个数字关系**真的能当作"这是重传"的判据**？注意：能说明"哪里出了问题"的数字，和能说明"这一帧是重传"的数字，不是同一个。',
    artifact: {
      type: 'pcap',
      frames: [
        { no: 201, source: '10.0.4.17:51842', destination: '93.184.216.34:443', flags: 'PSH, ACK', seq: 1, ack: 1856932041, win: 64240, note: 'len=1400' },
        { no: 202, source: '10.0.4.17:51842', destination: '93.184.216.34:443', flags: 'PSH, ACK', seq: 1401, ack: 1856932041, win: 64240, note: 'len=1400' },
        { no: 203, source: '93.184.216.34:443', destination: '10.0.4.17:51842', flags: 'ACK', seq: 1856932041, ack: 2801, win: 65535, note: 'len=0（正常确认，收到 2800 及以前）' },
        { no: 204, source: '10.0.4.17:51842', destination: '93.184.216.34:443', flags: 'PSH, ACK', seq: 2801, ack: 1856932041, win: 64240, note: 'len=1400（这一段在链路上丢了）' },
        { no: 205, source: '10.0.4.17:51842', destination: '93.184.216.34:443', flags: 'PSH, ACK', seq: 4201, ack: 1856932041, win: 64240, note: 'len=1400' },
        { no: 206, source: '93.184.216.34:443', destination: '10.0.4.17:51842', flags: 'ACK', seq: 1856932041, ack: 2801, win: 65535, note: '重复 ACK #1' },
        { no: 207, source: '10.0.4.17:51842', destination: '93.184.216.34:443', flags: 'PSH, ACK', seq: 5601, ack: 1856932041, win: 64240, note: 'len=1400' },
        { no: 208, source: '93.184.216.34:443', destination: '10.0.4.17:51842', flags: 'ACK', seq: 1856932041, ack: 2801, win: 65535, note: '重复 ACK #2' },
        { no: 209, source: '10.0.4.17:51842', destination: '93.184.216.34:443', flags: 'PSH, ACK', seq: 7001, ack: 1856932041, win: 64240, note: 'len=1400' },
        { no: 210, source: '93.184.216.34:443', destination: '10.0.4.17:51842', flags: 'ACK', seq: 1856932041, ack: 2801, win: 65535, note: '重复 ACK #3' },
        { no: 211, source: '10.0.4.17:51842', destination: '93.184.216.34:443', flags: 'PSH, ACK', seq: 2801, ack: 1856932041, win: 64240, note: 'len=1400（重传）' },
      ],
    },
    explain: {
      why:
        '重传的判据是**序号往回退**。发送方这边已经发出去的序号一路往前：1 → 1401 → 2801 → 4201 → 5601 → 7001；帧 211 却把 `seq` 退回 2801，长度还是 1400。同一段数据、同一个序号又发一次，这就是重传的定义，不需要看时间间隔、不需要看长度。它为什么恰好在这一刻发生：接收方连着回了三次 `ack=2801`（帧 206、208、210）——重复 ACK 的含义是"我还在等 2801，可 4201、5601、7001 我都收到了"。按 RFC 5681 §3.2，收到三个重复 ACK 就触发**快速重传**，不必等 RTO 定时器到期。这也是"为什么刚好是三次"的答案。',
      whyNot: [
        {
          key: 'b',
          reason:
            '`ack=2801` 连续出现，说的是**接收方在等哪一段**——它指认缺口的位置，却没说是谁重发了什么。单看重复 ACK 也可能是乱序：后发的段先到、前一段还在路上，接收方同样会回同一个 ack。乱序不等于重传，这是两件事。',
        },
        {
          key: 'c',
          reason:
            '长度相同是重传的**伴随现象**（同一段数据当然同一个长度），不是判据。1400 字节的段在这段流量里到处都是，帧 201、202、205、207、209 全都一样长。用"长度相同"去认重传，等于把所有片段的当重传。',
        },
        {
          key: 'd',
          reason:
            '`win` 是接收方通告的**接收窗口**（我还愿意再收多少）。它变小只会让发送方放慢或暂停，跟"这一段要不要补发"是两套独立机制。窗口收缩和重传经常前后脚出现，但因果是反的：往往是丢包让接收方的乱序缓存被占住，才把窗口公告调小。',
        },
      ],
      takeaway:
        '认重传只认三件事：同一 `seq`、同一长度、之前已经发过（即序号小于已发出的最高序号）。重复 ACK 告诉你缺口在哪，序号回退才告诉你"他在补这个缺口"。',
    },
    tags: ['tcp', 'retransmission', 'pcap', 'congestion'],
    hints: [
      '把发送方所有帧的 `seq` 单独列成一列，看有没有哪个值是往回走的。',
      '接收方的 `ack` 从帧 203 之后就一直停在 2801——先想清楚这个"不动"意味着什么。',
    ],
    kind: 'single',
    options: [
      { key: 'a', text: '帧 211 的 `seq=2801` 小于之前已经发出的 `seq=7001`，序号往回退' },
      { key: 'b', text: '`ack=2801` 连续出现了三次（帧 206、208、210）' },
      { key: 'c', text: '帧 211 的 `len=1400` 和前面几个丢失前的段完全一样长' },
      { key: 'd', text: '帧 211 的 `win=64240` 比接收方通告的 `win=65535` 小' },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------ 5 · 连接排队 */
  {
    id: 'q-tcp-cong-1',
    track: 'tcp',
    difficulty: 2,
    minutes: 4,
    scenario:
      '一个老后台页面（HTTP/1.1，没上 HTTP/2）首屏要 1.6 秒，可服务器明明不慢。你数了一下：HTML 里一共引了 8 个同域资源。瀑布里前 6 个几乎同时起飞、各自 0.8 秒左右跑完；后两个在原地等，等完再跑，跑的时长和前 6 个一模一样。',
    prompt:
      '总时长为什么是"0.8 秒的两倍"，而不是 0.8 秒？根因在下面哪一条上。',
    artifact: {
      type: 'devtools',
      waterfall: [
        { label: '① GET /app.js · 连接 1', ms: 784, note: 'TTFB 780 + 下载 4' },
        { label: '② GET /vendor.js · 连接 2', ms: 792, note: 'TTFB 788 + 下载 4' },
        { label: '③ GET /app.css · 连接 3', ms: 771, note: 'TTFB 768 + 下载 3' },
        { label: '④ GET /hero.webp · 连接 4', ms: 806, note: 'TTFB 801 + 下载 5' },
        { label: '⑤ GET /logo.svg · 连接 5', ms: 779, note: 'TTFB 777 + 下载 2' },
        { label: '⑥ GET /analytics.js · 连接 6', ms: 795, note: 'TTFB 792 + 下载 3' },
        { label: '⑦ GET /font.woff2 · 排队', ms: 1561, note: 'Stalled 771（等 ③ 的连接空出）+ TTFB 788 + 下载 2' },
        { label: '⑧ GET /report.png · 排队', ms: 1570, note: 'Stalled 779（等 ⑤ 的连接空出）+ TTFB 789 + 下载 2' },
      ],
    },
    explain: {
      why:
        '六条请求同时起飞、各自在 771–806 毫秒结束；第七、八条先原地等了 771 和 779 毫秒才拿到连接，拿到之后跑得和前六个一样快（首字节 788 / 789 毫秒，与第一批同量级）。总时长因此变成约 780 → 约 1570 毫秒，差不多正好翻倍。这个"翻倍"的形状只由一件事决定：**同一时刻可用连接只有 6 条**。HTTP/1.1 上一个源（scheme + host + port）的并发连接上限，Chrome 与 Firefox 长期都是 6 条——这不是 RFC 的硬规定，而是实现约定（Chromium 里叫 `max_sockets_per_group`），但它已经硬到可以当物理常数用。前 6 个把 6 条全占住，第 7 个只能排队；连接一空出来它立刻跑。',
      whyNot: [
        {
          key: 'b',
          reason:
            '这 8 行的 DNS 段全是 0——请求打的是同一个域名，解析结果早在缓存里。瀑布里 DNS 慢会显示成开头的一小段，绝不会出现在中段的排队里。',
        },
        {
          key: 'c',
          reason:
            '带宽不足会拉长"内容下载"列，并且让所有请求一起变慢。这里被推迟的两个请求一拿到连接，首字节和下载速度与第一批完全一致（788ms 对 780ms）——链路从头到尾没变过。',
        },
        {
          key: 'd',
          reason:
            '主线程被 JS 阻塞会让请求的**发起**被推迟，而且会推所有请求，表现为一段长任务压在瀑布顶上。这里第一批 6 条准点同时出现，说明发起端没被卡住；卡住的是"有没有空闲 socket"。',
        },
        {
          key: 'e',
          reason:
            '慢启动是新建连接才有的事：拥塞窗口从小往大爬，表现为同一条连接上前几个响应越来越快。这里第七、八条复用已有连接，没有新的握手段，也没有逐步变快的爬坡曲线。',
        },
        {
          key: 'f',
          reason:
            '服务器慢能解释单条为什么是 784 毫秒，但解释不了总时长为什么变成 784 的两倍。如果只是服务器慢，8 条同时发出去也会在 800 毫秒左右一起回来——并行不会因为服务器慢就变成串行。能让并行退化成两批的，只有"可用连接数"这一个约束。',
        },
      ],
      takeaway:
        '看到"总时长约等于单条耗时 × 批次"，就是连接池在排队。数三样东西：同域请求几个、单条多长、批次几轮——轮数 × 单条 ≈ 总时长，就是上限被用满的直接证据。',
    },
    tags: ['tcp', 'http11', 'connection-pool', 'devtools'],
    hints: [
      '算一下 784 和 1570 是什么关系，再看 1561 里的 Stalled 占了多少。',
      '看第二批的 TTFB 和第一批是不是一个量级——这一列能排掉"服务器慢"和"带宽不足"。',
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '同源 HTTP/1.1 连接上限约 6 条被前 6 个请求占满，后 2 个只能等连接空出来',
      },
      { key: 'b', text: 'DNS 排队：后两个请求要重新解析域名，所以被推迟' },
      { key: 'c', text: '带宽不足：8 个资源把链路塞满，后面的只能慢慢来' },
      { key: 'd', text: '主线程被 JS 阻塞：请求发不出去，所以排队' },
      { key: 'e', text: 'TCP 慢启动：后两个请求的连接窗口还小，爬坡慢' },
      { key: 'f', text: '服务器处理慢：每个请求都要 780ms，8 个自然要 1.6 秒' },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------ 6 · 索引失效 */
  {
    id: 'q-db-idx-1',
    track: 'db',
    difficulty: 3,
    minutes: 6,
    scenario:
      '文章列表页按天筛选，上线后一到月初就变慢。表里有 120 万行，`status` 和 `created_at` 上早就建了联合索引。你把那条 SQL 扔进 EXPLAIN，又把索引结构导出来对了一眼——两段输出都在下面。',
    prompt:
      '索引明明在，为什么优化器不用它？正确答案必须能同时解释 `possible_keys` 有值、`key` 却是 NULL 这件事。',
    artifact: {
      type: 'explain',
      plain: `mysql> EXPLAIN SELECT id, title, created_at FROM articles
    -> WHERE DATE(created_at) = '2026-03-01' AND status = 1
    -> ORDER BY id DESC LIMIT 20;
+----+-------------+----------+------------+------+--------------------+------+---------+------+---------+----------+-----------------------------+
| id | select_type | table    | partitions | type | possible_keys      | key  | key_len | ref  | rows    | filtered | Extra                       |
+----+-------------+----------+------------+------+--------------------+------+---------+------+---------+----------+-----------------------------+
|  1 | SIMPLE      | articles | NULL       | ALL  | idx_status_created | NULL | NULL    | NULL | 1208431 |    0.83 | Using where; Using filesort |
+----+-------------+----------+------------+------+--------------------+------+---------+------+---------+----------+-----------------------------+
1 row in set (0.00 sec)

mysql> SHOW INDEX FROM articles;
+----------+------------+--------------------+--------------+-------------+-----------+-------------+----------+
| Table    | Non_unique | Key_name           | Seq_in_index | Column_name | Collation | Cardinality | Sub_part |
+----------+------------+--------------------+--------------+-------------+-----------+-------------+----------+
| articles |          0 | PRIMARY            |            1 | id          | A         |     1208431 |     NULL |
| articles |          1 | idx_status_created |            1 | status      | A         |           4 |     NULL |
| articles |          1 | idx_status_created |            2 | created_at  | A         |     1187902 |     NULL |
+----------+------------+--------------------+--------------+-------------+-----------+-------------+----------+`,
      rows: [
        ['id', 'select_type', 'table', 'type', 'possible_keys', 'key', 'rows', 'filtered', 'Extra'],
        ['1', 'SIMPLE', 'articles', 'ALL', 'idx_status_created', 'NULL', '1208431', '0.83', 'Using where; Using filesort'],
      ],
    },
    explain: {
      why:
        '`possible_keys` 写着 `idx_status_created`、`key` 却是 `NULL`，这句话的含义很精确：索引存在、优化器看见了它、但它判断**用不上**。原因在 WHERE 里的 `DATE(created_at)`。索引是一棵按 `created_at` **原始值**排好序的 B+ 树；`DATE(created_at)` 的结果没在这棵树里排过序。要让索引起作用，优化器必须能在树上定位"从哪到哪是一段"，而函数把列变成了黑盒——每个索引项都得先套一遍 DATE() 才能比，那就不叫定位，叫全扫，还不如直接扫表便宜。于是它退回 `type=ALL`，扫 1,208,431 行，`Using where` 逐行过滤，最后 `Using filesort` 再排一次序。注意 `filtered=0.83`：真实命中约一万行，选择性一点都不差——不是数据分布的问题，是写法把索引废掉了。改成半开区间（`created_at >= \'2026-03-01\' AND created_at < \'2026-03-02\'`）索引立刻可用。',
      whyNot: [
        {
          key: 'b',
          reason:
            '数据量大不是放弃索引的理由，恰恰相反——索引就是为大数据量存在的。走不走索引看的是代价估算（能筛掉多少行、要回表多少次），不是表有多少行。一百多万行的表上用上索引的场景到处都是。',
        },
        {
          key: 'c',
          reason:
            '两处输出都否掉了这条。`SHOW INDEX` 里 `idx_status_created` 明明白白列着 `status` 和 `created_at` 两列；EXPLAIN 的 `possible_keys` 也把它列了出来——如果没建索引，这一格会是 NULL。**有索引但没用上**，这才是这道题的难点。',
        },
        {
          key: 'd',
          reason:
            '`LIMIT 20` 影响的是排序策略（要不要用优先队列取前 20 条）和代价估算的上限，不会让优化器把 WHERE 的定位方式改成全表扫。真正让它放弃索引的是那个 `DATE()`，不是这个 20。',
        },
        {
          key: 'e',
          reason:
            '`ORDER BY id DESC` 本身不阻止用索引：主键有序，可以反序扫描（`Backward index scan`）。而且要把账算清——卡住的是 WHERE 的定位方式，不是排序。先解决 `DATE()`，再回来看 EXPLAIN，`Using filesort` 会跟着一起消失。',
        },
      ],
      takeaway:
        '`possible_keys` 有值而 `key=NULL`，别再去查"是不是没建索引"，直接回 WHERE 里找**被函数或运算包住的索引列**。索引是排序表，列一旦被包进函数，排序就作废了。',
    },
    tags: ['db', 'index', 'explain', 'mysql'],
    hints: [
      '先把 `possible_keys` 和 `key` 两列放在一起读，它们互相矛盾。',
      '再看 WHERE 里 `created_at` 是怎么被写的——它是被比较，还是被函数处理过。',
    ],
    kind: 'diagnose',
    options: [
      { key: 'a', text: '索引列被函数包住（`DATE(created_at)`），B+ 树按原始值有序，按函数结果定位不成立' },
      { key: 'b', text: '表有 120 万行太大，MySQL 在数据量大时会主动放弃索引改走全表扫' },
      { key: 'c', text: '`status` 和 `created_at` 上根本没建索引，所以只能用 PRIMARY 扫' },
      { key: 'd', text: '`LIMIT 20` 让优化器以为结果很少，于是选了全表扫再取前 20 条' },
      { key: 'e', text: '`ORDER BY id DESC` 要求倒序，而索引是升序的，所以索引不可用' },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------ 7 · 联合索引 */
  {
    id: 'q-db-btree-1',
    track: 'db',
    difficulty: 3,
    minutes: 5,
    scenario:
      '事件表 800 万行，运维给你一条联合索引：`(tenant_id, actor_id, created_at)`。产品那边每天提五种查法，你要在白板上指出哪一种能让这条索引真正"跑起来"——不是"能扫到索引"，而是三列都参与**定位**。',
    prompt:
      '哪一条查询能让索引的三列都变成"有序的一段"，而不是扫完再逐行过滤？',
    artifact: {
      type: 'schema',
      sql: `CREATE TABLE events (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id   INT             NOT NULL,
  actor_id    BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME        NOT NULL,
  kind        VARCHAR(32)     NOT NULL,
  PRIMARY KEY (id),
  KEY idx_tenant_actor_time (tenant_id, actor_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,
    },
    explain: {
      why:
        '只有第一条让三列都落在"有序的一段"上：`tenant_id = 7` 定位第一层，`actor_id = 42` 定位第二层，`created_at >= \'2026-03-01\'` 在第三层做范围扫描。这就是联合索引的本质——它是一张**按 (tenant_id, actor_id, created_at) 三层字典序排好的表**：先按 tenant_id 排，同一个 tenant_id 内部按 actor_id 排，同一个 actor_id 内部才按 created_at 排。三层各自都是连续的，所以三层都能用来"跳过去"。',
      whyNot: [
        {
          key: 'b',
          reason:
            '`kind` 根本不在索引里。这条查询只有前两列是等值条件，能用到 `tenant_id`、`actor_id` 两层；`kind = \'login\'` 只能回表之后逐行对比。它"用上了索引"，但没用上三列。',
        },
        {
          key: 'c',
          reason:
            '最左前缀断了。索引的第一层是 `tenant_id`，没有 `tenant_id` 的条件，`actor_id = 42` 的那些项散落在整棵树的不同位置，根本连不成一段。B+ 树只能从最左列开始往下走，中间不能跳级——这是结构决定的，不是优化器的偏好。',
        },
        {
          key: 'd',
          reason:
            '`DATE(created_at)` 把第三列包进了函数：索引按原始时间排、不按日期排，第三层因此没法定位。能用的仍然只有 `tenant_id` 和 `actor_id` 两层。这和 `q-db-idx-1` 是同一个病，换了个位置发作。',
        },
        {
          key: 'e',
          reason:
            '这条最容易选错。`actor_id > 42` 是范围条件，一旦第二层变成范围，第三列在索引里就**不再有序**了——`created_at` 只在"同一个 actor_id 内部"有序，跨 actor_id 之后整体是乱的。所以 `created_at = \'2026-03-01\'` 只能当过滤条件（MySQL 8 的索引条件下推能在索引上先筛一层，但那不减少要扫的范围，只是少回表几次）。口诀：等值 → 等值 → 范围，范围只能放在最后。',
        },
      ],
      takeaway:
        '联合索引只有一种用法：从最左列开始连续地用，等值条件排前面，范围条件放最后。中间一列变成范围，它右边的列就只剩"过滤"，不再有"定位"。',
    },
    tags: ['db', 'index', 'composite-index', 'btree'],
    hints: [
      '把索引想成三层排序的字典，问自己：这条查询能不能在某一层"翻到某一页"。',
      '特别看 `actor_id > 42` 那条——它用了范围，但范围在第几层？',
    ],
    kind: 'single',
    options: [
      { key: 'a', text: '`WHERE tenant_id = 7 AND actor_id = 42 AND created_at >= \'2026-03-01\'' },
      { key: 'b', text: '`WHERE tenant_id = 7 AND actor_id = 42 AND kind = \'login\'' },
      { key: 'c', text: '`WHERE actor_id = 42 AND created_at >= \'2026-03-01\'' },
      { key: 'd', text: '`WHERE tenant_id = 7 AND DATE(created_at) = \'2026-03-01\'' },
      { key: 'e', text: '`WHERE tenant_id = 7 AND actor_id > 42 AND created_at = \'2026-03-01\'' },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------ 8 · 事务与扣减 */
  {
    id: 'q-db-tx-1',
    track: 'db',
    difficulty: 3,
    minutes: 6,
    scenario:
      '限量 300 件的抢购，峰值 200 QPS 全打在同一个 SKU 上。要保证三件事：不超卖、不出现"扣了库存却没订单"、同一个用户不能重复下单。表结构如下，InnoDB，默认隔离级别 REPEATABLE READ。',
    prompt:
      '下面六种写法，哪一种能在并发下同时守住这三条？选完还要能说出其余几种各自会怎么崩。',
    artifact: {
      type: 'schema',
      sql: `CREATE TABLE stock (
  sku_id  BIGINT UNSIGNED NOT NULL,
  qty     INT             NOT NULL,
  version INT             NOT NULL DEFAULT 0,
  PRIMARY KEY (sku_id)
) ENGINE=InnoDB;

CREATE TABLE orders (
  id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sku_id  BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  qty     INT             NOT NULL,
  state   TINYINT         NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_sku (user_id, sku_id)
) ENGINE=InnoDB;`,
    },
    explain: {
      why:
        '正确做法是把"够不够"和"减掉"压成同一条 SQL：`UPDATE stock SET qty = qty - 1 WHERE sku_id = ? AND qty >= 1`。它在 InnoDB 里是**当前读 + 排他行锁**：数据库锁住 `sku_id` 那一行，读到的是最新已提交的值，判断和修改在同一把锁里完成，中间没有任何窗口留给别的连接插进来。`affected_rows = 0` 就是一次干净的失败信号——没库存，回滚，不需要额外查询，也不用在应用层做判断。订单接着插，重复下单交给 `uk_user_sku` 唯一索引兜底：两个并发请求即使都通过了库存检查，也只有一个能插入成功，另一个拿到 `ER_DUP_ENTRY` 回滚；而因为整段操作在一个事务里，前面扣掉的那一件会跟着回滚回去，不会留下"扣了没单"的窟窿。',
      whyNot: [
        {
          key: 'b',
          reason:
            '"先 SELECT 看够不够，再 UPDATE 减一"在并发下必然超卖。REPEATABLE READ 下普通 SELECT 是快照读、不加锁：两个事务可以同时读到 `qty=1`，两边都认为够，然后各自执行 `qty = qty - 1`——第一次执行后是 0，第二次执行后是 -1。库存在没有任何人报错的情况下变成了负数。要修只有两条路：`SELECT ... FOR UPDATE` 把读也变成加锁的当前读，或者干脆照 a 那样把判断写进 WHERE。',
        },
        {
          key: 'c',
          reason:
            '乐观锁（读 version，`UPDATE ... WHERE version = v`）本身是能用的方案，但"冲突就重试、次数不限"把它变成了事故源：热门 SKU 上 200 QPS 抢同一行，每轮只有一个能赢，其余全部冲突重试；重试不是免费的，它意味着又一次读、又一次写、又一次失败，而失败率随并发**上升**而不是下降。库存扣减是单行热点写，这种形状本来就要串行化，乐观锁省不掉这次串行，只是把等待挪到了应用层，还多了一份重试风暴。',
        },
        {
          key: 'd',
          reason:
            '问题不在"订单先还是库存先"，在**保护条件**。若扣减写成 `SET qty = qty - 1` 而没有 `AND qty >= 1`，`qty` 为 0 时它会老老实实变成 -1——超卖照样发生，只是晚一步暴露。顺序只决定"谁先失败、脏数据长什么样"，不决定并发下会不会扣成负数。',
        },
        {
          key: 'e',
          reason:
            '把库存放 Redis 用 `DECR`、再异步落库，是真实系统里常见的做法，但它是有代价的：数据库不再是唯一真相源。Redis 重启丢一次数据、异步写库失败一次、两边计数漂移一次，你就得靠对账和补偿把它抹平——而"抹平"意味着有一段时间库存数字是错的。本题的约束是"不能超卖、不能扣了不记"，在这种约束下把唯一真相源变成两个，是把"并发控制"升级成"分布式一致性"。',
        },
        {
          key: 'f',
          reason:
            '加一把分布式锁再做"先查后改"，是把问题外包给另一套系统，而这套系统的失效模式更糟：锁过期时间到了业务还没跑完，第二个请求就进来了；续租失败、锁被误删、Redis 主从切换丢锁，任何一种都会让互斥彻底消失，而且失败是静默的。数据库的行锁已经在同一台机器、同一个事务里为你保证了互斥，再加一层只会多一个会坏的地方。',
        },
      ],
      takeaway:
        '并发扣减只有一种安全形状：把判断写进 WHERE，让数据库在一次原子操作里同时判断和修改，用 `affected_rows` 当结果。应用层的"先查后改"永远有窗口，窗口宽度等于别人的手速。多个 SKU 时按 `sku_id` 排序加锁，避免互相等成死锁。',
    },
    tags: ['db', 'transaction', 'concurrency', 'innodb'],
    hints: [
      '问自己：判断"够不够"和"减掉"之间，有没有可能被别人插进来。',
      '看 `uk_user_sku` 这条唯一索引——它在方案里承担了什么职责？',
    ],
    kind: 'design',
    options: [
      {
        key: 'a',
        text: '一个事务里 `UPDATE stock SET qty = qty - 1 WHERE sku_id = ? AND qty >= 1`，`affected_rows = 0` 就回滚；再插订单，重复下单由 `uk_user_sku` 挡住',
      },
      { key: 'b', text: '先 `SELECT qty` 判断够不够，够了再 `UPDATE stock SET qty = qty - 1`' },
      { key: 'c', text: '乐观锁：读 `version`，`UPDATE ... WHERE version = v`，冲突就重试，重试次数不限' },
      { key: 'd', text: '先插订单，再扣库存，两步都成功才算成功（同一个事务内）' },
      { key: 'e', text: '库存放 Redis 用 `DECR` 扣，扣成功再异步写库，靠消息队列保证最终一致' },
      { key: 'f', text: '先抢一把 Redis 分布式锁，拿到锁之后再做"先查后改"' },
    ],
    answer: ['a'],
  },

  /* ------------------------------------------------------------ 9 · 时间分段（填空） */
  {
    id: 'q-web-timing-1',
    track: 'web',
    difficulty: 2,
    minutes: 4,
    scenario:
      '新同事第一次看 curl 的耗时输出，说"TLS 用了 470 毫秒，太慢了"。你让他先别下结论，把四个数字之间的减法做一遍。下面是那次请求的原始输出，同一台机器、冷启动、无缓存。',
    prompt:
      '把三段耗时算出来，单位毫秒、填整数。三处相加再加 3 毫秒传输，应该正好等于 `total`。',
    artifact: {
      type: 'curl',
      content: `$ curl -o /dev/null -s \\
    -w 'dns=%{time_namelookup}s connect=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s total=%{time_total}s\\n' \\
    https://news.example.net/article/2026-03-01
dns=0.312s connect=0.355s tls=0.470s ttfb=0.833s total=0.836s`,
    },
    explain: {
      why:
        '`time_*` 全是**从进程启动算起的累计值**，所以段落耗时只能靠减法：DNS = 312ms；TCP = 355 − 312 = **43ms**；TLS = 470 − 355 = **115ms**；等首字节 = 833 − 470 = **363ms**。四段 312 + 43 + 115 + 363 = 833，再加 3ms 传输正好等于 total 836——能对上总数，说明没有漏段。对完就发现同事的判断错了：他说的"470 毫秒"里，其实有 355 毫秒发生在 TLS 之前。真正的大头是最后那 363 毫秒的等待首字节，那是请求发出去之后、服务器吐出第一个字节之前的时间。',
      whyNot: [
        {
          key: 'tcp',
          reason:
            '填 355 是把累计值当段落值。`connect` 的意思是"到 TCP 握手完成为止总共过了多久"，它已经把 DNS 的 312ms 算进去了。要做减法：355 − 312。',
        },
        {
          key: 'tls',
          reason:
            '填 470 是同一个错，而且更隐蔽——因为 470 减去 355 之后的 115ms 恰好也"看起来合理"。判断依据不是"数字像不像"，而是"这个字段名从哪算起"：`time_appconnect` 是"到 TLS 完成"为止的累计时间。',
        },
        {
          key: 'ttfb',
          reason:
            '填 833 是把累计值直接抄下来了。这一段要的是 `ttfb − tls` = 363ms。顺带记住这一段的语义：它包含请求走出去的半个往返 + 服务器处理 + 响应走回来的半个往返，不能整段叫"服务器处理时间"。',
        },
      ],
      takeaway:
        'curl 的五个数是五级台阶，不是五个房间：相邻两级的高度差才是那一段的耗时。加起来对不上 `total`，就说明你少算或重算了一段。',
    },
    tags: ['web', 'curl', 'timing', 'fill'],
    hints: ['先从最小的那个字段开始，一路做减法到 `total`。', '如果四段加起来不等于 `total`，差额就是内容传输的时间。'],
    kind: 'fill',
    blanks: [
      { id: 'tcp', label: 'TCP 握手（毫秒）', answer: '43', accept: ['43ms', '0.043s', '0.043'] },
      { id: 'tls', label: 'TLS 握手（毫秒）', answer: '115', accept: ['115ms', '0.115s', '0.115'] },
      { id: 'ttfb', label: '等待首字节（毫秒）', answer: '363', accept: ['363ms', '0.363s', '0.363'] },
    ],
  },
];
