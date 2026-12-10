import { Link, useParams } from 'react-router-dom';
import type { Track } from '../../contracts';
import { TRACK_META, chaptersOf } from '../content/registry';
import { NotFound } from './NotFound';

export function TrackPage() {
  const { track } = useParams<{ track: string }>();

  // 不要静默回退到 web：地址写成 /questions 或打错字时，静默回退会让人以为
  // "这个网址打开的就是 web 首页"，把真正的 404 藏起来。
  if (track !== 'web' && track !== 'tcp' && track !== 'db') {
    return <NotFound />;
  }

  const t = track as Track;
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
