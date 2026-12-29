import type { AxiosError } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import {
  create401ResponseErrorInterceptor,
  isLoginPath,
} from './authInterceptor';

function makeError(url: string, status = 401, msg = ''): AxiosError {
  return {
    config: { url },
    response: { status, data: msg ? { msg } : {} },
  } as unknown as AxiosError;
}

const defaultDeps = () => ({
  hasCredential: vi.fn(() => true),
  refresh: vi.fn(async () => true),
  replay: vi.fn(async () => 'replayed'),
  onAuthFailed: vi.fn(),
  onLoginFailure: vi.fn(),
});

describe('isLoginPath', () => {
  it('以 /login 结尾判定为登录接口', () => {
    expect(isLoginPath('/passport/login')).toBe(true);
    expect(isLoginPath('/passport/logout')).toBe(false);
    expect(isLoginPath('')).toBe(false);
  });
});

describe('create401ResponseErrorInterceptor', () => {
  it('非 401 错误原样抛出，不做任何处理', async () => {
    const deps = defaultDeps();
    const interceptor = create401ResponseErrorInterceptor(deps);
    await expect(interceptor(makeError('/api/x', 500))).rejects.toThrow();
    expect(deps.refresh).not.toHaveBeenCalled();
  });

  it('登录接口 401：走 onLoginFailure（不刷新）', async () => {
    const deps = defaultDeps();
    const interceptor = create401ResponseErrorInterceptor(deps);
    await expect(
      interceptor(makeError('/passport/login', 401, '验证码错误')),
    ).rejects.toThrow();
    expect(deps.onLoginFailure).toHaveBeenCalledWith('验证码错误');
    expect(deps.refresh).not.toHaveBeenCalled();
  });

  it('无凭据 401：直接判失败，不尝试刷新', async () => {
    const deps = defaultDeps();
    deps.hasCredential.mockReturnValue(false);
    const interceptor = create401ResponseErrorInterceptor(deps);
    await expect(
      interceptor(makeError('/api/system-service/system/user/list')),
    ).rejects.toThrow();
    expect(deps.onAuthFailed).toHaveBeenCalled();
    expect(deps.refresh).not.toHaveBeenCalled();
    expect(deps.replay).not.toHaveBeenCalled();
  });

  it('刷新成功：重放原请求', async () => {
    const deps = defaultDeps();
    const error = makeError('/api/system-service/system/user/list');
    const interceptor = create401ResponseErrorInterceptor(deps);
    await expect(interceptor(error)).resolves.toBe('replayed');
    expect(deps.refresh).toHaveBeenCalledTimes(1);
    expect(deps.replay).toHaveBeenCalledWith(error);
    expect(deps.onAuthFailed).not.toHaveBeenCalled();
  });

  it('刷新失败：onAuthFailed 兜底', async () => {
    const deps = defaultDeps();
    deps.refresh.mockResolvedValue(false);
    const interceptor = create401ResponseErrorInterceptor(deps);
    await expect(interceptor(makeError('/api/x'))).rejects.toThrow();
    expect(deps.replay).not.toHaveBeenCalled();
    expect(deps.onAuthFailed).toHaveBeenCalledWith(
      '刷新token失败,需要重新登录',
    );
  });
});
