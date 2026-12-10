/**
 * C1 · 内容契约
 *
 * 每个知识章节是一个 ContentChapter 对象。用 TypeScript 而不是 MDX，
 * 是为了让 `tsc --strict` 在编译期拦住漏字段、错枚举、假 quizRefs ——
 * 八个 agent 并发写内容时，格式由编译器兜底，而不是靠人眼。
 *
 * 内联标记：任何 string 字段里可以用 **粗体** 和 `等宽`，
 * 由渲染器统一解析；不支持其它标记（不许写 HTML）。
 */

export type Track = 'web' | 'tcp' | 'db';

export type Level = 1 | 2 | 3;

/* ---------------------------------------------------------------- sections */

/** 一段可切分的正文。paragraphs 里每一项渲染成一个段落。 */
export interface ProseSection {
  kind: 'prose';
  paragraphs: string[];
}

/**
 * 类比卡片。零基础学员靠类比建立第一层模型，但类比必有失效边界，
 * 所以 breaksAt 是必填：不讲清边界，学员会带着错模型走很远。
 */
export interface AnalogySection {
  kind: 'analogy';
  subject: string;
  everyday: string;
  mapping: { tech: string; daily: string }[];
  breaksAt: string;
}

/** 编号步骤。label 是动作，detail 是为什么/看到什么。 */
export interface StepsSection {
  kind: 'steps';
  title?: string;
  items: { label: string; detail: string }[];
}

export interface TableSection {
  kind: 'table';
  caption?: string;
  head: string[];
  rows: string[][];
  note?: string;
}

export interface CodeSection {
  kind: 'code';
  lang: string;
  code: string;
  caption?: string;
  /** 只高亮需要看的行（1 起），其余保持暗色。 */
  emphasisLines?: number[];
}

/** 引一张图：要么是 lab 的某一帧，要么是内置静态图。 */
export interface DiagramSection {
  kind: 'diagram';
  ref: string;
  caption?: string;
}

/** 误解纠正块。wrong 是学员脑子里已有的错说法。 */
export interface MythSection {
  kind: 'myth';
  wrong: string;
  right: string;
  why: string;
}

/** 自问自答，点开才见答案。用来强制回想，而不是滑过去。 */
export interface CheckpointSection {
  kind: 'checkpoint';
  question: string;
  answer: string;
}

export type Section =
  | ProseSection
  | AnalogySection
  | StepsSection
  | TableSection
  | CodeSection
  | DiagramSection
  | MythSection
  | CheckpointSection;

/** 渲染器必须对这八种穷举；新增一种就必须同步改渲染器与校验。 */
export const SECTION_KINDS = [
  'prose',
  'analogy',
  'steps',
  'table',
  'code',
  'diagram',
  'myth',
  'checkpoint',
] as const satisfies readonly Section['kind'][];

/* ---------------------------------------------------------------- chapter */

export interface SourceRef {
  label: string;
  url: string;
}

export interface ContentChapter {
  id: string;
  track: Track;
  order: number;
  title: string;
  /** 一句人话。学员看目录时只读这一行。 */
  subtitle: string;
  /** 预计阅读分钟，用于排学习路径。 */
  minutes: number;
  level: Level;
  /** 开场一句提问或场景，勾住注意力。 */
  hook: string;
  /** 前置章节 id，用于生成学习路径与提示"先读这篇"。 */
  prereq: string[];
  sections: Section[];
  /** 3–5 条，结尾必给。学员合上页面能记住的就是这几条。 */
  keyPoints: string[];
  /** 章节末尾的易错点汇总，可被复习页复用。 */
  pitfalls: { wrong: string; right: string; why: string }[];
  /** 必须真实存在于题库；构建期校验。 */
  quizRefs: string[];
  /** 关联 lab；非空则章节末尾出现"去动手"入口。 */
  labRef?: string;
  /** 至少一条官方来源（RFC/MDN/官方文档）。构建期校验。 */
  sources: SourceRef[];
}
