import type { Question } from '../../../contracts';

/**
 * Web 主线补题（webExtraQuestions）
 *
 * 补的是 http / render / cache / https 四章末尾那 8 个 quizRefs。
 * 素材一律取"真实工具输出的形状"：curl -v 的 `>` / `<` / `*` 三类行、
 * Performance 面板的主线程分段、真实响应头。场景是编的，数字不编——
 * 每题都能在题干里自己算一遍：
 *   - 620 − 180 = 440，440 + 60 = 500；620 ÷ 16.7 ≈ 37 帧；
 *   - 2 + 14 + 9 + 3 = 28，2 + 11 + 3 = 16，两次提交的差是 12ms；
 *   - 31536000 = 365 × 24 × 3600（一年）；
 *   - 604800 = 7 × 86400，86400 = 24 × 3600，51234 ÷ 3600 ≈ 14.2 小时。
 *
 * 关于 sources：contracts/question.ts 的 Question 里没有这个字段，但补题纪律要求
 * 每题至少一条可查来源。沿用 sites.ts / db-index-tx.ts 的做法，用交叉类型挂一个
 * 可选 sources（只增不改，仍然可以赋给 Question[]）；若 lead 后续把它并入契约，
 * 本文件无需改动。
 */
type QuizSource = { label: string; url: string };

type WebExtraQuestion = Question & { sources?: QuizSource[] };

