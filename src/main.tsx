import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { validateRegistry } from './content/registry';

import './styles/base.css';
import './styles/components.css';
import './styles/sections.css';
import './styles/shell.css';
import './styles/lab.css';
import './styles/lab-handshake.css';
import './styles/lab-waterfall.css';
import './styles/lab-btree.css';
import './styles/lab-render.css';
import './styles/pages.css';
import './styles/quiz.css';

// 内容自检：引用不存在、来源缺失这类问题在开发时立刻喊出来，
// 而不是等学员点开一个空页面。
const issues = validateRegistry();
if (issues.length > 0) {
  const errs = issues.filter((i) => i.level === 'error');
  console.warn(`[内容自检] ${errs.length} 个错误`, issues);
}

const root = document.getElementById('root');
if (!root) throw new Error('#root 找不到，index.html 被改坏了');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
