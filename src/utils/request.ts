/**
 * 统一 HTTP 客户端（axios）。
 *
 * 与旧版(Vue)行为逐字节兼容，但结构重写：
 * - 请求拦截：自动附加 `Authorization: {tokenType} {accessToken}`；
 * - 响应拦截：401 → 单飞(single-flight)刷新 token → 成功后重放原请求一次；
 *   登录接口自身的 401 → 凭据错误，只提示真实 msg（验证码刷新由页面负责）；
 *   刷新失败 → 清空凭据并跳转登录页（带 redirect 回跳参数）；
 *   （拦截器逻辑见 src/utils/authInterceptor.ts，单飞见 singleFlight.ts）
 * - `unwrap<T>()`：统一拆 `{code, msg, data}` 信封，code===200 才返回 data。
 *
 * token 持久化沿用旧版 localStorage key `_token`（同结构），
 * 保证旧版用户登录态在切换新版后无缝保留。
 */
import { history } from '@umijs/max';
import { message } from 'antd';
import axios, {
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';

import {
  create401ResponseErrorInterceptor,
  isLoginPath,
} from './authInterceptor';
import { singleFlight } from './singleFlight';

export const LOGIN_PATH = '/login';
export const TOKEN_STORAGE_KEY = '_token';

/** 后端统一响应信封 */
export interface ApiEnvelope<T = unknown> {
  code: number;
  msg: string;
  data: T;
}

/** 登录/刷新返回的凭据结构（沿用旧版字段） */
export interface AuthToken {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
  jti: string;
}

// ---------------------------------------------------------------------------
// token 存取
// ---------------------------------------------------------------------------

let cachedToken: AuthToken | null = null;

export function getToken(): AuthToken | null {
  if (cachedToken) return cachedToken;
  const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthToken;
    if (!parsed?.accessToken) return null;
    cachedToken = parsed;
    return parsed;
  } catch {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  }
}

export function saveToken(token: AuthToken): void {
  cachedToken = token;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(token));
}

export function clearToken(): void {
  cachedToken = null;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
}

/** 登录页除外，携带 redirect 参数跳转登录 */
export function redirectToLogin(): void {
  const { pathname, search, hash } = history.location;
  clearToken();
  if (pathname !== LOGIN_PATH) {
    history.replace(
      `${LOGIN_PATH}?redirect=${encodeURIComponent(pathname + search + hash)}`,
    );
  }
}

// ---------------------------------------------------------------------------
// 401 单飞刷新
// ---------------------------------------------------------------------------

async function doRefresh(): Promise<boolean> {
  const token = getToken();
  if (!token?.refreshToken) return false;
  try {
    // 刷新接口直接用裸 axios，避免进入自身 401 拦截逻辑（递归）
    const res = await axios.get<ApiEnvelope<AuthToken>>(
      '/passport/refresh/token',
      {
        params: { refresh_token: token.refreshToken },
      },
    );
    if (res.data?.code === 200 && res.data?.data?.accessToken) {
      saveToken(res.data.data);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** 并发 401 只触发一次刷新，其余等待同一结果 */
const refreshOnce = singleFlight(doRefresh);

// ---------------------------------------------------------------------------
// 同文案去重提示（对齐 webui toastOnce 模式）
// ---------------------------------------------------------------------------

let lastToast = { msg: '', ts: 0 };

function toastOnce(msg: string): void {
  const now = Date.now();
  if (msg === lastToast.msg && now - lastToast.ts < 2000) return;
  lastToast = { msg, ts: now };
  message.error(msg);
}

/** 测试用：重置去重状态 */
export function resetToastOnceForTest(): void {
  lastToast = { msg: '', ts: 0 };
}

// ---------------------------------------------------------------------------
// axios 实例与拦截器
// ---------------------------------------------------------------------------

const instance: AxiosInstance = axios.create({ timeout: 30_000 });

instance.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getToken();
  if (token?.accessToken) {
    config.headers.Authorization = `${token.tokenType} ${token.accessToken}`;
  }
  return config;
});

instance.interceptors.response.use(undefined, (error: AxiosError) => {
  const { response } = error;

  // 非凭据类错误：网络不可达 / 4xx / 5xx 统一去重提示后原样抛出。
  // 4xx 必须提示：曾因静默导致「编辑提交失败弹窗卡死无反馈」的事故。
  if (response?.status !== 401) {
    if (!response) {
      toastOnce('无法连接后端服务，请确认网络或稍后重试');
    } else if (response.status >= 400) {
      const msg = (response.data as { msg?: string } | undefined)?.msg;
      toastOnce(msg || `操作失败(Response status:${response.status})`);
    }
    return Promise.reject(error);
  }

  const handle401 = create401ResponseErrorInterceptor({
    hasCredential: () => Boolean(getToken()?.refreshToken),
    refresh: refreshOnce,
    replay: (err) =>
      instance.request(err.config as NonNullable<typeof err.config>),
    onAuthFailed: (msg) => {
      toastOnce(msg ?? '登录状态已失效，请重新登录');
      redirectToLogin();
    },
    onLoginFailure: (msg) => {
      // 登录失败（凭据/验证码错误）：只提示后端真实原因；
      // 验证码重置由登录页处理（刷新图片 + 清空输入），不再整页刷新 ——
      // reload 会杀死 toast（曾导致「失败无任何提示 + 页面闪一下」的体验 bug）
      toastOnce(msg || '登录失败,用户名或密码错误');
    },
  });
  return handle401(error);
});

/** axios 实例（响应为原始信封，由调用方 unwrap） */
export const request = instance;

/** 拆 `{code,msg,data}` 信封：code===200 返回 data，否则 toast msg 并抛错 */
export async function unwrap<T>(
  promise: Promise<{ data: ApiEnvelope<T> }>,
): Promise<T> {
  const res = await promise;
  const envelope = res.data;
  if (envelope?.code !== 200) {
    if (envelope?.msg) toastOnce(envelope.msg);
    throw new Error(envelope?.msg || `业务错误(code=${envelope?.code})`);
  }
  return envelope.data;
}

/** 服务基础路径：dev 走 umi proxy、生产走 nginx 反代，路径两端一致 */
export const SYSTEM_SERVICE = '/api/system-service';
export const ASTRO_SERVICE = '/api/astro-service';
export const PASSPORT_SERVICE = '/passport';

/** 正整数安全化：非正整数抛错（路径参数必须合法，避免拼出异常 URL） */
export function parsePositiveInt(value: number | string): string {
  const n = typeof value === 'number' ? value : Number.parseInt(value, 10);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`非法的数字参数: ${String(value)}`);
  }
  return String(n);
}

export { isLoginPath };