export const webExtraQuestions: WebExtraQuestion[] = [
  /* -------------------------------------------------------- 1 · 报文结构与 Host */
  // 考点：http.ts「报文分四段，空行是分隔符」+「HTTP/1.1 缺 Host 就是 400」。
  // 数字来源：两次请求只差一行头（一次删 Host、一次删 User-Agent），同一个 URL、
  // 同一个 80 端口、同一台 nginx，答案靠两段输出对照即可读出，不需要算数。
  // curl 的 `-H 'Head:'`（冒号右边留空）语义是"删掉这一行头"，不是"设成空字符串"。
  {
    id: 'q-web-http-1',
    track: 'web',
    difficulty: 1,
    scenario:
      '同事说「请求头服务器会自己补，删了试试」。你拦住他，用 curl 的 `-H \'Host:\'` 语法（冒号右边留空＝把这一行头整个删掉）做了两次对照：一次删 `Host`，一次删 `User-Agent`，其余完全相同——同一个 URL、同一个 80 端口、同一台 nginx。',
    prompt: '两次请求只差一行头，状态码却从 400 变成 200。读这段输出：这个 400 是谁在拒绝，拒的到底是什么？',
    artifact: {
      type: 'curl',
      content: `$ curl -sv -o /dev/null -H 'Host:' --http1.1 "http://shop.example.com/search?q=keyboard"
*   Trying 203.0.113.10:80...
* Connected to shop.example.com (203.0.113.10) port 80
> GET /search?q=keyboard HTTP/1.1
> User-Agent: curl/8.5.0
> Accept: */*
>
< HTTP/1.1 400 Bad Request
< Server: nginx
< Content-Type: text/html

$ curl -sv -o /dev/null -H 'User-Agent:' --http1.1 "http://shop.example.com/search?q=keyboard"
*   Trying 203.0.113.10:80...
* Connected to shop.example.com (203.0.113.10) port 80
> GET /search?q=keyboard HTTP/1.1
> Host: shop.example.com
> Accept: */*
>
< HTTP/1.1 200 OK
< Server: nginx
< Content-Type: text/html`,
    },
    explain: {
      why:
        '`-H \'Host:\'` 删掉的是**整行头**，不是把值改成空字符串——所以第一次请求里 `Host` 那一行不见了；而两次输出末尾那个孤零零的 `>`（curl 表示"空行已经发出"）都在，说明头部区两次都正常收尾了。HTTP/1.1 规定请求必须带 `Host`（RFC 9112 §3.2），理由很实际：一个 IP 后面常常挂着几百个站点，服务器只能靠 `Host` 判断你要的是哪一个。缺了它，服务器没有任何依据选站点，只能回 `400`。`User-Agent` 正好相反，它是客户端对自己的介绍，服务器可以拿去统计、做兼容判断，但没有它照样能把资源给你，所以第二次是 `200`。这组对照的价值在于：它把"协议强制的头"和"纯自我介绍的头"分开摆在你面前，靠的是只改一个变量。',
      whyNot: [
        {
          key: 'b',
          reason:
            '输出里两次请求都带着 `> Accept: */*`，第一次有、第二次也有——`Accept` 根本不是变量。做对照实验的第一步是先数清楚"究竟哪一行变了"，再谈机制；否则你会为一个没动过的头编出一整套解释。',
        },
        {
          key: 'c',
          reason:
            '两次都走 `http://` 的 80 端口（两段输出里都是 `Connected to ... port 80`）。如果 80 不被接受，表现会是连接被拒（`Connection refused`）或者 301/308 跳到 443，而不是服务器把请求读完、再回你一个 `400`。同一个端口上 400 与 200 各出现一次，本身就把"端口"这个嫌疑排掉了。',
        },
        {
          key: 'd',
          reason:
            'curl 的 `>` 最后一行是单独一个 `>`，那正是它实际发出去的空行（头部结束标志）。要是服务器还在等头部结束，它会一直等下去直到超时、然后关掉连接；它不可能在"头还没结束"这个状态下先给你一个 400。判断依据就在输出里，不在印象里。',
        },
      ],
      takeaway:
        '`Host` 不是可选的自我介绍，是指路牌：一个 IP 后面站着几百个站点，缺了它服务器只能回 400。',
    },
    tags: ['web', 'http', 'header', 'curl'],
    hints: [
      '先数一遍两次请求的头有哪几行不同——只有一行。',
      '注意 `>` 后面那个空行两次都在，它证明头部区正常收尾了。',
    ],
    sources: [
      {
        label: 'RFC 9112 · HTTP/1.1 Message Syntax and Routing（§3.2 请求必须带 Host）',
        url: 'https://www.rfc-editor.org/rfc/rfc9112',
      },
      {
        label: 'MDN · Host 请求头',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Host',
      },
    ],
    kind: 'single',
    options: [
      {
        key: 'a',
        text: '缺 `Host` 的那次被回 400：HTTP/1.1 要求每个请求都带 `Host`，它决定一台机器上的哪个站点；`User-Agent` 只是自我介绍，删了照样能服务',
      },
      {
        key: 'b',
        text: '真正的分水岭是 `Accept`：服务器不接受没有声明接受类型的请求，所以回了 400',
      },
      {
        key: 'c',
        text: '是端口问题：明文 80 端口上的请求会被要求改走 443，所以先给一个 400 提醒',
      },
      {
        key: 'd',
        text: '是 curl 少发了结尾那个空行，服务器认为头部还没结束，先回 400 让你重发',
      },
    ],
    answer: ['a'],
  },

  /* -------------------------------------------------------- 2 · 无状态与 header */
  // 考点：http.ts「HTTP 是无状态的，所以每个请求都得自带全部上下文」。
  // 数字来源：输出里 `Connected to` 出现 1 次、`Re-using` 1 次、`GET` 2 次、
  // `Cookie` 2 行——一条连接、两个请求，数一遍就能核对。IP 用 TEST-NET-3
  // 文档保留段（203.0.113.0/24），不指向任何真实主机。
  {
    id: 'q-web-http-2',
    track: 'web',
    difficulty: 2,
    scenario:
      '购物车页有个"先拉购物车、再拉订单列表"的流程。你在自己机器上用一条 curl 连着打两个 URL，想确认连接有没有被复用。为了不被几十行 TLS 日志淹掉，输出只留了关键几行。',
    prompt: '连接确实复用了——`Connected to` 只出现一次。那为什么第二个请求还要把 `Cookie` 原样再发一遍？',
    artifact: {
      type: 'curl',
      content: `$ curl -sv --http1.1 "https://shop.example.com/cart" "https://shop.example.com/orders" 2>&1 \\
  | grep -E 'Connected to|Re-using|^> (GET|Host|Cookie)'
* Connected to shop.example.com (203.0.113.10) port 443
> GET /cart HTTP/1.1
> Host: shop.example.com
> Cookie: sid=8f21c4; theme=dark
* Re-using existing connection with host shop.example.com
> GET /orders HTTP/1.1
> Host: shop.example.com
> Cookie: sid=8f21c4; theme=dark`,
    },
    explain: {
      why:
        '`Connected to` 只有一行、`Re-using` 出现在第二个请求之前，说明第二个请求走的是同一条 TCP 连接：TCP 握手和 TLS 握手都只发生了一次。但连接复用省下的**只是握手**，它不产生任何"服务器记得你"的效果——HTTP 在协议层是无状态的：处理完上一个请求，服务器没有义务保留任何与这个客户端相关的信息。这不是偷懒，是为了能横向扩展：如果每台服务器都必须记住每个来访者，那么加一台机器就得同步这份记忆，负载均衡立刻变成难题；无状态意味着任何一台机器都能处理任何一个请求。代价就是你看到的这一段：每个请求都得自带全部上下文，`Cookie` 说明你是谁、`Host` 说明你要哪个站点、`Accept-Encoding` 说明你能解压什么，一次都不能省。所以网络面板里那几十行请求头，大部分是重复的自我介绍；而 Cookie 只是在无状态地基上额外搭出来的一层记忆。',
      whyNot: [
        {
          key: 'b',
          reason:
            '`Re-using` 是 curl 在真的复用连接时才会打印的；如果它另起了一条，输出里会再出现一行 `Connected to`（HTTPS 还会多一整段 TLS 握手日志）。整个输出里 `Connected to` 只有一行、`GET` 有两行——数一遍就知道：连接一条，请求两个。',
        },
        {
          key: 'c',
          reason:
            '`Cookie` 是 HTTP 请求头，它躺在 TLS 加密的应用数据里，跟 TLS 层没有关系。TLS 会话密钥在整条连接上就那么一把，握手一次、之后所有请求共用，不存在"每个请求重新协商"这回事。',
        },
        {
          key: 'd',
          reason:
            '这个说法预设了"服务器本来会记得你，只是记的时间很短"。但无状态是协议的设计前提，不是超时策略——两个请求之间只隔几毫秒、走的还是同一条连接，照样要重发。而且真让服务器"记住你"，你在负载均衡后面换一台机器就会掉登录态，那正是无状态要避免的事。',
        },
      ],
      takeaway: '连接可以复用，身份不能复用：无状态协议里，每个请求都得重新自我介绍一遍。',
    },
    tags: ['web', 'http', 'stateless', 'cookie', 'keep-alive'],
    hints: [
      '数一数 `Connected to` 出现了几次、`GET` 出现了几次。',
      '再想想"复用连接"到底省掉了哪几件事，又没有省掉哪一件事。',
    ],
    sources: [
      {
        label: 'RFC 9110 · HTTP Semantics（HTTP 是无状态的请求/响应协议）',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
      },
      {
        label: 'MDN · Overview of HTTP',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '因为 HTTP 在协议层是无状态的：复用连接省的是 TCP/TLS 握手，不会让服务器"记得你"；身份和上下文必须每个请求重新声明',
      },
      {
        key: 'b',
        text: '因为 curl 其实偷偷建了两次连接，`Re-using` 只是它的一句日志措辞',
      },
      {
        key: 'c',
        text: '因为 `Cookie` 属于 TLS 层，每次请求都要重新协商一次',
      },
      {
        key: 'd',
        text: '因为服务器把会话记在内存里，但只保留很短时间，第二个请求到时已经过期',
      },
    ],
    answer: ['a'],
  },

  /* -------------------------------------------------------- 3 · 阻塞渲染的代价 */
  // 考点：render.ts「一帧 16.7ms，长任务占住主线程 = 错过帧」。
  // 数字来源：620 − 180 = 440（排队）；440 + 60 = 500（感知延迟）；
  // 620 ÷ (1000 ÷ 60) ≈ 37（丢帧）。三个数都能在题干里各算一遍。
  {
    id: 'q-web-render-1',
    track: 'web',
    difficulty: 3,
    scenario:
      '商品列表页有 3,000 行数据要一次性拼进 DOM。产品说"点筛选按钮要等半秒才有反应"。你录了一段 Performance，只截了主线程上这一段：一个同步任务从 t=0 一直跑到 t=620ms，用户在 t=180ms 按下了按钮。',
    prompt: '从按下去到界面真的有变化，用户等了多久？这 620 毫秒里浏览器大约丢了多少帧？两个数都要能从题干里算出来。',
    artifact: {
      type: 'devtools',
      waterfall: [
        {
          label: '① 同步任务：把 3,000 行数据拼成 DOM',
          ms: 620,
          note: 't=0 → t=620；期间主线程无法做样式、布局、绘制',
        },
        {
          label: '② 队列里的点击被处理 + 样式计算 + 布局 + 绘制',
          ms: 60,
          note: 't=620 → t=680，这一帧才出图',
        },
      ],
    },
    explain: {
      why:
        '先把两个数算出来。**等多久**：点击发生在 t=180，任务要到 t=620 才结束，所以它在队列里干等了 620 − 180 = 440 毫秒；之后还要花 60 毫秒处理这个点击并画出下一帧，用户从按下去到看见变化一共 440 + 60 = 500 毫秒。**丢多少帧**：屏幕每秒最多画 60 次，一帧预算约 1000 ÷ 60 ≈ 16.7 毫秒；620 毫秒里浏览器一帧都交不出来，620 ÷ 16.7 ≈ 37 帧。这两笔账指向同一件事：JS 执行和渲染（样式、布局、绘制）在同一个主线程上排队，任务不结束，后面的全得等。所以用户说的"点了没反应"不是修辞，是那 440 毫秒里点击事件真的躺在队列里。修法也就具体了：把长任务切开（分片处理、`requestIdleCallback`、`scheduler.postTask`），或者把纯计算挪进 Web Worker，让主线程能在中间回来画一帧、处理一次输入。',
      whyNot: [
        {
          key: 'b',
          reason:
            '60 毫秒只是"任务结束之后"那段处理加绘制的时间，440 毫秒的排队不在里面。用户感知的延迟是"手指按下到画面变化"，排队必须算进去——把排队从账上抹掉，正是"我优化了它还是说卡"的常见原因。',
        },
        {
          key: 'c',
          reason:
            '方向对了但数字错了：点击发生在 t=180，从那之后只剩 620 − 180 = 440 毫秒要等。填 620 等于假设"任务开始之前用户就得开始等"，把已经过去的那 180 毫秒重复算了一遍。',
        },
        {
          key: 'd',
          reason:
            '合成线程只能把**已经画好**的图层叠上去。主线程没跑完样式计算、布局、绘制，就没有新图层可合成，画面只能停在上一帧——所以丢的不是 0 帧，是整段 620 毫秒。能绕开主线程的只有那些已经提升成层、由 `transform` / `opacity` 驱动的声明式动画，跟这里被 JS 占住的主线程是两码事。',
        },
      ],
      takeaway: '一帧 16.7 毫秒，占住主线程 620 毫秒就是连丢 37 帧；用户感受到的不是「慢」，是「没反应」。',
    },
    tags: ['web', 'render', 'performance', 'long-task', 'frame'],
    hints: [
      '先算排队：点击发生在 t=180，任务到 t=620 才结束，中间差多少。',
      '一帧的预算是 1000 ÷ 60 毫秒，用 620 去除它。',
    ],
    sources: [
      {
        label: 'MDN · Populating the page: how browsers work（主线程与渲染的分工）',
        url: 'https://developer.mozilla.org/en-US/docs/Web/Performance/How_browsers_work',
      },
      {
        label: 'W3C · Long Tasks API（超过 50ms 的任务如何定义与观测）',
        url: 'https://www.w3.org/TR/longtasks/',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '等了约 500ms（排队 440 + 处理后出帧 60）；620ms 里按 16.7ms 一帧算，约 37 帧画不出来',
      },
      {
        key: 'b',
        text: '等了约 60ms：任务一结束就处理完了，排队那段时间用户感觉不到',
      },
      {
        key: 'c',
        text: '等了 620ms：点击必须等整个任务从头跑完，包括它之前那 180ms',
      },
      {
        key: 'd',
        text: '一帧都没丢：绘制在合成线程上完成，主线程忙不影响出帧',
      },
    ],
    answer: ['a'],
  },

  /* -------------------------------------------------------- 4 · 重排与重绘 */
  // 考点：render.ts「改 width 触发重排、改 color 只触发重绘」的分段识别。
  // 数字来源：① 2+14+9+3 = 28ms，② 2+11+3 = 16ms，两次差 12ms；
  // 关键在于 ② 没有 Layout 行，而它的 Paint 反而比 ① 多 2ms（11 对 9）。
  {
    id: 'q-web-render-2',
    track: 'web',
    difficulty: 2,
    scenario:
      '同事在调一个卡顿的按钮。他改了两版样式，每次都用 Performance 面板录一段，只看主线程那几段。两次都只动了一个 CSS 属性，trace 里 ① 有 `Layout`、② 没有。',
    prompt: '① 合计 28ms、② 合计 16ms，而 ② 里根本没有 `Layout` 这一行。这两次分别最可能改了什么？',
    artifact: {
      type: 'devtools',
      waterfall: [
        { label: '提交 ① · Recalculate Style', ms: 2 },
        { label: '提交 ① · Layout', ms: 14 },
        { label: '提交 ① · Paint', ms: 9 },
        { label: '提交 ① · Composite Layers', ms: 3, note: '① 合计 2+14+9+3 = 28ms' },
        { label: '提交 ② · Recalculate Style', ms: 2 },
        { label: '提交 ② · Paint', ms: 11 },
        { label: '提交 ② · Composite Layers', ms: 3, note: '② 合计 2+11+3 = 16ms' },
      ],
    },
    explain: {
      why:
        '先看 ①：`Recalculate Style` 之后跟着 `Layout`、`Paint`、`Composite`，四段相加 2 + 14 + 9 + 3 = 28 毫秒，工序一道没少——这正是"改了盒子的位置或大小"的指纹，比如 `width`、`margin`、`font-size`。几何一变，这个盒子自己要重算，后面的兄弟要让位，包着它的父元素可能还得重新分配空间，所以那 14 毫秒算的是整棵受影响的子树。再看 ②：`Recalculate Style` 之后直接跳到 `Paint`，`Layout` 那一行根本不存在，合计 2 + 11 + 3 = 16 毫秒。少了布局还能重画，说明几何没动、只是同一个矩形里填的像素换了颜色——`color`、`background-color` 这一类。顺便注意 ② 的 `Paint` 是 11 毫秒，比 ① 的 9 毫秒还多：跳过布局并不保证重绘更便宜，它只保证"不用重新算位置"。所以判断一次改动贵不贵，只问一句：**它有没有改变盒子的位置或大小。**',
      whyNot: [
        {
          key: 'b',
          reason:
            '方向反了。`color` 只换像素、不改几何，trace 里应该没有 `Layout`；`width` 改了几何，必然带 `Layout`。而输出里带 `Layout` 的是 ①，所以 ① 才是改几何的那一次，② 才是换颜色的那一次。',
        },
        {
          key: 'c',
          reason:
            'Performance 面板是按阶段分别记录主线程任务的，`Layout` 是一个独立条目；没有这一行就是这一步没有执行，不是被并进 `Paint`。判断依据是"有没有这一行"，不是"我觉得它应该在里面"。',
        },
        {
          key: 'd',
          reason:
            '没有 `Layout` 不等于什么都没做：`Paint` 11 毫秒 + `Composite` 3 毫秒是实打实的工作量——它把像素重新填了一遍、把图层重新叠了一遍，只是没重算位置和尺寸。把"没重排"读成"没干活"，会让你以为改颜色是免费的。',
        },
      ],
      takeaway: '判断一次改动贵不贵，只问一句：它有没有改变盒子的位置或大小。改了就是重排，没改最多是重绘。',
    },
    tags: ['web', 'render', 'reflow', 'repaint', 'performance'],
    hints: [
      '先看 ② 少了哪一行，再看那一行通常由什么触发。',
      '两次的 `Paint` 是 9ms 和 11ms——这个细节说明"省掉布局"和"重绘变便宜"不是一回事。',
    ],
    sources: [
      {
        label: 'MDN · Critical rendering path（样式、布局、绘制、合成的顺序）',
        url: 'https://developer.mozilla.org/en-US/docs/Web/Performance/Critical_rendering_path',
      },
      {
        label: 'MDN · Reflow（布局重算的含义）',
        url: 'https://developer.mozilla.org/en-US/docs/Glossary/Reflow',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '① 改的是几何（`width` / `margin` / `font-size` 一类），Layout 必须重跑；② 改的是只换填充的属性（`color` / `background-color`），几何没变，Layout 整个跳过',
      },
      {
        key: 'b',
        text: '① 改的是 `color`，② 改的是 `width`——颜色的影响面更大，所以才会牵动重排',
      },
      {
        key: 'c',
        text: '两次都重排了，② 只是把 Layout 的时间合并进了 Paint 那一行',
      },
      {
        key: 'd',
        text: '② 没有 Layout，说明那次改动浏览器什么都没做，属于空提交',
      },
    ],
    answer: ['a'],
  },

  /* -------------------------------------------------------- 5 · 强缓存配置反了 */
  // 考点：cache.ts「入口短命、资源长命」+「content hash 让 URL 成为缓存键」。
  // 数字来源：31536000 = 365 × 24 × 3600（一年），题干会把这个算式写出来；
  // 两个 URL 的响应头是并排的，改动点只有 Cache-Control 一行。
  {
    id: 'q-web-cache-1',
    track: 'web',
    difficulty: 2,
    scenario:
      '上线前 review 缓存配置。你把两个东西的响应头并排打出来：站点入口 `/`，和构建产物 `/assets/app.3f9a1c.js`（文件名里的 `3f9a1c` 是打包时按内容算出来的 hash）。',
    prompt: '这套配置发一次版会出现什么现象？病根在哪一行？',
    artifact: {
      type: 'curl',
      content: `$ curl -sI https://shop.example.com/
HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Cache-Control: public, max-age=31536000
ETag: "a1b2c3"

$ curl -sI https://shop.example.com/assets/app.3f9a1c.js
HTTP/1.1 200 OK
Content-Type: application/javascript; charset=utf-8
Cache-Control: no-cache
ETag: "9f3c2b1a"`,
    },
    explain: {
      why:
        '`31536000` 是 365 × 24 × 3600 秒，也就是整整一年——这个数字给了 HTML。于是用户第一次访问之后，一年之内浏览器都不会再来问 `/`，它手上那份 HTML 里写的还是**旧的** `app.<hash>.js` 文件名。而构建产物这边恰好相反：它带 `no-cache`，每次用之前都要回源确认。问题是这个文件名里已经带了内容 hash，内容一改文件名就变，这一份内容永远不会在原地变——给它 `no-cache`，是在为一个不会变的东西反复付往返成本。标准姿势是把两者对调：**入口短命，资源长命**。HTML 用 `no-cache`（或很短的 `max-age`），每次回源确认，它是那张"指向新文件名"的地图；带 hash 的 JS / CSS 用 `max-age=31536000, immutable`，一年内连刷新都不问。这样发版时你只需要换文件名：旧 URL 那份副本没人再要，等于自然失效，不需要通知任何用户清缓存。',
      whyNot: [
        {
          key: 'b',
          reason:
            '"HTML 改得少"恰恰是它最危险的地方：改得少不等于不改，而它一旦改了，旧 HTML 会把所有用户指向旧的文件名。判断依据不是"改动频率"，而是"URL 会不会随内容变"——带 hash 的文件名会变，HTML 的 URL 不会。',
        },
        {
          key: 'c',
          reason:
            '`no-store` 连副本都不留，每次访问都全量重下。缓存首先是容量手段：一个页面几十到上百个请求、字节在 MB 量级，全都不存等于把源站带宽和磁盘压回第一天的水平。而且它治不了这次的病——病根是入口被锁了一年，不是存得太久这件事本身。',
        },
        {
          key: 'd',
          reason:
            '`no-cache` 已经保证了"每次用之前都问"，它并不旧；真正让用户跑旧代码的，是挂在 HTML 上那行 `max-age=31536000`——浏览器连问都不问，直接用手上那份写着旧文件名的 HTML。把 JS 改成 `no-store` 只会让每次访问更贵，问题一点没动。',
        },
      ],
      takeaway: '入口短命，资源长命：HTML 每次回源确认，带 content hash 的文件名缓存一年。',
    },
    tags: ['web', 'cache', 'cache-control', 'content-hash', 'release'],
    hints: [
      '先把 `31536000` 换算成天，再看它挂在了哪个 URL 上。',
      '文件名里的 `3f9a1c` 会随内容变——那"内容在原地变"这件事对它是成立还是不成立？',
    ],
    sources: [
      {
        label: 'RFC 9111 · HTTP Caching（新鲜度、no-cache 与 no-store 的区别）',
        url: 'https://www.rfc-editor.org/rfc/rfc9111',
      },
      {
        label: 'RFC 8246 · HTTP Immutable Responses',
        url: 'https://www.rfc-editor.org/rfc/rfc8246',
      },
      {
        label: 'MDN · HTTP caching',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching',
      },
    ],
    kind: 'single',
    options: [
      {
        key: 'a',
        text: '正好反了：HTML 该用 `no-cache`（每次回源确认，它是指向新文件名的入口），带 hash 的 JS 该用 `max-age=31536000, immutable`。照现在这样，用户一年内看不到新 HTML，而永远不会原地变的 JS 反而每次都要问',
      },
      {
        key: 'b',
        text: '现在这样是对的：HTML 很少改所以长缓存，JS 经常改所以每次都确认',
      },
      {
        key: 'c',
        text: '两个都改 `no-store` 最安全，谁也不会看到旧内容',
      },
      {
        key: 'd',
        text: '把 JS 那行的 `no-cache` 改成 `no-store`，就能保证用户每次拿到最新代码',
      },
    ],
    answer: ['a'],
  },

  /* -------------------------------------------------------- 6 · CDN 分层命中 */
  // 考点：cache.ts「CDN 命中的收益是没有那段路」+ s-maxage 与 max-age 分属两套判断。
  // 数字来源：604800 = 7 × 86400；86400 = 24 × 3600；51234 ÷ 3600 ≈ 14.2 小时。
  // 三个数的相对大小（14.2h < 7d，14.2h > 1d）就是整道题的推理链。
  {
    id: 'q-web-cache-2',
    track: 'web',
    difficulty: 3,
    scenario:
      '图片站上了 CDN。有人报"换了图还是旧的"，你去查响应头。同一个站点的两张图：一张是上周上线的 banner，一张是刚传的新图。',
    prompt: '第一份响应里 `Age: 51234` 和 `X-Cache: HIT` 同时出现。这次请求到底发生了什么？浏览器和边缘节点各自的判断是什么？',
    artifact: {
      type: 'curl',
      content: `$ curl -sI https://img.example.com/banner.9c1f2a.png
HTTP/1.1 200 OK
Cache-Control: public, max-age=86400, s-maxage=604800
Age: 51234
X-Cache: HIT
X-Cache-Lookup: HIT
Server: nginx

$ curl -sI https://img.example.com/new.4d8e0b.png
HTTP/1.1 200 OK
Cache-Control: public, max-age=86400, s-maxage=604800
Age: 0
X-Cache: MISS
Server: nginx`,
    },
    explain: {
      why:
        '先把三个数字变成人话。`s-maxage=604800` = 7 × 86400 秒 = 7 天；`max-age=86400` = 24 × 3600 秒 = 1 天；`Age: 51234` ≈ 51234 ÷ 3600 ≈ 14.2 小时。三个数放在一起，两个缓存的判断就分开了。**边缘节点**：它自己那份已经放了 14.2 小时，小于 `s-maxage` 的 7 天，所以对它是新鲜的——`X-Cache: HIT` 就是它直接把副本给了你，没有回源，这趟跨洲往返省掉了。**浏览器**：它手上那份也放了 14.2 小时，但 `max-age` 只有 1 天，早就过期了，所以这次请求本身就是它"拿着过期副本去问"的结果——只是它问到的是边缘，不是源站。对照下面那张新图：`X-Cache: MISS`、`Age: 0`，那才是真的回源，也是 CDN 上最贵的一类请求。所以"换了图还是旧的"在这份头里的解释很直接：边缘那份还没到 7 天，它认为自己仍然有效，回源的触发条件根本没满足。',
      whyNot: [
        {
          key: 'b',
          reason:
            '`Age` 量的是**这份响应在缓存里待了多久**，不是源文件有多老。文件本身的年龄要看 `Last-Modified`（这份响应里没有），而"内容什么时候被改过"根本不会写在 `Age` 里。把 51234 读成"图片 14 小时前更新过"，会让你把缓存问题误判成发布问题。',
        },
        {
          key: 'c',
          reason:
            '方向反了。回源的标志就是下面那张图的样子：`X-Cache: MISS`、`Age: 0`——它刚从源站取回来，还没在缓存里待过。`Age: 51234` 加 `HIT`，恰恰说明它**没有**回源。浏览器那份过期只决定"要不要发这个请求"，回不回源由边缘自己那份新不新鲜（`s-maxage`）决定。',
        },
        {
          key: 'd',
          reason:
            '正好相反：`s-maxage` 里的 s 指 shared，专供 CDN、反向代理这类**共享缓存**；`max-age` 管的是浏览器这类私有缓存。两个都在时，共享缓存优先用 `s-maxage`——这正是同一份响应能在边缘撑 7 天、在用户机器上只撑 1 天的原因。',
        },
      ],
      takeaway:
        '`Age` 是副本的岁数，不是文件的岁数；`X-Cache: HIT` 只说边缘那份还新鲜——它和浏览器那份过没过期，是两个独立判断。',
    },
    tags: ['web', 'cache', 'cdn', 'age', 's-maxage'],
    hints: [
      '先把 `s-maxage`、`max-age` 换成天，再和 `Age` 换算出来的小时数比大小。',
      '对照第二张图：`MISS` 配 `Age: 0`，那才是回源长什么样。',
    ],
    sources: [
      {
        label: 'RFC 9111 · HTTP Caching（Age 语义与 s-maxage 对共享缓存的约束）',
        url: 'https://www.rfc-editor.org/rfc/rfc9111',
      },
      {
        label: 'MDN · HTTP caching',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '边缘那份副本已放了 51234 秒（约 14 小时）：小于 `s-maxage` 的 7 天，所以边缘命中、没回源；但它大于 `max-age` 的 1 天，说明浏览器那份早过期了——这次是浏览器来问边缘',
      },
      {
        key: 'b',
        text: '`Age: 51234` 说明源站上的这张图是 14 小时前更新的',
      },
      {
        key: 'c',
        text: '`Age` 大于 `max-age`，所以这次请求一定是回源新取的',
      },
      {
        key: 'd',
        text: '`s-maxage` 是给浏览器看的，`max-age` 才是给 CDN 看的',
      },
    ],
    answer: ['a'],
  },

  /* -------------------------------------------------------- 7 · 谁在拒绝证书 */
  // 考点：https.ts「信任是一份本地名单」「伪造的证书签不出可信的链」。
  // 数字来源：curl 的退出码 (60) 与端口 443 都印在输出里；openssl 两行
  // （subject / issuer）就是客户端实际拿到的证书内容，对照即可，不用算数。
  {
    id: 'q-web-https-1',
    track: 'web',
    difficulty: 2,
    scenario:
      '内网新站上线，运维把自建 CA 签的证书装好了，浏览器里还是红的：`NET::ERR_CERT_AUTHORITY_INVALID`。运维说"证书明明在服务器上，是它在拒绝我"。你在自己机器上跑了两条命令。',
    prompt: '这条 `(60)` 的拒绝究竟发生在哪一端？服务器知不知道自己被拒绝了？',
    artifact: {
      type: 'curl',
      content: `$ openssl s_client -connect internal.example.com:443 -servername internal.example.com </dev/null 2>/dev/null \\
  | openssl x509 -noout -subject -issuer
subject=CN = internal.example.com
issuer=CN = Example Internal CA

$ curl -I https://internal.example.com/
curl: (60) SSL certificate problem: unable to get local issuer certificate
More details here: https://curl.se/docs/sslcerts.html`,
    },
    explain: {
      why:
        '`subject` 是 `internal.example.com`、`issuer` 是 `Example Internal CA`——证书本身完全正常，名字对得上、签发者也写得清楚。问题出在**客户端这一端**：curl（和浏览器）拿到证书链之后，会沿着"谁签的"一路往上追，追到一张自己信任库里的根证书为止。追到 `Example Internal CA` 就断了，因为这个自建根不在你机器的信任库里，于是客户端自己把连接断掉，报出 `(60)`。服务器全程是正常的——它把证书完整发了出来，握手在它那边看起来还在进行，它甚至不知道你这边拒绝了；它只会看到对端把连接关掉。Chrome 那条 `NET::ERR_CERT_AUTHORITY_INVALID` 是同一个原因的不同措辞：`AUTHORITY_INVALID` 说的就是"签发链上没有我认识的可信 CA"。所以修法不在服务器上，而在客户端：把内网根证书装进需要访问它的机器的信任库，或者换一张公共 CA 签的证书。运维那句"是它在拒绝我"，方向正好指反了。',
      whyNot: [
        {
          key: 'b',
          reason:
            '证书已经完整送到客户端了——`subject` 和 `issuer` 这两行就是从拿到的证书里解出来的。如果服务器真在"拒绝"，你根本拿不到证书内容，只会看到连接被重置或者超时。断点在校验这一步，不在发送这一步。',
        },
        {
          key: 'c',
          reason:
            '这份输出里 `subject` 与域名完全一致、`issuer` 就是那个自建 CA，失败原因是"链追不到本地信任的根"，既不是名字不符，也没有被篡改的痕迹。篡改会表现为名字对不上、签发者可疑；而且判定者始终是本机，不是中间设备。',
        },
        {
          key: 'd',
          reason:
            '`curl: (60)` 正是 curl 自己校验证书失败后的结果——它默认就校验，只有显式加 `-k` / `--insecure` 才跳过。把"校验证书"当成浏览器的专利，会让你在 CI、脚本、`wget`、数据库客户端里反复踩同一个坑。',
        },
      ],
      takeaway:
        '证书校验是客户端在做：它拿你机器上那份根证书名单一路往上追，追不到就自己断线——服务器连你拒绝过都不知道。',
    },
    tags: ['web', 'https', 'tls', 'certificate', 'curl'],
    hints: [
      '`subject` 和 `issuer` 这两行是谁读出来的？能读出来说明什么？',
      '想一下：如果服务器在拒绝，你还能拿到证书内容吗？',
    ],
    sources: [
      {
        label: 'RFC 5280 · Internet X.509 Public Key Infrastructure（证书链与信任锚）',
        url: 'https://www.rfc-editor.org/rfc/rfc5280',
      },
      {
        label: 'RFC 8446 · TLS 1.3（§4.4 证书与 CertificateVerify 的校验要求）',
        url: 'https://www.rfc-editor.org/rfc/rfc8446',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '拒绝发生在客户端：它沿证书链往上追签发者，追到 `Example Internal CA` 就断了（这个根不在信任库里），于是客户端自己断线；服务器全程正常',
      },
      {
        key: 'b',
        text: '是服务器在拒绝：它发现自己的证书配置不对，于是主动断开了这次连接',
      },
      {
        key: 'c',
        text: '是中间设备篡改了证书，所以链校验不通过',
      },
      {
        key: 'd',
        text: '只有浏览器才校验证书，curl 默认不校验，这个 `(60)` 是别的原因',
      },
    ],
    answer: ['a'],
  },

  /* -------------------------------------------------------- 8 · HTTPS 保护哪一段 */
  // 考点：https.ts「TLS 只藏内容，不藏元数据」+「TLS 1.3 起证书在加密通道里传」。
  // 数字来源：输出里 IP、端口 443、SNI 域名、Cookie 各出现一次，
  // 逐行标注"在不在 TLS 里"就能对答案；`Encrypted Extensions` 是分界那一行。
  {
    id: 'q-web-https-2',
    track: 'web',
    difficulty: 2,
    scenario:
      '你在咖啡馆的 WiFi 上，页面是 HTTPS 的。旁边工位那个人开着抓包工具，而且不需要任何特殊手段就能看到你的流量。你把自己机器上一次 `curl -v` 的输出贴出来，逐行确认哪些信息在链路上是明文的。',
    prompt: '这份 `-v` 输出里的信息，抓包的人能看懂哪些、看不懂哪些？注意 `-v` 是 curl 打给自己人看的日志，不等于网线上的字节。',
    artifact: {
      type: 'curl',
      content: `$ curl -sv --http1.1 "https://shop.example.com/checkout" -o /dev/null
*   Trying 203.0.113.10:443...
* Connected to shop.example.com (203.0.113.10) port 443
* TLSv1.3 (OUT), TLS handshake, Client hello (1):
* TLSv1.3 (IN), TLS handshake, Server hello (2):
* TLSv1.3 (IN), TLS handshake, Encrypted Extensions (8):
* TLSv1.3 (IN), TLS handshake, Certificate (11):
* TLSv1.3 (IN), TLS handshake, Finished (20):
* SSL certificate verify ok.
> GET /checkout HTTP/1.1
> Host: shop.example.com
> Cookie: sid=8f21c4
>
< HTTP/1.1 200 OK`,
    },
    explain: {
      why:
        '分成两堆看就清楚了。**链路上明文的**：`203.0.113.10` 和 `port 443`（IP 头必须给路由器看）、`shop.example.com`（它写在 ClientHello 的 SNI 里，TLS 1.3 默认仍是明文，除非站点启用了 ECH），以及每个报文的大小、方向和时间——这些合起来就是"你在跟谁说话、说了多久、音量多大"。**在 TLS 里面的**：`GET /checkout` 请求行、`Host`、`Cookie: sid=8f21c4`，还有 `< HTTP/1.1 200 OK` 和整个响应正文。为什么它们进得去：从 `Encrypted Extensions` 那一行开始，握手后半段就已经加密，之后所有应用数据都在同一把对称密钥保护下——而这把密钥是双方各自用 Diffie-Hellman 算出来的，从来没有在报文里出现过，抓包的人手上没有任何"被加密的钥匙"可以解。最后补一句最容易读错的：`*` 开头的行是 curl 在本地打的日志，不是网线上的字节；`> ` 开头的是它构造好、加密之后才发出去的内容。',
      whyNot: [
        {
          key: 'b',
          reason:
            '`-v` 是 curl 在本机打的日志：`*` 是本地状态、`>` 是它构造的请求。这些内容确实发出去了，但发出之前已经被 TLS 加密——"curl 打印出来了"和"链路上能读到"是两件完全不同的事，把日志当抓包是这一节最常见的误读。',
        },
        {
          key: 'c',
          reason:
            '过头了。SNI 在 ClientHello 里，TLS 1.3 默认就是明文（ECH 是后来的扩展，还要站点和客户端都支持）；IP 头和端口更是必须明文，否则路由器没法转发。所以旁观者至少知道你在跟哪个域名、哪个 IP 说话。',
        },
        {
          key: 'd',
          reason:
            'TLS 1.3 起，`Certificate` 报文在 `Encrypted Extensions` 之后发送，已经在加密通道里——抓包的人看不到证书内容。而且就算看得到，证书里也只有公钥和一条身份绑定，没有私钥、没有会话密钥、也没有你的 Cookie。',
        },
      ],
      takeaway:
        'TLS 藏的是内容，不是「通话」这件事本身：谁在跟谁说话、说了多久、音量多大，仍然摆在路上。',
    },
    tags: ['web', 'https', 'tls', 'sni', 'privacy'],
    hints: [
      '先找 `Encrypted Extensions` 这一行，它是"之后都加密"的分界线。',
      '`> ` 开头的三行是在 TLS 建立之后发出去的，还是之前？',
    ],
    sources: [
      {
        label: 'RFC 8446 · TLS 1.3（SNI 在 ClientHello 中明文；Certificate 在加密通道内）',
        url: 'https://www.rfc-editor.org/rfc/rfc8446',
      },
      {
        label: 'MDN · Transport Layer Security (TLS)',
        url: 'https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Transport_Layer_Security',
      },
    ],
    kind: 'diagnose',
    options: [
      {
        key: 'a',
        text: '看得到 IP `203.0.113.10`、域名（SNI）、端口 443 和每个报文的大小与时间；看不到 `GET /checkout`、`Cookie: sid=8f21c4` 和响应正文——它们在 TLS 里面',
      },
      {
        key: 'b',
        text: '全都看得到：`-v` 打出来的每一行都是网络上的字节，包括 Cookie',
      },
      {
        key: 'c',
        text: '全都看不到：TLS 一建立连域名都加密了，旁观者只知道有个 IP 在传数据',
      },
      {
        key: 'd',
        text: '能看到证书里的 `CN=shop.example.com`，因为证书必须明文传过去才能校验',
      },
    ],
    answer: ['a'],
  },
];
