/**
 * 契约总出口。任何 agent 只从这里 import，不直接摸单个文件 ——
 * 这样 lead 调整契约时只需保证本文件导出稳定。
 */

export * from './content';
export * from './lab';
export * from './question';
export * from './fuse';
export * from './monitor';
export * from './ownership';

/**
 * C4 · 视觉契约（与 src/styles/tokens.css 一一对应，改一边必须改另一边）
 *
 * 三色语义固定，全站不串：
 *   青 = 你（客户端 / 起点）
 *   琥珀 = 路上（网络 / 传在一个个包里）
 *   朱红 = 对面（服务端 / 终点）
 */
export const TOKENS = {
  ink900: '#0c0d0b',
  ink800: '#141512',
  ink700: '#1c1e19',
  ink600: '#262822',
  paper: '#f0ebe2',
  accent: '#c8452d',
  amber: '#dfa23d',
  jade: '#5e9c8b',
  radius: 0,
  breakpoints: { narrow: 380, medium: 768, wide: 1200 },
} as const;

/** C6 · 部署契约 */
export const DEPLOY = {
  repo: 'web-principles-lab',
  base: '/web-principles-lab/',
  hostedOn: 'GitHub Pages',
  routeMode: 'hash',
} as const;
