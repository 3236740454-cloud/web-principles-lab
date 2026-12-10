import type { ComponentType } from 'react';
import { HandshakeLab } from './handshake/HandshakeLab';

/**
 * lab 注册表：章节里的 labRef 与 /labs 列表都从这里查。
 * 各 lab agent 只写自己的目录，由 lead 在这一个文件里登记。
 */
export interface LabEntry {
  id: string;
  title: string;
  subtitle: string;
  /** 这个 lab 让人记住的那一句。 */
  takeaway: string;
  Component: ComponentType;
}

export const LABS: LabEntry[] = [
  {
    id: 'handshake',
    title: '三次握手 · 逐帧看',
    subtitle: '三个报文，各有各的证明',
    takeaway: '三次不是仪式，是"双方都确认对方能收能发"所需的最少轮次。',
    Component: HandshakeLab,
  },
];

export function getLab(id: string): LabEntry | undefined {
  return LABS.find((l) => l.id === id);
}
