import { describe, expect, it } from 'vitest';
import { CHAPTERS, QUESTIONS, TRACKS, validateRegistry } from './registry';

/**
 * 注册表自检。
 *
 * 八个 agent 并发写内容时，最容易出的事故是"引用断了"：章节的 quizRefs 指向
 * 一个不存在的题号，或者 prereq 指向一个改了 id 的章节。这类错误 tsc 抓不到
 * （都是字符串），人眼核对十二个文件也不现实，所以把它做成测试。
 */

describe('注册表完整性', () => {
  it('validateRegistry 没有任何 error', () => {
    const errors = validateRegistry().filter((i) => i.level === 'error');
    // 拼成一个字符串再比，失败时 diff 会一次列出全部问题，而不是只给个 [ …(18) ]
    expect(errors.map((e) => `${e.where}: ${e.message}`).join('\n')).toBe('');
  });

  it('三条主线都有章节', () => {
    for (const track of TRACKS) {
      const mine = CHAPTERS.filter((c) => c.track === track);
      expect(mine.length, `track ${track} 一章都没有`).toBeGreaterThan(0);
    }
  });

  it('章节 id 全局唯一', () => {
    const ids = CHAPTERS.map((c) => c.id);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('题库非空，且 id 唯一', () => {
    expect(QUESTIONS.length).toBeGreaterThan(0);
    const ids = QUESTIONS.map((q) => q.id);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('每道题都把错误选项解释清楚了', () => {
    for (const q of QUESTIONS) {
      expect(q.explain.why.length, `${q.id} 的 why 太短`).toBeGreaterThan(80);
      expect(q.explain.takeaway.length, `${q.id} 的 takeaway 太短`).toBeGreaterThan(20);
      // 选择题类必须有选项，且每个选项都要有对应的 whyNot 说明
      if ('options' in q) {
        const explained = new Set(q.explain.whyNot.map((w) => w.key));
        for (const opt of q.options) {
          const isAnswer = q.answer.includes(opt.key);
          if (!isAnswer) {
            expect(explained.has(opt.key), `${q.id} 的选项 ${opt.key} 是错的，但没解释为什么错`).toBe(true);
          }
        }
      }
    }
  });

  it('每章都有 analogy 和 myth 段', () => {
    for (const ch of CHAPTERS) {
      const kinds = new Set(ch.sections.map((s) => s.kind));
      expect(kinds.has('analogy'), `${ch.id} 缺 analogy 段`).toBe(true);
      expect(kinds.has('myth'), `${ch.id} 缺 myth 段`).toBe(true);
    }
  });

  it('analogy 的 breaksAt 不是敷衍的一行字', () => {
    for (const ch of CHAPTERS) {
      for (const s of ch.sections) {
        if (s.kind === 'analogy') {
          expect(s.breaksAt.length, `${ch.id} 的 analogy 没说清比方在哪失灵`).toBeGreaterThan(40);
          expect(s.mapping.length, `${ch.id} 的 analogy 映射不到 3 行`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });
});
