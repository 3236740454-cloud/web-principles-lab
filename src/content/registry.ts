import type { Question, Track, ContentChapter } from '../../contracts';
import { webDns } from './web/dns';

/**
 * 内容注册表。所有章节从这里汇总 —— 各 agent 只写自己的文件，
 * 由 lead 在这一个文件里登记（共享文件，按所有权契约只有 lead 能动）。
 */

export const CHAPTERS: ContentChapter[] = [webDns];

export const TRACK_META: Record<Track, { label: string; short: string; blurb: string }> = {
  web: {
    label: '网页是怎么跑起来的',
    short: 'Web',
    blurb: '从敲下网址到屏幕上出现文字，中间经过了五道关。',
  },
  tcp: {
    label: '三次握手的真相',
    short: 'TCP',
    blurb: '那三行报文为什么必须是三行，少一行会出什么事。',
  },
  db: {
    label: '数据库怎么存数据',
    short: 'DB',
    blurb: '为什么数据量一大，就非得上 B+ 树和日志。',
  },
};

export const TRACKS: Track[] = ['web', 'tcp', 'db'];

export function chaptersOf(track: Track): ContentChapter[] {
  return CHAPTERS.filter((c) => c.track === track).sort((a, b) => a.order - b.order);
}

export function getChapter(id: string): ContentChapter | undefined {
  return CHAPTERS.find((c) => c.id === id);
}

/** 题库汇总。阶段 2 由 A8 的题目数组接进来。 */
export const QUESTIONS: Question[] = [];

export interface RegistryIssue {
  level: 'error' | 'warn';
  where: string;
  message: string;
}

/**
 * 构建期自检。八个 agent 并发写内容，靠人眼核对链接与配额不现实，
 * 所以把"引用必须存在"这类事交给代码。errors 会让构建失败。
 */
export function validateRegistry(questions: Question[] = QUESTIONS): RegistryIssue[] {
  const issues: RegistryIssue[] = [];
  const chapterIds = new Set<string>();
  const questionIds = new Set(questions.map((q) => q.id));

  if (new Set(questions.map((q) => q.id)).size !== questions.length) {
    issues.push({ level: 'error', where: 'questions', message: '题目 id 有重复' });
  }

  for (const ch of CHAPTERS) {
    const where = `chapter:${ch.id}`;
    if (chapterIds.has(ch.id)) {
      issues.push({ level: 'error', where, message: '章节 id 重复' });
    }
    chapterIds.add(ch.id);

    if (ch.sources.length === 0) {
      issues.push({ level: 'error', where, message: '缺少 sources（至少一条官方来源）' });
    }
    if (ch.keyPoints.length < 3) {
      issues.push({ level: 'error', where, message: `keyPoints 只有 ${ch.keyPoints.length} 条，至少 3 条` });
    }
    if (ch.sections.length === 0) {
      issues.push({ level: 'error', where, message: 'sections 为空' });
    }
    for (const ref of ch.quizRefs) {
      if (!questionIds.has(ref)) {
        issues.push({ level: 'error', where, message: `quizRefs 指向不存在的题目 ${ref}` });
      }
    }
    for (const pre of ch.prereq) {
      if (!CHAPTERS.some((c) => c.id === pre)) {
        issues.push({ level: 'error', where, message: `prereq 指向不存在的章节 ${pre}` });
      }
    }
  }

  return issues;
}
