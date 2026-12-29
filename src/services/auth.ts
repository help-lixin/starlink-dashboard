/**
 * 认证相关服务（passport + profile）。
 * 行为与旧版 api/users.ts 的认证部分逐字节兼容：
 * - captcha：验证码为 <img src> 直连（Cookie 会话绑定），非 AJAX；
 * - login：POST 表单类型但参数走 query string（后端约定），maxRedirects 语义由 axios 0 默认覆盖；
 * - logout：GET，失败静默（登出不允许被网络错误阻塞）；
 * - authorize：oauth 授权地址改写（保留契约）。
 */
import { request, unwrap, getToken, saveToken, clearToken, SYSTEM_SERVICE, PASSPORT_SERVICE, type AuthToken } from '@/utils/request';
import type { Profile, RouteInfo } from './typings';

/** 验证码图片地址（带时间戳防缓存；<img> 直连，Cookie 会话绑定验证码） */
export function captchaUrl(): string {
  return `${PASSPORT_SERVICE}/captcha?ts=${Date.now()}`;
}

export interface LoginParams {
  username: string;
  password: string;
  captcha: string;
}

/** 登录：成功返回并保存 token，失败返回后端 msg（不抛错，由页面提示） */
export async function login(params: LoginParams): Promise<{ ok: boolean; msg: string }> {
  const fail = (msg: string) => ({ ok: false, msg });
  try {
    const res = await request.post<never>('/passport/login', null, {
      params: { ...params },
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      withCredentials: true,
    });
    const data = res.data as { code?: number; msg?: string; data?: AuthToken };
    if (res.status === 200 && data?.code === 200 && data?.data) {
      saveToken(data.data);
      return { ok: true, msg: '登录成功' };
    }
    return fail(data?.msg || '登录失败,用户名或密码错误');
  } catch {
    // 401（凭据错误）与网络错误均已被 request 层拦截器提示过真实原因，
    // 这里返回空 msg，页面按「空则不重复提示」处理，避免双重弹窗
    return fail('');
  }
}

/** 退出登录：调 passport 注销会话，无论成败都清空本地凭据 */
export async function logout(): Promise<void> {
  try {
    await request.get('/passport/logout', { withCredentials: true });
  } catch {
    // 把异常吃掉（对齐旧版语义）
  }
  clearToken();
}

/** 当前登录人信息 */
export function getProfile(): Promise<Profile> {
  return unwrap<Profile>(request.get(`${SYSTEM_SERVICE}/system/user/getProfile`));
}

/** 当前登录人的按钮权限集合 */
export function getPerms(): Promise<string[]> {
  return unwrap<string[]>(request.get(`${SYSTEM_SERVICE}/system/menu/perms`, { withCredentials: true }));
}

/** 当前登录人可访问的路由列表（用于动态裁剪） */
export function getRouters(): Promise<RouteInfo[]> {
  return unwrap<RouteInfo[]>(request.get(`${SYSTEM_SERVICE}/getRouters`));
}

/** oauth authorize：改写为 passport 前缀（保留旧契约） */
export function authorize(url: string): Promise<unknown> {
  const urlObj = new URL(url);
  return request.get(`${PASSPORT_SERVICE}${urlObj.pathname}${urlObj.search}`, {
    withCredentials: true,
  });
}

/** 刷新 token（正常流程由 request 拦截器单飞处理；导出供测试/特殊场景使用） */
export async function refreshTokenOnce(): Promise<boolean> {
  const token = getToken();
  if (!token?.refreshToken) return false;
  const res = await request.get<never>('/passport/refresh/token', {
    params: { refresh_token: token.refreshToken },
  });
  const data = res.data as { code?: number; data?: AuthToken };
  if (data?.code === 200 && data?.data?.accessToken) {
    saveToken(data.data);
    return true;
  }
  return false;
}
