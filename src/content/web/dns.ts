import type { ContentChapter } from '../../../contracts';

/**
 * 样板章节：内容质量标杆。
 * A1 写其余 web 章节时按这一篇的密度、类比粒度、来源规范来对齐。
 */
export const webDns: ContentChapter = {
  id: 'web.dns',
  track: 'web',
  order: 1,
  title: '敲下网址之后，第一件事是问路',
  subtitle: '浏览器不知道 google.com 在哪台机器上，它得先问',
  minutes: 7,
  level: 1,
  hook: '你在地址栏敲下网址、按下回车，屏幕还是一片白。就在这片白里，有一场问路已经发生了。',
  prereq: [],
  sections: [
    {
      kind: 'prose',
      paragraphs: [
        '网络里的机器互相找对方，靠的不是名字，是**地址**——一串数字，叫 IP 地址。',
        '人记不住 `142.250.66.78` 这种数字，人记得住 `google.com`。于是中间必须有一样东西，把名字翻译成数字。',
        '这件事叫 **DNS**（域名系统）。它是整个 Web 的第一跳，也是所有"网站打不开"排查的第一步。',
      ],
    },
    {
      kind: 'analogy',
      subject: 'DNS',
      everyday: '一本到处都有的电话簿',
      mapping: [
        { tech: '域名（google.com）', daily: '你要找的人名' },
        { tech: 'IP 地址（142.250.66.78）', daily: '他家的门牌号' },
        { tech: 'DNS 服务器', daily: '问询台：报名字，给你号码' },
        { tech: '本地 DNS 缓存', daily: '你自己抄在便利贴上的号码' },
      ],
      breaksAt:
        '电话簿是印好的、不变的；DNS 是活的。同一个域名，在北京和在上海可能解析出不同的 IP（CDN 就是这么干的），一分钟后也可能变。而且"问号码"这件事本身要走网络，是要花时间的。',
    },
    {
      kind: 'steps',
      title: '一次解析，按顺序问四个人',
      items: [
        {
          label: '先问自己：浏览器缓存',
          detail: '浏览器记着最近查过的域名。查到了就直接用，一毫秒都不用等。这是最快的一步，也是"第二次打开同一个网站会更快"的原因之一。',
        },
        {
          label: '再问系统：操作系统缓存和 hosts 文件',
          detail: '操作系统也有一份缓存。`hosts` 文件是一张本地手写的小电话簿，优先级很高——开发时把域名指到本机，改的就是它。',
        },
        {
          label: '问递归解析器：通常是运营商或公共 DNS',
          detail: '这一位是"帮你跑腿的人"。你只问它一次，它负责替你问遍全世界，然后把答案带回来。`8.8.8.8`、`223.5.5.5` 就是这类服务。',
        },
        {
          label: '它替你问：根 → 顶级域 → 权威',
          detail: '解析器先问根服务器"`.com` 谁管"，再问 `.com` 服务器"`google.com` 谁管"，最后问 `google.com` 的权威服务器要具体 IP。这三步是**迭代**——每一步都只告诉你"下一个该问谁"。',
        },
        {
          label: '答案带回来，顺便缓存一段时间',
          detail: '解析器把结果给你，并按这条记录的 TTL（存活时间）缓存。TTL 是 300 秒，就意味着这 5 分钟内别人再问，它不用再跑一趟。',
        },
      ],
    },
    {
      kind: 'table',
      caption: '两个容易混的说法：递归查询 vs 迭代查询',
      head: ['', '谁在跑腿', '典型场景'],
      rows: [
        ['递归查询', '被问的一方负责把最终答案拿到手', '你的电脑 → 递归解析器'],
        ['迭代查询', '被问的一方只告诉你"下一个问谁"', '递归解析器 → 根/顶级域/权威'],
      ],
      note: '一句话记：**你只问一个人，那个人问一圈**。你这边是递归，它那边是迭代。',
    },
    {
      kind: 'code',
      lang: 'bash',
      caption: '亲自量一次：这 4 个数字对应 4 个阶段',
      code: `curl -o /dev/null -s -w "DNS %{time_namelookup}s\\nTCP %{time_connect}s\\nTLS %{time_appconnect}s\\n首字节 %{time_starttransfer}s\\n" https://example.com`,
      emphasisLines: [1],
    },
    {
      kind: 'prose',
      paragraphs: [
        '`time_namelookup` 就是"问路"花的时间。它通常是四段里最短的，但如果这里是 3 秒，问题一定在 DNS，不在服务器。',
        '这就是为什么排查要先分段量，而不是笼统地说"网站慢"。',
      ],
    },
    {
      kind: 'myth',
      wrong: '域名解析一次，以后就一直记住这个 IP 了',
      right: '会过期。每条记录都带 TTL，到点作废，要重新问。',
      why: '因为服务器会搬家、CDN 会按地区换 IP、故障时要做切换。如果永久记住，网站换了地址你就永远打不开。TTL 就是"这条信息能信多久"的保鲜期。',
    },
    {
      kind: 'checkpoint',
      question: '有人说"我把 DNS 换成了更快的公共 DNS，网页打开快多了"。这句话在什么情况下成立，什么情况下是错觉？',
      answer:
        '成立：原本的 DNS 很慢或经常超时，而你的浏览器/系统缓存又没命中，那么每次冷启动都要吃这段延迟。换掉它确实能省。是错觉：网站本身慢在 TLS 或服务器处理上，DNS 只占几十毫秒，换了也感觉不出来。判断方法就是上面那条 curl，看 time_namelookup 到底占多少。',
    },
  ],
  keyPoints: [
    'DNS 只做一件事：把名字换成 IP 地址。',
    '顺序是 浏览器缓存 → 系统缓存 → 递归解析器 → 根/顶级域/权威。',
    '你这边是递归（只问一个人），解析器那边是迭代（一个个问过去）。',
    '每条记录都有 TTL，缓存会过期，所以"解析结果"不是永久的。',
    '排查网站慢，先分段量：DNS、TCP、TLS、首字节，四段各自耗时。',
  ],
  pitfalls: [
    {
      wrong: '改了域名解析，立刻全世界生效',
      right: '要等旧记录的 TTL 过期，各地才陆续看到新地址',
      why: '缓存是按 TTL 存的，没到期的缓存不会主动去查新答案。这也是"上线切流量要提前把 TTL 调小"的原因。',
    },
    {
      wrong: 'DNS 挂了就是网络断了',
      right: '网络可能是通的，只是"问路"这一步没人应答',
      why: 'DNS 是独立的一层服务。能用 IP 直接打开网站、但输域名打不开，就是典型的 DNS 故障特征。',
    },
  ],
  quizRefs: ['q-web-dns-1', 'q-web-dns-2'],
  sources: [
    { label: 'RFC 1034 · Domain names — concepts and facilities', url: 'https://www.rfc-editor.org/rfc/rfc1034' },
    { label: 'RFC 1035 · Domain names — implementation and specification', url: 'https://www.rfc-editor.org/rfc/rfc1035' },
    { label: 'MDN · What is a Domain Name?', url: 'https://developer.mozilla.org/en-US/docs/Learn/Common_questions/Web_mechanics/What_is_a_domain_name' },
  ],
};
