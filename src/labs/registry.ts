import type { ComponentType } from 'react';
import { HandshakeLab } from './handshake/HandshakeLab';
import { WaterfallLab } from './waterfall/WaterfallLab';
import { BtreeLab } from './btree/BtreeLab';
import { RenderLab } from './render/RenderLab';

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
  {
    id: 'waterfall',
    title: '加载瀑布 · 谁在等谁',
    subtitle: '一张网页的二十个请求，挤在同一条时间线上',
    takeaway: '首屏慢，往往是请求被迫排队，而不是某一个请求慢。',
    Component: WaterfallLab,
  },
  {
    id: 'btree',
    title: 'B+ 树查找 · 矮一层少读一次',
    subtitle: '扇出、树高、磁盘 IO 之间的换算',
    takeaway: '扇出决定树高，树高决定你要读几次磁盘。',
    Component: BtreeLab,
  },
  {
    id: 'render',
    title: '一帧的流水线',
    subtitle: '主线程被占住的时候，屏幕为什么不动',
    takeaway: '掉帧不是画得慢，是主线程腾不出手。',
    Component: RenderLab,
  },
];

export function getLab(id: string): LabEntry | undefined {
  return LABS.find((l) => l.id === id);
}
