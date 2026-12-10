import { Link, useParams } from 'react-router-dom';
import { getLab } from '../labs/registry';

export function LabPage() {
  const { labId } = useParams<{ labId: string }>();
  const lab = getLab(labId ?? '');

  if (!lab) {
    return (
      <div className="page-missing">
        <h1 className="page-title">没有这个演示</h1>
        <Link to="/labs" className="text-link">
          ← 看所有演示
        </Link>
      </div>
    );
  }

  const { Component, title, subtitle, takeaway } = lab;

  return (
    <div className="page-lab">
      <div className="eyebrow">动手</div>
      <h1 className="page-title">{title}</h1>
      <p className="page-lede">{subtitle}</p>
      <p className="lab-standalone-note">{takeaway}</p>
      <Component />
      <Link to="/labs" className="text-link">
        ← 看所有演示
      </Link>
    </div>
  );
}
