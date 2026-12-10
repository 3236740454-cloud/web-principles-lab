#!/usr/bin/env node
// 把 dist/ 发布到 gh-pages 分支。
//
// 为什么不用 GitHub Actions：推送用的 token 是 OAuth App 类型，没有 workflow
// scope，GitHub 会拒收 .github/workflows/ 下的文件。分支托管绕开了这个限制。
// 完整的 Actions 配置留在 docs/actions-deploy.yml，等 token 有了 workflow
// scope 再搬回去即可。
//
// 两条推送路径：
//   1. git push，按候选 IP 依次试（这台机器上 github.com:443 是间歇性的）
//   2. 全都推不上去时，改用 Git Data API 提交（api.github.com 一直稳定）
//
// 用法：
//   npm run deploy
//   GITHUB_IPS=140.82.114.4,140.82.113.4 npm run deploy   # 换候选地址
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

const cap = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opts }).trim();
const show = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** 3 秒内能不能连通 443。通了不代表 TLS 能过，但足以筛掉死地址。 */
function probe(host, timeout = 3000) {
  return new Promise((resolve) => {
    const sock = connect({ host, port: 443 });
    const finish = (ok) => {
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeout);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
  });
}

/**
 * 挑一个连得上的 github.com 落地地址。
 * @returns {Promise<string|null|false>} IP / null 表示交给系统 DNS / false 表示全都连不上
 */
async function pickAliveIp() {
  const ips = CANDIDATE_IPS.filter(Boolean);
  const checks = await Promise.all(ips.map(async (ip) => ({ ip, ok: await probe(ip) })));
  const hit = checks.find((c) => c.ok);
  if (hit) return hit.ip;
  // 候选都不通时，万一这台机器的 DNS 本身是干净的，直连还有机会
  return (await probe('github.com')) ? null : false;
}

/** github.com 的候选落地 IP。末尾的 null 表示不钉 IP，交给系统 DNS。 */
const CANDIDATE_IPS = (process.env.GITHUB_IPS
  ? process.env.GITHUB_IPS.split(',').map((s) => s.trim()).filter(Boolean)
  : ['140.82.114.4', '140.82.113.4', '140.82.112.3', '140.82.121.3', '140.82.114.3', '140.82.116.3']
).concat([null]);

async function main() {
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

    // ---- 路径一：探测出一个活地址，只试一次 ----
    let pushed = false;
    const alive = await pickAliveIp();
    if (alive === false) {
      console.log('候选地址与系统 DNS 都连不上 github.com，跳过 git 推送');
    } else {
      const pin = alive ? `github.com:443:${alive}` : null;
      const args = [...(pin ? ['-c', `http.curloptResolve=${pin}`] : []), 'push', '-f', 'origin', 'gh-pages'];
      try {
        // 40 秒还没推完就判死，别在一条烂连接上干等
        show('git', args, { cwd: work, timeout: 40000 });
        pushed = true;
        console.log(`推送成功（${alive ? `钉住 ${alive}` : '直连'}）`);
      } catch {
        console.warn(`  git 推送失败（${alive ?? '直连'}）`);
      }
    }

    // ---- 路径二：Git Data API ----
    if (!pushed) {
      console.warn('Git 协议全不通，改走 Git Data API…');
      try {
        await pushViaApi(work, remote);
      } catch (e) {
        console.error(`API 推送失败：${e.message}`);
        throw e;
      }
    }

    console.log('完成。GitHub 会在一分钟内重新发布。');
  } finally {
    try {
      // Windows 上 git 进程可能还握着句柄，多试几次；仍失败就留着，不影响发布结果
      rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      console.warn(`临时目录没删掉：${work}`);
    }
  }
}

/**
 * 用 api.github.com 提交一条 gh-pages，绕开走不通的 git 传输层。
 * dist 的树最多两层（assets/xxx），所以先建子目录再拼顶层。
 */
async function pushViaApi(dir, remoteUrl) {
  const m = remoteUrl.match(/github\.com[/:]([^/]+)\/(.+?)(?:\.git)?\/?$/);
  if (!m) throw new Error(`无法从 remote 解析 owner/repo：${remoteUrl}`);
  const [, owner, repo] = m;

  // 复用 git 在系统凭证管理器里的 token，不额外要环境变量
  const credText = execFileSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const token = (credText.match(/^password=(.*)$/m) || [])[1];
  if (!token) throw new Error('取不到 GitHub 凭证，无法走 API');

  const api = `https://api.github.com/repos/${owner}/${repo}`;
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'web-principles-lab-deploy',
    'Content-Type': 'application/json',
  };
  const call = async (method, path, body) => {
    const res = await fetch(api + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : {};
  };

  const files = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else files.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);

  // 文件很少（index.html + 一个 js + 一个 css + .nojekyll），串行即可
  const shas = new Map();
  for (const rel of files) {
    const b64 = readFileSync(join(dir, rel)).toString('base64');
    const blob = await call('POST', '/git/blobs', { content: b64, encoding: 'base64' });
    shas.set(rel, blob.sha);
  }

  const top = [];
  const dirs = new Map();
  for (const [rel, sha] of shas) {
    const parts = rel.split('/');
    if (parts.length === 1) {
      top.push({ path: rel, mode: '100644', type: 'blob', sha });
    } else {
      if (!dirs.has(parts[0])) dirs.set(parts[0], []);
      dirs.get(parts[0]).push({ path: parts.slice(1).join('/'), mode: '100644', type: 'blob', sha });
    }
  }
  for (const [name, items] of dirs) {
    const sub = await call('POST', '/git/trees', { tree: items });
    top.push({ path: name, mode: '040000', type: 'tree', sha: sub.sha });
  }

  const tree = await call('POST', '/git/trees', { tree: top });
  const commit = await call('POST', '/git/commits', {
    message: `deploy ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    tree: tree.sha,
    parents: [],
  });

  // gh-pages 已存在就覆盖，否则新建
  try {
    await call('PATCH', '/git/refs/heads/gh-pages', { sha: commit.sha, force: true });
  } catch {
    await call('POST', '/git/refs', { ref: 'refs/heads/gh-pages', sha: commit.sha });
  }
  console.log(`API 提交完成：${commit.sha.slice(0, 8)}  共 ${files.length} 个文件`);
}

await main();
