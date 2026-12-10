# 施工手册（所有 agent 必读）

## 这个站是什么

给零基础学员讲 Web 运行原理的教学站。三条主线：Web / TCP / 数据库。
核心不是讲概念，是**拆解真实网站那一秒**：在地址栏敲下网址到屏幕上出现字，
中间到底经过了几道关。

站点在 `F:\Workspace\Projects\Dev\web-principles-lab`，React 19 + Vite 8 + TS 7，
构建后部署 GitHub Pages，路由用 hash。

## 先读这些文件，别猜

必读（按顺序）：

1. `contracts/content.ts` —— 章节和 section 的**唯一**数据契约。八种 section：
   prose / analogy / steps / table / code / diagram / myth / checkpoint。
2. `contracts/question.ts` —— 题目契约。五种题型 + 五种「真实工具输出」。
3. `contracts/ownership.ts` —— 谁写哪里。你的目录在里面。
4. `src/content/web/dns.ts` —— **写作范本**。你写的东西必须和它同一水准。
5. `src/styles/sections.css` + `src/styles/components.css` —— 可用的类名。
6. `src/core/renderer/SectionRenderer.tsx` —— 数据怎么变成 DOM。

不要读 `node_modules`。不要改 `tsconfig.json` / `vite.config.ts` / `package.json`。

## 你能写哪里

| 你是谁 | 只能新建/修改 |
|---|---|
| A1 | `src/content/web/` 下除 `dns.ts` 外的新文件 |
| A2 | `src/content/tcp/` 下的新文件 |
| A3 | `src/content/db/` 下的新文件 |
| A5 | `src/labs/network/` |
| A6 | `src/labs/storage/` |
| A7 | `src/labs/render/` |
| A8 | `src/content/quiz/` |

**任何人都不要动** `src/content/registry.ts` 和 `src/labs/registry.ts`。
登记由主 agent 统一做——你碰它就会和别人撞车。

也不要改 `contracts/`、`src/core/`、`src/styles/`、`src/app/`。
发现契约不够用，停下写报告，不要自己扩。

## 内容质量底线

这是给学员看的，不是给搜索引擎看的。硬要求：

- **每个 section 必须回答"为什么"**，不只是"是什么"。
  - 错：`DNS 是域名系统，负责把域名解析成 IP。`
  - 对：`DNS 存在的理由是人记不住 142.250.66.78 这种数字，而机器不认 google.com 这种名字。`
- **不许百科腔**：不许出现"随着互联网的发展"、"众所周知"、"本文将介绍"。
- **不许编数据**：讲延迟、讲包大小、讲磁盘 IO，要么给可验证的量级（并注明"量级"），
  要么不提。RFC 编号要真的对得上。
- **每个章节至少一个 `analogy` 段**，且 `mapping` 至少 3 行，`breaksAt` 必须写清
  这个比方在哪里失灵——这是学员最容易带着错误直觉走远的地方。
- **每个章节至少一个 `myth` 段**（常见错误认知 + 纠正）。
- **每个章节 `keyPoints` 至少 3 条**，每条是能拿去做判断题的一句话。
- **`sources` 至少 1 条**，真实可访问的 RFC / MDN / 官方文档。URL 要真的存在。
- 一次讲透一件小事，不要在一节里塞五个话题。

## 代码风格

- 导出 `export const xxxChapter: ContentChapter = {...}`，变量名 camelCase。
- 字符串里如果要写反引号或 `${`，用转义；普通中文直接写。
- 行内格式只支持两种：`**粗体**` 和 `` `等宽` ``。不要写 HTML，不要写 Markdown 链接
  （`Inline` 不解析 `[]()`，会被当成纯文本原样显示）。
- 不引入任何新依赖。

## 验收（你自己跑，别问我）

```powershell
cd F:\Workspace\Projects\Dev\web-principles-lab
npx tsc --noEmit
```

**必须零 error** 才算完工。tsc 过不了就是没写完。

如果你写的 lab 有纯逻辑部分（帧生成、状态推进、计算），补一个 `model.test.ts`
覆盖算术关系，跑 `npx vitest run src/labs/<你的目录>` 要过。

## 熔断规则（硬要求，来自契约 C7）

**同一个手段连续失败 2 次，立刻停手。** 不要再试第三次、不要换个法子绕。

停下时回报，格式固定：

```
【已熔断】
摩擦类型：env | contract | logic | permission | unknown
我原本想：
撞到的事实：（贴原始报错首行，不要转述）
我的下一个手段：（如果还有）
```

不许把失败写成"已完成"，不许用"大概/可能"掩盖报错。

## 回报格式（完工时）

```
【完工】
文件：
- src/content/tcp/xxx.ts（N 个 section：prose×a analogy×b steps×c ...）
章节 id：
一句话说明这节讲清了什么：
tsc：通过 / 未通过（附报错首行）
我判断的不足：（诚实写，不要为了好看省略）
```
