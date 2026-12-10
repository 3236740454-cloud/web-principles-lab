import type { Question, Track, ContentChapter } from '../../contracts';
import { webDns } from './web/dns';
import { httpChapter } from './web/http';
import { renderChapter } from './web/render';
import { cacheChapter } from './web/cache';
import { httpsChapter } from './web/https';
import { tcpHandshake } from './tcp/handshake';
import { tcpReliable } from './tcp/reliable';
import { tcpCongestion } from './tcp/congestion';
import { dbBtree } from './db/btree';
import { dbLsm } from './db/lsm';
import { dbIndex } from './db/index';
import { dbTx } from './db/tx';
import { siteQuestions } from './quiz/sites';
import { webExtraQuestions } from './quiz/web-extra';
import { dbStorageQuestions } from './quiz/db-storage';
import { dbIndexTxQuestions } from './quiz/db-index-tx';
import { tcpReliableQuestions } from './quiz/tcp-reliable';

/**
 * 内容注册表。所有章节从这里汇总 —— 各 agent 只写自己的文件，
 * 由 lead 在这一个文件里登记（共享文件，按所有权契约只有 lead 能动）。
 */

export const CHAPTERS: ContentChapter[] = [
  // Web：一句话从地址栏走到屏幕上，五站
  webDns,
  httpChapter,
  renderChapter,
  cacheChapter,
  httpsChapter,
  // TCP：一条连接怎么建起来、怎么不出错、怎么在拥堵里活下来
  tcpHandshake,
  tcpReliable,
  tcpCongestion,
  // DB：数据量一大，结构为什么必须换
  dbBtree,
  dbLsm,
  dbIndex,
  dbTx,
];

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

/**
 * 题库汇总。
 *
 * siteQuestions 是最初那批"真实网站工作表"；后面四批是补的 ——
 * 内容 agent 和出题 agent 当时各写各的、没人约定题号词表，导致 18 处
 * quizRefs 指向了不存在的题（registry.test.ts 会把这类断链直接判失败）。
 */
export const QUESTIONS: Question[] = [
  ...siteQuestions,
  ...webExtraQuestions,
  ...dbStorageQuestions,
  ...dbIndexTxQuestions,
  ...tcpReliableQuestions,
];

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
