import { Link } from 'react-router-dom';
import { LABS } from '../labs/registry';

export function LabsPage() {
  return (
    <div className="page-labs">
      <div className="eyebrow">动手</div>
      <h1 className="page-title">停得住的时间机器</h1>
      <p className="page-lede">
        每个演示都能一帧一帧停下、倒回去。讲义讲到这里时，你可以让它不动。
      </p>

      <div className="labs-grid">
        {LABS.map((lab) => (
          <Link key={lab.id} to={`/labs/${lab.id}`} className="labs-card">
            <div className="labs-card-title">{lab.title}</div>
            <div className="labs-card-sub">{lab.subtitle}</div>
            <p className="labs-card-take">{lab.takeaway}</p>
            <span className="labs-card-go">打开 →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
