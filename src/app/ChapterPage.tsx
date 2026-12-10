import { Link, useParams } from 'react-router-dom';
import { SectionRenderer } from '../core/renderer/SectionRenderer';
import { KeyList } from '../core/ui/blocks';
import { Inline } from '../core/inline';
import { TRACK_META, chaptersOf, getChapter } from '../content/registry';
import { getLab } from '../labs/registry';

function LabMount({ id }: { id: string }) {
  const lab = getLab(id);
  if (!lab) return null;
  const { Component, title, takeaway } = lab;
  return (
    <section className="chapter-lab" aria-label={`动手演示：${title}`}>
      <div className="chapter-block-head">
        <span className="eyebrow">动手</span>
        <h2 className="chapter-block-title">{title}</h2>
        <p className="chapter-block-note">{takeaway}</p>
      </div>
      <Component />
    </section>
  );
}

export function ChapterPage() {
  const { chapterId } = useParams<{ chapterId: string }>();
  const chapter = getChapter(chapterId ?? '');

  if (!chapter) {
    return (
      <div className="page-missing">
        <h1 className="page-title">这一节还没有内容</h1>
        <p className="page-lede">
          可能还没写完，也可能是链接里的编号不对。
        </p>
        <Link to="/" className="text-link">
          ← 回首页
        </Link>
      </div>
    );
  }

  const siblings = chaptersOf(chapter.track);
  const at = siblings.findIndex((c) => c.id === chapter.id);
  const prev = at > 0 ? siblings[at - 1] : undefined;
  const next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : undefined;

  return (
    <article className="chapter">
      <header className="chapter-head">
        <div className="eyebrow">
          {TRACK_META[chapter.track].short} · 第 {chapter.order} 节
        </div>
        <h1 className="chapter-title">{chapter.title}</h1>
        <p className="chapter-sub">{chapter.subtitle}</p>
        <div className="chapter-meta">
          <span>{chapter.minutes} 分钟</span>
          <span className="chapter-meta-dot" />
          <span>难度 {'●'.repeat(chapter.level)}{'○'.repeat(3 - chapter.level)}</span>
        </div>
      </header>

      {/* hook 和 pitfalls 是章级字段，不走 SectionRenderer，
          所以也得自己套 Inline —— 否则内容里的 **粗体** 会原样显示成星号。 */}
      <blockquote className="chapter-hook">
        <Inline text={chapter.hook} />
      </blockquote>

      <div className="chapter-body">
        {chapter.sections.map((s, i) => (
          <SectionRenderer key={i} section={s} />
        ))}
      </div>

      {chapter.labRef ? <LabMount id={chapter.labRef} /> : null}

      <section className="chapter-block">
        <div className="chapter-block-head">
          <span className="eyebrow">带走</span>
          <h2 className="chapter-block-title">这一节要记住的</h2>
        </div>
        <KeyList items={chapter.keyPoints} />
      </section>

      <section className="chapter-block">
        <div className="chapter-block-head">
          <span className="eyebrow">别踩</span>
          <h2 className="chapter-block-title">容易错的地方</h2>
        </div>
        <div className="chapter-pitfalls">
          {chapter.pitfalls.map((p, i) => (
            <div key={i} className="chapter-pitfall">
              <p className="chapter-pitfall-wrong">
                <Inline text={p.wrong} />
              </p>
              <p className="chapter-pitfall-right">
                <Inline text={p.right} />
              </p>
              <p className="chapter-pitfall-why">
                <Inline text={p.why} />
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="chapter-block chapter-sources">
        <div className="eyebrow">来源</div>
        <ul>
          {chapter.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer noopener">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <nav className="chapter-nav" aria-label="上一节 / 下一节">
        {prev ? (
          <Link to={`/${prev.track}/${prev.id}`} className="chapter-nav-item">
            <span className="chapter-nav-dir">← 上一节</span>
            <span className="chapter-nav-title">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link to={`/${next.track}/${next.id}`} className="chapter-nav-item chapter-nav-next">
            <span className="chapter-nav-dir">下一节 →</span>
            <span className="chapter-nav-title">{next.title}</span>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
