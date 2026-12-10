import { Link } from 'react-router-dom';
import { TRACKS, TRACK_META, chaptersOf } from '../content/registry';
import { LABS } from '../labs/registry';

export function Home() {
  const total = TRACKS.reduce((n, t) => n + chaptersOf(t).length, 0);

  return (
    <div className="page-home">
      <div className="home-hero">
        <div className="eyebrow">Web · TCP · Database</div>
        <h1 className="home-title">
          点下去
          <br />
          之后
        </h1>
        <p className="home-lede">
          你在地址栏敲下一个网址、按下回车，屏幕亮了。
          <br />
          这中间发生了什么？这门课不背概念，只把那一秒拆开给你看。
        </p>
        <div className="home-meta">
          <span>{TRACKS.length} 条主线</span>
          <span className="home-meta-dot" />
          <span>{total} 节</span>
          <span className="home-meta-dot" />
          <span>{LABS.length} 个可停帧的演示</span>
        </div>
      </div>

      <div className="home-tracks">
        {TRACKS.map((t) => {
          const list = chaptersOf(t);
          const meta = TRACK_META[t];
          return (
            <Link key={t} to={`/${t}`} className="home-track">
              <div className="home-track-head">
                <span className="home-track-short">{meta.short}</span>
                <span className="home-track-count">{list.length} 节</span>
              </div>
              <h2 className="home-track-title">{meta.label}</h2>
              <p className="home-track-blurb">{meta.blurb}</p>
              <ul className="home-track-list">
                {list.slice(0, 4).map((c) => (
                  <li key={c.id}>
                    <span className="mono">{String(c.order).padStart(2, '0')}</span>
                    {c.title}
                  </li>
                ))}
              </ul>
              <span className="home-track-go">进入 →</span>
            </Link>
          );
        })}
      </div>

      <div className="home-foot">
        <div className="home-foot-col">
          <div className="eyebrow">怎么用</div>
          <p>
            先读章节，再动手演示，最后做题。演示可以一帧一帧停住看——
            这是它和普通动画唯一的区别，也是最有用的一点。
          </p>
        </div>
        <div className="home-foot-col">
          <div className="eyebrow">不要求基础</div>
          <p>
            不需要会编程。所有术语第一次出现都会翻译成一句人话，
            并且配一个生活里的比方——以及这个比方在哪儿失效。
          </p>
        </div>
      </div>
    </div>
  );
}
