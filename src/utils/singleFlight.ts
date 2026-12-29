/**
 * 通用单飞（single-flight）包装：并发调用只触发一次底层操作，共享同一结果。
 * 用途：并发 401 时只发一次 refresh 请求（等价旧版 isRefreshTokenOperator 锁）。
 */
export function singleFlight<TArgs extends unknown[], TResult>(
  operation: (...args: TArgs) => Promise<TResult>,
): (...args: TArgs) => Promise<TResult> {
  let inFlight: Promise<TResult> | null = null;
  return (...args: TArgs) => {
    inFlight ??= operation(...args).finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
}
