import { Link, useParams } from 'react-router-dom';
import type { Track } from '../../contracts';
import { TRACK_META, chaptersOf } from '../content/registry';

export function TrackPage() {
  const { track } = useParams<{ track: string }>();
  const t = (track === 'tcp' || track === 'db' ? track : 'web') as Track;
  const list = chaptersOf(t);
  const meta = TRACK_META[t];

  return (
    <div className="page-track">
      <div className="eyebrow">{meta.short}</div>
      <h1 className="page-title">{meta.label}</h1>
      <p className="page-lede">{meta.blurb}</p>

      {list.length === 0 ? (
        <p className="empty-note">这一条线的内容还在写。</p>
      ) : (
        <ol className="chapter-list">
          {list.map((c) => (
            <li key={c.id}>
              <Link to={`/${c.track}/${c.id}`} className="chapter-row">
                <span className="chapter-row-no mono">{String(c.order).padStart(2, '0')}</span>
                <span className="chapter-row-main">
                  <span className="chapter-row-title">{c.title}</span>
                  <span className="chapter-row-sub">{c.subtitle}</span>
                </span>
                <span className="chapter-row-min">{c.minutes} 分钟</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
