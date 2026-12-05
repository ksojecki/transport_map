import { describe, expect, it } from 'vitest';
import { createRequestGate } from './request-gate.ts';

describe('createRequestGate', () => {
  it('grants slots in FIFO order, one at a time', async () => {
    const gate = createRequestGate();
    const [a, b, c] = [gate.acquire()!, gate.acquire()!, gate.acquire()!];
    const order: string[] = [];
    void b.ready.then(() => order.push('b'));
    void c.ready.then(() => order.push('c'));
    expect(await a.ready).toBe(true);
    await Promise.resolve();
    expect(order).toEqual([]);
    a.release();
    await b.ready;
    expect(order).toEqual(['b']);
    b.release();
    await c.ready;
    expect(order).toEqual(['b', 'c']);
  });

  it('rejects tickets beyond the queue limit and accepts again once the line moves', async () => {
    const gate = createRequestGate({ maxQueued: 2 });
    const held = gate.acquire();
    const queued = [gate.acquire(), gate.acquire()];
    expect(held).toBeDefined();
    expect(queued.every(Boolean)).toBe(true);
    expect(gate.acquire()).toBeUndefined();
    held?.release();
    expect(await queued[0]?.ready).toBe(true);
    expect(gate.acquire()).toBeDefined();
  });

  it('releases only once', async () => {
    const gate = createRequestGate();
    const a = gate.acquire()!;
    const b = gate.acquire()!;
    const c = gate.acquire()!;
    const order: string[] = [];
    void b.ready.then(() => order.push('b'));
    void c.ready.then(() => order.push('c'));
    a.release();
    a.release();
    await b.ready;
    await Promise.resolve();
    expect(order).toEqual(['b']);
  });

  it('skips a queued ticket that was released before its turn', async () => {
    const gate = createRequestGate();
    const a = gate.acquire()!;
    const b = gate.acquire()!;
    const c = gate.acquire()!;
    b.release();
    expect(await b.ready).toBe(false);
    a.release();
    expect(await c.ready).toBe(true);
  });

  it('frees the gate when nobody waits', async () => {
    const gate = createRequestGate();
    gate.acquire()!.release();
    expect(await gate.acquire()!.ready).toBe(true);
  });
});
