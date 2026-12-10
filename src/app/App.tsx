import { HashRouter, Route, Routes } from 'react-router-dom';
import { Shell } from '../core/layout/Shell';
import { Home } from './Home';
import { TrackPage } from './TrackPage';
import { ChapterPage } from './ChapterPage';
import { LabsPage } from './LabsPage';
import { LabPage } from './LabPage';
import { QuizPage } from './QuizPage';
import { NotFound } from './NotFound';

/**
 * Hash 路由不是偏好，是 GitHub Pages 的硬约束：
 * 它在纯静态托管下没有服务端重写，History 路由一刷新就 404。
 */
export function App() {
  return (
    <HashRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/labs" element={<LabsPage />} />
          <Route path="/labs/:labId" element={<LabPage />} />
          <Route path="/quiz" element={<QuizPage />} />
          {/* 早先的链接写成 /questions，留一个别名，免得老书签 404 */}
          <Route path="/questions" element={<QuizPage />} />
          <Route path="/:track" element={<TrackPage />} />
          <Route path="/:track/:chapterId" element={<ChapterPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Shell>
    </HashRouter>
  );
}
