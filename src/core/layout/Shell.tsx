import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { TRACKS, TRACK_META, chaptersOf } from '../../content/registry';
import { LABS } from '../../labs/registry';
import type { Track } from '../../../contracts';

/**
 * 站点外壳：顶栏 + 侧栏 + 内容区。
 * 侧栏只列当前线（web/tcp/db）的章节 —— 三条线的章节列表放在一起
 * 会让零基础学员迷路，宁可多一次点击。
 */

function trackFromPath(pathname: string): Track {
  const seg = pathname.split('/').filter(Boolean)[0];
  return seg === 'tcp' || seg === 'db' ? seg : 'web';
}

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const track = trackFromPath(pathname);
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="shell">
      <header className="shell-top">
        <NavLink to="/" className="shell-brand">
          <span className="shell-brand-mark" aria-hidden="true" />
          <span className="shell-brand-text">点下去之后</span>
        </NavLink>

        <nav className="shell-tracks" aria-label="内容主线">
          {TRACKS.map((t) => (
            <NavLink
              key={t}
              to={`/${t}`}
              className={({ isActive }) => `shell-track ${isActive ? 'is-on' : ''}`}
            >
              {TRACK_META[t].short}
            </NavLink>
          ))}
          <NavLink to="/quiz" className={({ isActive }) => `shell-track shell-track-alt ${isActive ? 'is-on' : ''}`}>
            题
          </NavLink>
        </nav>

        <button
          type="button"
          className="shell-navtoggle"
          aria-expanded={navOpen}
          onClick={() => setNavOpen((v) => !v)}
        >
          目录
        </button>
      </header>

      <div className="shell-body">
        <aside className={`shell-nav ${navOpen ? 'is-open' : ''}`} aria-label="本章目录">
          <div className="shell-nav-head">{TRACK_META[track].label}</div>
          <ol className="shell-nav-list">
            {chaptersOf(track).map((c) => (
              <li key={c.id}>
                <NavLink
                  to={`/${c.track}/${c.id}`}
                  className={({ isActive }) => `shell-navitem ${isActive ? 'is-on' : ''}`}
                  onClick={() => setNavOpen(false)}
                >
                  <span className="shell-navitem-no">{String(c.order).padStart(2, '0')}</span>
                  <span className="shell-navitem-title">{c.title}</span>
                </NavLink>
              </li>
            ))}
          </ol>

          <div className="shell-nav-foot">
            <NavLink to="/labs" className="shell-navlink">
              动手演示 · {LABS.length} 个
            </NavLink>
            <NavLink to="/quiz" className="shell-navlink">
              真实网站题库
            </NavLink>
          </div>
        </aside>

        <main className="shell-main" id="main">
          {children}
        </main>
      </div>
    </div>
  );
}
