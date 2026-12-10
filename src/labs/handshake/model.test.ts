import { describe, expect, it } from 'vitest';
import { buildHandshake, DEFAULT_PARAMS } from './model';

/**
 * 帧模型的测试重点不是"帧数对不对"，而是**握手协议本身的算术和状态**。
 * 如果 ack 的 +1 算错，学员看到的整张图就是错的，而且看不出来。
 */

const normal = buildHandshake({ ...DEFAULT_PARAMS, dropFirstSyn: false });
const withDrop = buildHandshake({ ...DEFAULT_PARAMS, dropFirstSyn: true });

describe('三次握手帧序列', () => {
  it('正常路径 7 帧，丢包路径 8 帧', () => {
    expect(normal.frames).toHaveLength(7);
    expect(withDrop.frames).toHaveLength(8);
  });

  it('SYN 的 ack 必须等于对方 ISN + 1', () => {
    const synAck = normal.frames.find((f) => f.packet?.flags === 'SYN, ACK');
    expect(synAck).toBeDefined();
    expect(synAck?.packet?.ack).toBe(DEFAULT_PARAMS.clientIsn + 1);
    expect(synAck?.packet?.seq).toBe(DEFAULT_PARAMS.serverIsn);
  });

  it('最后一个 ACK 确认的是服务端的 ISN', () => {
    const packets = normal.frames.map((f) => f.packet).filter(Boolean);
    const last = packets[packets.length - 1];
    expect(last?.flags).toBe('ACK');
    expect(last?.ack).toBe(DEFAULT_PARAMS.serverIsn + 1);
    expect(last?.seq).toBe(DEFAULT_PARAMS.clientIsn + 1);
  });

  it('客户端先于服务端进入 ESTABLISHED', () => {
    const clientFirst = normal.frames.findIndex((f) => f.clientState === 'ESTABLISHED');
    const serverFirst = normal.frames.findIndex((f) => f.serverState === 'ESTABLISHED');
    expect(clientFirst).toBeGreaterThan(-1);
    expect(serverFirst).toBeGreaterThan(-1);
    // 这是"第三次握手不可省"的图形证明：服务端晚一步
    expect(clientFirst).toBeLessThan(serverFirst);
  });

  it('半连接队列在 SYN 之后变成 1，accept 之后归零', () => {
    const afterSyn = normal.frames.findIndex((f) => f.halfOpen === 1);
    expect(afterSyn).toBeGreaterThan(-1);
    expect(normal.frames[afterSyn].serverState).toBe('SYN-RCVD');
    expect(normal.frames[normal.frames.length - 1].halfOpen).toBe(0);
    expect(normal.frames[normal.frames.length - 1].acceptQueue).toBe(0);
  });

  it('每个报文帧都必须写清"在防什么"', () => {
    for (const f of [...normal.frames, ...withDrop.frames]) {
      if (f.packet) {
        expect(f.packet.guard.length).toBeGreaterThan(8);
      }
    }
  });

  it('关键帧不包含被丢弃的帧', () => {
    const dropped = withDrop.frames
      .map((f, i) => ({ f, i }))
      .filter(({ f }) => f.packet?.dropped)
      .map(({ i }) => i);
    expect(dropped.length).toBeGreaterThan(0);
    for (const i of dropped) {
      expect(withDrop.meta.keyFrames).not.toContain(i);
    }
  });

  it('参数不同则序号不同，且算术关系始终成立', () => {
    const other = buildHandshake({ clientIsn: 42, serverIsn: 900, dropFirstSyn: false });
    const syn = other.frames.find((f) => f.packet?.flags === 'SYN');
    const synAck = other.frames.find((f) => f.packet?.flags === 'SYN, ACK');
    expect(syn?.packet?.seq).toBe(42);
    expect(synAck?.packet?.ack).toBe(43);
    expect(synAck?.packet?.seq).toBe(900);
  });
});
