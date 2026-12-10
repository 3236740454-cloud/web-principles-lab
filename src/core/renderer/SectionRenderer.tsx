import type {
  AnalogySection,
  CheckpointSection,
  CodeSection,
  DiagramSection,
  MythSection,
  ProseSection,
  Section,
  StepsSection,
  TableSection,
} from '../../../contracts';
import { Inline } from '../inline';
import { Callout, Panel } from '../ui/blocks';

/* 八种 section 各一个渲染件。新增一种必须同时改这里与 SECTION_KINDS。 */

function Prose({ s }: { s: ProseSection }) {
  return (
    <>
      {s.paragraphs.map((p, i) => (
        <p key={i} className="sec-p">
          <Inline text={p} />
        </p>
      ))}
    </>
  );
}

function Analogy({ s }: { s: AnalogySection }) {
  return (
    <Callout tone="jade" label="打个比方">
      <p className="sec-lead">
        把 <strong>{s.subject}</strong> 想成 <strong>{s.everyday}</strong>。
      </p>
      <div className="u-table-wrap sec-analogy-map">
        <table className="u-table">
          <thead>
            <tr>
              <th>技术上</th>
              <th>生活里</th>
            </tr>
          </thead>
          <tbody>
            {s.mapping.map((m, i) => (
              <tr key={i}>
                <td>{m.tech}</td>
                <td>{m.daily}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sec-breaks">
        <span className="sec-breaks-tag">这个比方到这儿就不准了</span>
        <Inline text={s.breaksAt} />
      </p>
    </Callout>
  );
}

function Steps({ s }: { s: StepsSection }) {
  return (
    <div className="sec-steps">
      {s.title ? <h3 className="sec-h3">{s.title}</h3> : null}
      <ol>
        {s.items.map((it, i) => (
          <li key={i}>
            <div className="sec-step-label">
              <span className="sec-step-no">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <Inline text={it.label} />
              </span>
            </div>
            <div className="sec-step-detail">
              <Inline text={it.detail} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Table({ s }: { s: TableSection }) {
  return (
    <figure className="sec-figure">
      {s.caption ? <figcaption className="sec-caption">{s.caption}</figcaption> : null}
      <div className="u-table-wrap">
        <table className="u-table">
          <thead>
            <tr>
              {s.head.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>
                    <Inline text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {s.note ? (
        <p className="sec-note">
          <Inline text={s.note} />
        </p>
      ) : null}
    </figure>
  );
}

function Code({ s }: { s: CodeSection }) {
  const lines = s.code.replace(/\n$/, '').split('\n');
  const hot = new Set(s.emphasisLines ?? []);
  return (
    <figure className="sec-figure">
      {s.caption ? <figcaption className="sec-caption">{s.caption}</figcaption> : null}
      <div className="u-code">
        <pre>
          <code>
            {lines.map((line, i) => (
              <span
                key={i}
                className={hot.size === 0 || hot.has(i + 1) ? 'is-hot' : 'is-dim'}
              >
                {line}
                {'\n'}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </figure>
  );
}

function Diagram({ s }: { s: DiagramSection }) {
  // 图由 lab 或静态图注册表渲染；这里只留占位契约，
  // 真正的挂载在章节页里按 ref 分发（避免 core 反向依赖 labs）。
  return (
    <figure className="sec-figure sec-diagram" data-diagram-ref={s.ref}>
      {s.caption ? <figcaption className="sec-caption">{s.caption}</figcaption> : null}
    </figure>
  );
}

function Myth({ s }: { s: MythSection }) {
  return (
    <Panel tone="accent">
      <div className="eyebrow">常见误解</div>
      <p className="sec-myth-wrong">“{s.wrong}”</p>
      <p className="sec-myth-right">
        <span className="sec-myth-tag">实际是</span>
        <Inline text={s.right} />
      </p>
      <p className="sec-myth-why">
        <Inline text={s.why} />
      </p>
    </Panel>
  );
}

function Checkpoint({ s }: { s: CheckpointSection }) {
  return (
    <details className="sec-checkpoint">
      <summary>
        <span className="sec-cp-tag">自问</span>
        <span>
          <Inline text={s.question} />
        </span>
      </summary>
      <div className="sec-cp-answer">
        <Inline text={s.answer} />
      </div>
    </details>
  );
}

export function SectionRenderer({ section }: { section: Section }) {
  switch (section.kind) {
    case 'prose':
      return <Prose s={section} />;
    case 'analogy':
      return <Analogy s={section} />;
    case 'steps':
      return <Steps s={section} />;
    case 'table':
      return <Table s={section} />;
    case 'code':
      return <Code s={section} />;
    case 'diagram':
      return <Diagram s={section} />;
    case 'myth':
      return <Myth s={section} />;
    case 'checkpoint':
      return <Checkpoint s={section} />;
    default: {
      // 穷举保护：新增 section 类型而忘了实现时，编译期就会报在这里。
      const never: never = section;
      return <pre>{JSON.stringify(never)}</pre>;
    }
  }
}
