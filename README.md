# 点下去之后

**从地址栏到屏幕亮起，中间到底发生了什么。**

这门课不背概念。它把「你敲下回车」到「屏幕上出现字」之间的那一秒钟，拆成 12 站，一站一站走完：名字怎么变成地址（DNS）、请求长什么样（HTTP）、锁怎么上（HTTPS）、包怎么排着队过去（TCP）、数据怎么躺进磁盘（数据库）。

每站都能自己动手：按一下，看下一帧；改一个数，看结构怎么变；做一道题，用真实的 `curl` 输出和抓包记录判断哪个环节出了问题。

**在线地址**：<https://3236740454-cloud.github.io/web-principles-lab/>

学员点开就能用，不需要注册、不需要装东西，手机也能开。

---

## 里面有什么

| 主线 | 章节 | 动手演示 | 题目 |
| --- | --- | --- | --- |
| **Web** — 网页是怎么跑起来的 | 5 节：问路 / 一个请求一张明信片 / 拿到 HTML 之后 / 第二次打开为什么快 / 锁上门再说话 | 加载瀑布 | 11 道 |
| **TCP** — 三次握手的真相 | 3 节：三行报文 / 丢了怎么办 / 路上堵了怎么让 | 逐帧握手 | 5 道 |
| **DB** — 数据库怎么存数据 | 4 节：B+ 树 / 索引 / LSM / 事务 | B+ 树查找、一帧的流水线 | 13 道 |

- **12 章正文**：每章都有「打个比方」（能把技术概念映射到日常经验的类比，并且明确标出这个比方在哪里失效）、「容易错的地方」（常见误解 ✕ 对的说法 ✓ 为什么）、「来源」（RFC / MDN 原文链接）。
- **4 个可停帧演示**：不是自动播放的动画。每一帧都停得住、能后退、能跳到关键帧，旁边写着「现在发生了什么」。
- **29 道题**：题干给的是真实工具的输出——`curl` 的耗时、DevTools 的瀑布、Wireshark 的三帧、`EXPLAIN` 的执行计划。考的是「你能不能把这些数字读成一句话」。每道题的所有选项都附解释，包括错的为什么错。

---

## 在本地跑

```bash
npm install
npm run dev        # http://localhost:5173
```

其他命令：

```bash
npx tsc --noEmit   # 只做类型检查
npx vitest run     # 跑单元测试（lab 的计算模型 + 内容注册表一致性）
npm run build      # 产出 dist/
```

---

## 目录

```
contracts/          内容的形状（TypeScript 类型，改内容前先看这里）
src/
  content/          全部文字内容，一个文件一章
    web/  tcp/  db/   12 章正文
    quiz/             29 道题（sites.ts 是 9 道"真实网站"题，其余按主题分文件）
    registry.ts       把上面全部挂起来的地方（唯一的登记点）
  core/             渲染引擎
    inline.tsx        行内标记（`代码`、**粗体**）
    renderer/         按 section.kind 分派到具体区块组件
    ui/blocks.tsx     可复用的区块（类比、易错点、要点…）
  labs/             4 个演示，每个一个目录：组件 + model.ts（纯函数）+ model.test.ts
    registry.ts       把 lab 挂到 id 上的地方
  app/              页面：首页 / 章节 / 演示 / 题库
  styles/           tokens 先行，其余按域拆开
```

**为什么文字和代码分开**：内容全在 `src/content/`，改文案不用碰组件；`contracts/` 定死了每一章必须有哪些部分，漏写一个字段 `tsc` 当场报错，不会等到页面上出现空白才发现。

---

## 怎么改

### 加一章

1. 在 `src/content/web/`（或 `tcp/`、`db/`）新建一个 `.ts`，导出一个 `Chapter` 对象。照着隔壁文件的形状写，字段含义看 `contracts/chapter.ts`。
2. 在 `src/content/registry.ts` 里 import 它，塞进 `CHAPTERS` 数组对应 track 的位置。
3. `npx tsc --noEmit` —— 少字段、拼错字段名会立刻报出来。
4. `npx vitest run` —— `registry.test.ts` 会检查顺序号连续、`labRef` / `quizRefs` 指向的 id 真的存在。

