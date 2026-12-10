import type { ReactNode } from 'react';
import { Inline } from '../inline';

export type Tone = 'plain' | 'jade' | 'amber' | 'accent';

/** 带细边框的基础块。全站唯一的"卡片"形态：直角、1px 线、无阴影。 */
export function Panel({
  children,
  tone = 'plain',
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return <div className={`u-panel u-tone-${tone}`}>{children}</div>;
}

/** 左侧色条的提示块。用于类比、误解纠正、自问自答的视觉区分。 */
export function Callout({
  tone = 'amber',
  label,
  children,
}: {
  tone?: Tone;
  label?: string;
  children: ReactNode;
}) {
  return (
    <div className={`u-callout u-tone-${tone}`}>
      {label ? <div className="u-callout-label">{label}</div> : null}
      <div className="u-callout-body">{children}</div>
    </div>
  );
}

export function Badge({ children, tone = 'plain' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`u-badge u-badge-${tone}`}>{children}</span>;
}

/** 要点列表：方形色块当项目符号，不用圆点（与直角审美一致）。 */
export function KeyList({ items }: { items: string[] }) {
  return (
    <ul className="u-keylist">
      {items.map((item, i) => (
        <li key={i}>
          <span className="u-keylist-mark" aria-hidden="true" />
          <span>
            <Inline text={item} />
          </span>
        </li>
      ))}
    </ul>
  );
}
