/**
 * 401 认证拦截器（纯逻辑，独立于 axios 实例，便于单测）。
 *
 * 行为对齐旧版响应拦截器，但修复了旧版的并发缺陷：
 * - 并发 401 只触发一次刷新（singleFlight）；
 * - 刷新成功 → 用新 token 重放原请求一次；
 * - 刷新失败/无凭据 → 提示 + 跳登录页（带 redirect）；
 * - 登录接口自身的 401 → 凭据错误，提示后端 msg（验证码重置由页面负责，不再整页刷新）。
 */
import type { AxiosError } from 'axios';

export interface AuthInterceptorDeps {
  /** 读取当前凭据（无凭据时跳过刷新直接判失败） */
  hasCredential: () => boolean;
  /** 刷新凭据（可并发去重） */
  refresh: () => Promise<boolean>;
  /** 重放原请求 */
  replay: (error: AxiosError) => Promise<unknown>;
  /** 凭据失效兜底（提示 + 跳登录） */
  onAuthFailed: (msg?: string) => void;
  /** 登录接口 401（凭据错误）处理：提示后端 msg（页面负责刷新验证码） */
  onLoginFailure: (msg?: string) => void;
}

/** 判定是否登录接口路径（旧版：url.endsWith('/login')） */
export function isLoginPath(url = ''): boolean {
  return url.endsWith('/login');
}

export function create401ResponseErrorInterceptor(deps: AuthInterceptorDeps) {
  return async (error: AxiosError): Promise<unknown> => {
    const { config, response } = error;
    if (response?.status !== 401) throw error;

    if (isLoginPath(config?.url)) {
      deps.onLoginFailure((response.data as { msg?: string } | undefined)?.msg);
      throw error;
    }

    if (!deps.hasCredential()) {
      deps.onAuthFailed('登录状态已失效，请重新登录');
      throw error;
    }

    const refreshed = await deps.refresh();
    if (refreshed) {
      return deps.replay(error);
    }
    deps.onAuthFailed('刷新token失败,需要重新登录');
    throw error;
  };
}