### 加一道题

1. 在 `src/content/quiz/` 里写一个 `Question`（形状见 `contracts/question.ts`）。七种题型：`single` 单选、`multi` 多选、`judge` 判断、`diagnose` 诊断、`design` 设计、`order` 排序、`fill` 填空。
2. 挂进 `src/content/registry.ts` 的 `QUESTIONS`。
3. 把题号写进某一章的 `quizRefs`，那道题才会出现在章节页底部。
4. 硬要求：`explain.whyNot` 要覆盖**每一个**错误选项（不是只解释正确答案）；`sources` 只放能点开的真链接。

### 加一个演示

1. 建 `src/labs/<id>/`：`XxxLab.tsx`（界面）、`model.ts`（把计算抽成纯函数，不碰 React）、`model.test.ts`（测纯函数）。
2. 在 `src/labs/registry.ts` 里 import 组件，往 `LABS` 加一条 `LabEntry`。
3. 想让它出现在某章末尾，就把 `labRef` 指向这个 id。不指向任何章也没关系，`/labs` 列表里照样有。
4. 状态机设计有一条底线：**每一帧都要能停住并且自解释**。不要做「必须连看三遍才懂」的动画。

---

## 视觉约束

这些不是审美偏好，是为了让 12 站看起来是同一门课：

- **三色语义固定**：青 `#5e9c8b` = 你（客户端 / 起点）；琥珀 `#dfa23d` = 路上（网络 / 一个个包）；朱红 `#c8452d` = 对面（服务端 / 终点）。全站不串。
- **圆角恒为 0**。硬边、直角、细线。不用阴影堆层次。
- 标题用宋体（`--font-display`），正文用黑体（`--font-body`），代码和数字用等宽（`--font-mono`）。
- 颜色都在 `src/styles/tokens.css`，和 `contracts/index.ts` 的 `TOKENS` 一一对应。改一边必须改另一边。

---

## 部署

线上跑的是 `gh-pages` 分支，GitHub Pages 直接托管里面的静态文件。改完内容发布一条命令：

```bash
npm run deploy
```

它做三件事：跑 `build`（含 `tsc --noEmit`，类型不过就不发布）→ 把 `dist/` 在临时目录里做成一条 `gh-pages` 分支 → 推上去。当前工作区不受影响，也不需要手动整理 `dist/`。GitHub 收到后一分钟内重新发布。

仓库名改了也不用改代码：`vite.config.ts` 的 `base` 是 `process.env.VITE_BASE ?? '/web-principles-lab/'`，构建前设一下 `VITE_BASE` 就行。

### 为什么用分支而不是 Actions

完整的 Actions 配置留在 `docs/actions-deploy.yml`。它比分支托管更严谨——推 `main` 就自动跑类型检查、单测、构建，坏版本发不出去——但启用它有个前置条件：**推送用的 token 必须有 `workflow` scope**。这台机器上存的是 OAuth App token，没有这个 scope，带 `.github/workflows/` 的提交会被 GitHub 拒收：

```
refusing to allow an OAuth App to create or update workflow
`.github/workflows/deploy.yml` without `workflow` scope
```

以后换了有 `workflow` scope 的 token，把这个文件移回 `.github/workflows/deploy.yml`，再把仓库 **Settings → Pages → Source** 从「Deploy from a branch」改成「GitHub Actions」，就自动接管了。

### 本机网络备注

这台机器 `api.github.com` 通，但 `github.com:443` 的 DNS 解析结果不可达（返回到 `20.247.166.64`，连不上）。可用地址是 `140.82.114.4`，所以推送时要钉住 IP：

```bash
GIT_PUSH_RESOLVE=github.com:443:140.82.114.4 npm run deploy
```

同理，`git push` 也要加 `-c http.curloptResolve=github.com:443:140.82.114.4`。换一台网络正常的机器就不需要了。

## 技术栈

Vite + React + TypeScript，路由用 hash 模式（`#/web/web.dns`）——好处是静态托管不需要 404 重写规则，任何静态服务器丢上去都能用。样式是手写 CSS + CSS 变量，没引 UI 框架：这门课的重点是讲清楚机制，界面不该抢戏。
