import { useState } from 'react';
import type { Artifact, FillQuestion, Option, OrderQuestion, Question } from '../../../contracts';
import { Inline } from '../../core/inline';

/**
 * 一道题的完整呈现：场景 → 工具输出 → 作答 → 判定 → 解释。
 *
 * 三种作答形态各自管自己的状态，判定后的解释区统一走 Verdict，
 * 免得四套题型各写一遍 why / whyNot / takeaway。
 */

type ChoiceLike = Extract<Question, { options: Option[] }>;

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');

function ArtifactView({ art }: { art: Artifact }) {
  switch (art.type) {
    case 'curl':
      return (
        <div className="quiz-art">
          <div className="quiz-art-head">终端 · curl</div>
          <pre className="quiz-art-code mono">{art.content}</pre>
        </div>
      );

    case 'devtools': {
      const max = Math.max(...art.waterfall.map((w) => w.ms), 1);
      return (
        <div className="quiz-art">
          <div className="quiz-art-head">DevTools · Network 瀑布</div>
          <ol className="quiz-waterfall">
            {art.waterfall.map((w, i) => (
              <li key={i}>
                <span className="quiz-wf-label">{w.label}</span>
                <span className="quiz-wf-track">
                  <span className="quiz-wf-bar" style={{ width: `${Math.max((w.ms / max) * 100, 2)}%` }} />
                </span>
                <span className="quiz-wf-ms mono">{w.ms} ms</span>
                {w.note ? <span className="quiz-wf-note">{w.note}</span> : null}
              </li>
            ))}
          </ol>
        </div>
      );
    }

    case 'pcap':
      return (
        <div className="quiz-art">
          <div className="quiz-art-head">Wireshark · 抓包</div>
          <div className="u-table-wrap">
            <table className="u-table mono quiz-pcap">
              <thead>
                <tr>
                  <th>No</th>
                  <th>来源</th>
                  <th>目的</th>
                  <th>Flags</th>
                  <th>Seq</th>
                  <th>Ack</th>
                  <th>Win</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {art.frames.map((f) => (
                  <tr key={f.no}>
                    <td>{f.no}</td>
                    <td>{f.source}</td>
                    <td>{f.destination}</td>
                    <td>{f.flags}</td>
                    <td>{f.seq}</td>
                    <td>{f.ack}</td>
                    <td>{f.win}</td>
                    <td>{f.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case 'explain':
      return (
        <div className="quiz-art">
          <div className="quiz-art-head">EXPLAIN · {art.plain}</div>
          <div className="u-table-wrap">
            <table className="u-table mono quiz-pcap">
              <tbody>
                {art.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );

    case 'schema':
      return (
        <div className="quiz-art">
          <div className="quiz-art-head">建表语句</div>
          <pre className="quiz-art-code mono">{art.sql}</pre>
        </div>
      );
  }
}

/** 判定后的解释区。做错时先讲"你选的那个为什么错"，再讲整体。 */
function Verdict({
  q,
  chosenWrong,
  correct,
}: {
  q: Question;
  /** 学员选错的那些 key（顺序题/填空题没有这个概念，传空数组）。 */
  chosenWrong: string[];
  correct: boolean;
}) {
  return (
    <div className={`quiz-verdict ${correct ? 'is-ok' : 'is-no'}`}>
      <div className="quiz-verdict-head">{correct ? '对了' : '不对'}</div>

      {!correct && chosenWrong.length > 0 ? (
        <ul className="quiz-chosen-wrong">
          {chosenWrong.map((k) => {
            const item = q.explain.whyNot.find((w) => w.key === k);
            if (!item) return null;
            return (
              <li key={k}>
                <span className="quiz-opt-key mono">{k}</span>
                <Inline text={item.reason} />
              </li>
            );
          })}
        </ul>
      ) : null}

      <p className="quiz-why">
        <Inline text={q.explain.why} />
      </p>

      {q.explain.whyNot.length > 0 ? (
        <details className="quiz-allwrong">
          <summary>其余选项错在哪（{q.explain.whyNot.length} 条）</summary>
          <ul>
            {q.explain.whyNot.map((w) => (
              <li key={w.key}>
                <span className="quiz-opt-key mono">{w.key}</span>
                <Inline text={w.reason} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="quiz-takeaway">
        <span className="quiz-takeaway-label">带走</span>
        <Inline text={q.explain.takeaway} />
      </p>

      {q.sources && q.sources.length > 0 ? (
        <ul className="quiz-sources">
          {q.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer noopener">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ChoiceBody({ q, onResult }: { q: ChoiceLike; onResult: (correct: boolean) => void }) {
  const multi = q.kind === 'multi';
  const [picked, setPicked] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  const finish = (next: string[]) => {
    setPicked(next);
    setDone(true);
    onResult(sameSet(next, q.answer));
  };

  const toggle = (key: string) => {
    if (done) return;
    if (multi) {
      setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
      return;
    }
    finish([key]);
  };

  const correct = done && sameSet(picked, q.answer);

  return (
    <>
      <ul className="quiz-opts">
        {q.options.map((o) => {
          const isPicked = picked.includes(o.key);
          const isRight = q.answer.includes(o.key);
          const cls = [
            'quiz-opt',
            isPicked ? 'is-picked' : '',
            done && isRight ? 'is-right' : '',
            done && isPicked && !isRight ? 'is-wrong' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <li key={o.key}>
              <button type="button" className={cls} onClick={() => toggle(o.key)} aria-pressed={isPicked}>
                <span className="quiz-opt-key mono">{o.key}</span>
                <span className="quiz-opt-text">
                  <Inline text={o.text} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {multi && !done ? (
        <button
          type="button"
          className="quiz-submit"
          disabled={picked.length === 0}
          onClick={() => finish(picked)}
        >
          确认（选了 {picked.length} 项）
        </button>
      ) : null}

      {done ? (
        <Verdict q={q} chosenWrong={picked.filter((k) => !q.answer.includes(k))} correct={correct} />
      ) : null}
    </>
  );
}

function OrderBody({ q, onResult }: { q: OrderQuestion; onResult: (correct: boolean) => void }) {
  const [seq, setSeq] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  const pick = (id: string) => {
    if (done || seq.includes(id)) return;
    const next = [...seq, id];
    setSeq(next);
    if (next.length === q.items.length) {
      setDone(true);
      onResult(next.every((x, i) => x === q.answer[i]));
    }
  };

  const correct = done && seq.every((id, i) => id === q.answer[i]);
  const labelOf = (id: string) => q.items.find((it) => it.id === id)?.text ?? id;

  return (
    <>
      <p className="quiz-hint">按你认为的正确顺序点，点完自动判定。</p>

      {seq.length > 0 ? (
        <ol className="quiz-seq">
          {seq.map((id, i) => (
            <li key={id}>
              <span className="quiz-seq-no mono">{i + 1}</span>
              <span>
                <Inline text={labelOf(id)} />
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="quiz-pool">
        {q.items
          .filter((it) => !seq.includes(it.id))
          .map((it) => (
            <button key={it.id} type="button" className="quiz-pool-item" onClick={() => pick(it.id)}>
              <Inline text={it.text} />
            </button>
          ))}
      </div>

      {seq.length > 0 && !done ? (
        <button type="button" className="quiz-submit quiz-submit-ghost" onClick={() => setSeq(seq.slice(0, -1))}>
          撤销上一步
        </button>
      ) : null}

      {done ? <Verdict q={q} chosenWrong={[]} correct={correct} /> : null}
    </>
  );
}

function FillBody({ q, onResult }: { q: FillQuestion; onResult: (correct: boolean) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const filled = q.blanks.every((b) => (vals[b.id] ?? '').trim() !== '');

  const check = () => {
    const ok = q.blanks.every((b) => {
      const v = norm(vals[b.id] ?? '');
      return [b.answer, ...(b.accept ?? [])].some((a) => norm(a) === v);
    });
    setDone(true);
    onResult(ok);
  };

  const correct =
    done &&
    q.blanks.every((b) => {
      const v = norm(vals[b.id] ?? '');
      return [b.answer, ...(b.accept ?? [])].some((a) => norm(a) === v);
    });

  return (
    <>
      <div className="quiz-blanks">
        {q.blanks.map((b) => (
          <label key={b.id} className="quiz-blank">
            <span className="quiz-blank-label">{b.label}</span>
            <input
              type="text"
              className="quiz-blank-input mono"
              value={vals[b.id] ?? ''}
              onChange={(e) => setVals({ ...vals, [b.id]: e.target.value })}
              disabled={done}
              spellCheck={false}
            />
            {done ? <span className="quiz-blank-answer">参考答案：{b.answer}</span> : null}
          </label>
        ))}
      </div>

      {!done ? (
        <button type="button" className="quiz-submit" disabled={!filled} onClick={check}>
          确认
        </button>
      ) : null}

      {done ? <Verdict q={q} chosenWrong={[]} correct={correct} /> : null}
    </>
  );
}

const KIND_LABEL: Record<string, string> = {
  single: '单选',
  multi: '多选',
  judge: '判断',
  diagnose: '诊断',
  design: '设计',
  order: '排序',
  fill: '填空',
};

/** 折叠头里显示一句场景，太长就截断。 */
function digest(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 46 ? `${flat.slice(0, 46)}…` : flat;
}

export function QuizCard({
  q,
  index,
  answered,
  onResult,
}: {
  q: Question;
  index: number;
  answered?: { correct: boolean };
  onResult: (correct: boolean) => void;
}) {
  const body =
    q.kind === 'order' ? (
      <OrderBody q={q} onResult={onResult} />
    ) : q.kind === 'fill' ? (
      <FillBody q={q} onResult={onResult} />
    ) : (
      <ChoiceBody q={q} onResult={onResult} />
    );

  return (
    <details className="quiz-card" id={q.id}>
      <summary className="quiz-card-head">
        <span className="quiz-no mono">{String(index).padStart(2, '0')}</span>
        <span className="quiz-kind">{KIND_LABEL[q.kind] ?? q.kind}</span>
        <span className="quiz-diff" aria-label={`难度 ${q.difficulty} 星`}>
          {'●'.repeat(q.difficulty)}
          {'○'.repeat(3 - q.difficulty)}
        </span>
        <span className="quiz-digest">{digest(q.scenario)}</span>
        {answered ? (
          <span className={`quiz-mark ${answered.correct ? 'is-ok' : 'is-no'}`}>
            {answered.correct ? '已答对' : '答错过'}
          </span>
        ) : null}
      </summary>

      <div className="quiz-card-body">
        <p className="quiz-scenario">
          <Inline text={q.scenario} />
        </p>
        <p className="quiz-prompt">
          <Inline text={q.prompt} />
        </p>
        {q.hints && q.hints.length > 0 ? (
          <ul className="quiz-hints">
            {q.hints.map((h, i) => (
              <li key={i}>
                <Inline text={h} />
              </li>
            ))}
          </ul>
        ) : null}
        {q.artifact ? <ArtifactView art={q.artifact} /> : null}
        {body}
      </div>
    </details>
  );
}

export { KIND_LABEL };
