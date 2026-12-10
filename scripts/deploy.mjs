#!/usr/bin/env node
// 把 dist/ 发布到 gh-pages 分支。
//
// 为什么不用 GitHub Actions：推送用的 token 是 OAuth App 类型，没有 workflow
// scope，GitHub 会拒收 .github/workflows/ 下的文件。分支托管绕开了这个限制。
// 完整的 Actions 配置留在 docs/actions-deploy.yml，等 token 有了 workflow
// scope 再搬回去即可。
//
// 用法：
//   npm run deploy
//   GIT_PUSH_RESOLVE=github.com:443:140.82.114.4 npm run deploy   # 本机 DNS 解析不到 github 时钉住 IP
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cap = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opts }).trim();
const show = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });

const repoRoot = cap('git', ['rev-parse', '--show-toplevel']);
const remote = cap('git', ['remote', 'get-url', 'origin'], { cwd: repoRoot });
if (!remote) {
  console.error('没有 origin 远程仓库，先 git remote add origin <url>');
  process.exit(1);
}

console.log(`仓库：${remote}`);
console.log('构建中…');
// build = tsc --noEmit && vite build，类型不过就不发布
show('npm', ['run', 'build'], { cwd: repoRoot, shell: true });

// 在临时目录里另外造一条只含静态产物的分支，不动当前工作区
const work = mkdtempSync(join(tmpdir(), 'gh-pages-'));
try {
  cpSync(join(repoRoot, 'dist'), work, { recursive: true });
  // .nojekyll 让 Pages 跳过 Jekyll，否则下划线开头的文件会被吃掉
  writeFileSync(join(work, '.nojekyll'), '');
  const g = (...args) => cap('git', args, { cwd: work });
  g('init', '-q', '-b', 'gh-pages');
  g('add', '-A');
  cap(
    'git',
    ['-c', 'user.email=deploy@local', '-c', 'user.name=deploy', 'commit', '-q', '-m',
      `deploy ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`],
    { cwd: work },
  );
  g('remote', 'add', 'origin', remote);

  const pinned = process.env.GIT_PUSH_RESOLVE;
  const pushArgs = pinned
    ? ['-c', `http.curloptResolve=${pinned}`, 'push', '-f', 'origin', 'gh-pages']
    : ['push', '-f', 'origin', 'gh-pages'];

  console.log('推送 gh-pages…');
  show('git', pushArgs, { cwd: work });
  console.log('完成。GitHub 会在一分钟内重新发布。');
} finally {
  rmSync(work, { recursive: true, force: true });
}
