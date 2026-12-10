import type { ReactNode } from 'react';

/**
 * 内联标记解析：只支持 **粗体** 和 `等宽`，不支持 HTML。
 *
 * 刻意只支持这两种：内容契约里说了"不许写 HTML"，
 * 因为八个 agent 并发写内容，一旦放开标签就会有人写 <div>，
 * 渲染器立刻出不可预测的结构。
 */

const MARKER = /(\*\*[^*]+\*\*|`[^`]+`)/g;

export function Inline({ text }: { text: string }): ReactNode {
  const parts = text.split(MARKER).filter((p) => p !== '');
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return <code key={i}>{part.slice(1, -1)}</code>;
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
