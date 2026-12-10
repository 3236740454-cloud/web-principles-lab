import { Link } from 'react-router-dom';
import { TRACKS, TRACK_META } from '../content/registry';

export function QuizPage() {
  return (
    <div className="page-quiz">
      <div className="eyebrow">题库</div>
      <h1 className="page-title">解释一个真实网站</h1>
      <p className="page-lede">
        题目不给抽象题干，给真实的工具输出：curl 的耗时、DevTools 的瀑布、
        Wireshark 的三帧、数据库的 EXPLAIN。你要做的是把它读出来。
      </p>

      <div className="quiz-pending">
        <div className="eyebrow">状态</div>
        <p>
          题目正在编写中。每道题会附上完整解释——包括**其他选项为什么错**，
          所以做错一次也是一次讲清楚。
        </p>
        <ul className="quiz-pending-list">
          {TRACKS.map((t) => (
            <li key={t}>
              <span className="mono">{TRACK_META[t].short}</span>
              <span>— 按主线分组</span>
            </li>
          ))}
        </ul>
        <Link to="/" className="text-link">
          ← 先回去读章节
        </Link>
      </div>
    </div>
  );
}
