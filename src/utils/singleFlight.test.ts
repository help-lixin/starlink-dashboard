import { describe, expect, it, vi } from 'vitest';
import { singleFlight } from './singleFlight';

describe('singleFlight', () => {
  it('并发调用只执行一次底层操作，结果共享', async () => {
    let calls = 0;
    const op = vi.fn(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return 'result';
    });
    const wrapped = singleFlight(op);

    const [a, b, c] = await Promise.all([wrapped(), wrapped(), wrapped()]);
    expect(calls).toBe(1);
    expect(a).toBe('result');
    expect(b).toBe('result');
    expect(c).toBe('result');
  });

  it('完成后释放锁，下次调用重新执行', async () => {
    let calls = 0;
    const wrapped = singleFlight(async () => {
      calls += 1;
      return calls;
    });
    await wrapped();
    await wrapped();
    expect(calls).toBe(2);
  });

  it('失败也释放锁（finally 语义）', async () => {
    let calls = 0;
    const wrapped = singleFlight(async () => {
      calls += 1;
      throw new Error('boom');
    });
    await expect(wrapped()).rejects.toThrow('boom');
    await expect(wrapped()).rejects.toThrow('boom');
    expect(calls).toBe(2);
  });
});
