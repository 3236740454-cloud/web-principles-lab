import type { Track } from './content';

/**
 * C3 · 题目契约
 *
 * 核心不是背概念，是"解释真实网站工作"。所以每道题可以挂一份
 * 真实工具输出（curl / DevTools 瀑布 / 抓包三帧 / EXPLAIN / 建表语句），
 * 学员读的不是抽象叙述，是真的会看到的东西。
 *
 * 每题强制 explain.why + explain.whyNot（逐项）+ explain.takeaway。
 * 缺 whyNot 的题不算完工 —— 只讲对的那个，学员不知道自己错在哪一步。
 *
 * Track 从 content.ts 复用，不在这里重复定义：两个同名导出会让
 * `export *` 产生歧义，编译器会直接拒。
 */

export type Difficulty = 1 | 2 | 3;

export interface Option {
  key: string;
  text: string;
}

export interface ExplanationItem {
  key: string;
  reason: string;
}

/* ---------------------------------------------------------------- artifact */

/** 抓包里的单帧，字段名对齐 Wireshark 的显示习惯。 */
export interface PcapFrame {
  no: number;
  source: string;
  destination: string;
  flags: string;
  seq: number;
  ack: number;
  win: number;
  note?: string;
}

export type Artifact =
  | { type: 'curl'; content: string }
  | { type: 'devtools'; waterfall: { label: string; ms: number; note?: string }[] }
  | { type: 'pcap'; frames: PcapFrame[] }
  | { type: 'explain'; plain: string; rows: string[][] }
  | { type: 'schema'; sql: string };

/* ---------------------------------------------------------------- question */

interface QuestionBase {
  id: string;
  track: Track;
  difficulty: Difficulty;
  /** 真实场景叙述。写具体网站、具体现象，不写"某系统"。 */
  scenario: string;
  prompt: string;
  artifact?: Artifact;
  /**
   * 提示：指向"该看输出的哪一列"，不直接给答案。
   * 原本不在契约里，题库先用交叉类型挂上去跑通了；这里补正，
   * 免得题型类型收窄时把 hints 悄悄丢掉。
   */
  hints?: string[];

  /**
   * 出处：RFC 编号、MDN 词条、官方文档。
   * 补题时四个 agent 各自用交叉类型挂了一遍，形状都是 { label, url } ——
   * 这里统一收进契约，否则 QuizPage 拿到 Question 时看不见它，
   * 学员做完题就看不到"这题的依据是哪份文档"。
   */
  sources?: { label: string; url: string }[];

  explain: {
    why: string;
    whyNot: ExplanationItem[];
    takeaway: string;
  };
  tags: string[];
}

/** 单选、多选、判断共用一套结构；judge 的 options 固定两项。 */
export interface ChoiceQuestion extends QuestionBase {
  kind: 'single' | 'multi' | 'judge';
  options: Option[];
  answer: string[];
}

/** 排序题：items 是乱序，answer 是正确顺序的 id 序列。 */
export interface OrderQuestion extends QuestionBase {
  kind: 'order';
  items: { id: string; text: string }[];
  answer: string[];
}

/** 填空题：答案按 blanks 顺序校验，accept 是允许的等价写法。 */
export interface FillQuestion extends QuestionBase {
  kind: 'fill';
  blanks: {
    id: string;
    label: string;
    answer: string;
    accept?: string[];
  }[];
}

/** 诊断题与设计题本质上也是选择，但 artifact 是主角，单独成类便于统计。 */
export interface DiagnoseQuestion extends QuestionBase {
  kind: 'diagnose';
  options: Option[];
  answer: string[];
}

export interface DesignQuestion extends QuestionBase {
  kind: 'design';
  options: Option[];
  answer: string[];
}

export type Question =
  | ChoiceQuestion
  | OrderQuestion
  | FillQuestion
  | DiagnoseQuestion
  | DesignQuestion;

/* ---------------------------------------------------------------- progress */

/** 进度只存 localStorage，不要后端、不要账号。 */
export interface QuizProgress {
  /** questionId → 最近一次是否答对。 */
  answered: Record<string, boolean>;
  /** 答错过的题，用于"错题重练"。 */
  wrongIds: string[];
  updatedAt: string;
}
