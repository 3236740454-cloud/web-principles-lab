import { useCallback, useMemo, useState } from 'react';
import { QUESTIONS, TRACKS, TRACK_META } from '../content/registry';
import { QuizCard } from './quiz/QuizCard';

/**
 * 题库页。
 *
 * 29 道题一起铺开会很长，所以每题折起来，头行给"类型 + 难度 + 一句场景"，
 * 想做的自己展开。做题记录只存对错，存 localStorage —— 没有后端，
 * 也不能指望学员每次都从头做一遍。
 */

const STORE_KEY = 'wpl-quiz-v1';

type Mark = { correct: boolean; at: string };
type Marks = Record<string, Mark>;

function loadMarks(): Marks {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Marks) : {};
  } catch {
    return {};
  }
}

function saveMarks(m: Marks) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(m));
  } catch {
    // 隐私模式 / 存储被禁用时写不进去，静默降级成本轮内存态即可
  }
}

export function QuizPage() {
  const [marks, setMarks] = useState<Marks>(loadMarks);

  const groups = useMemo(
    () =>
      TRACKS.map((t) => ({
        track: t,
        list: QUESTIONS.filter((q) => q.track === t),
      })),
    [],
  );

  const known = useMemo(() => new Set(QUESTIONS.map((q) => q.id)), []);
  const total = QUESTIONS.length;
  const doneCount = Object.keys(marks).filter((id) => known.has(id)).length;
  const rightCount = QUESTIONS.filter((q) => marks[q.id]?.correct).length;

  const handleResult = useCallback((id: string, correct: boolean) => {
    setMarks((prev) => {
      // 同一题重做时，只要对过一次就记住"对过"，避免手滑掩盖真实掌握程度
      const before = prev[id];
      const next: Marks = {
        ...prev,
        [id]: { correct: correct || Boolean(before?.correct), at: new Date().toISOString() },
      };
      saveMarks(next);
      return next;
    });
  }, []);

  const reset = () => {
    setMarks({});
    saveMarks({});
  };

  return (
    <div className="page-quiz">
      <div className="eyebrow">题库</div>
      <h1 className="page-title">解释一个真实网站</h1>
      <p className="page-lede">
        题干给的都是真东西：curl 的耗时、DevTools 的瀑布、Wireshark 的三帧、数据库的 EXPLAIN。
        你要做的是把它读出来，然后说清"为什么偏偏是这样"。
      </p>

      <div className="quiz-progress">
        <div className="quiz-progress-cell">
          <span className="quiz-progress-num mono">
            {doneCount}
            <em> / {total}</em>
          </span>
          <span className="quiz-progress-label">已作答</span>
        </div>
        <div className="quiz-progress-cell">
          <span className="quiz-progress-num mono">{rightCount}</span>
          <span className="quiz-progress-label">答对</span>
        </div>
        <button type="button" className="quiz-reset" onClick={reset} disabled={doneCount === 0}>
          清空记录
        </button>
      </div>

      {groups.map(({ track, list }) => (
        <section key={track} className="quiz-group">
          <div className="quiz-group-head">
            <h2 className="quiz-group-title">{TRACK_META[track].short}</h2>
            <span className="quiz-group-label">{TRACK_META[track].label}</span>
            <span className="quiz-group-count mono">{list.length} 道</span>
          </div>

          {list.length === 0 ? (
            <p className="empty-note">这条线还没有题。</p>
          ) : (
            list.map((q, i) => (
              <QuizCard
                key={q.id}
                q={q}
                index={i + 1}
                answered={marks[q.id]}
                onResult={(correct) => handleResult(q.id, correct)}
              />
            ))
          )}
        </section>
      ))}
    </div>
  );
}
