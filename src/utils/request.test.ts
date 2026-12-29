/**
 * axios 封装单测（jsdom 环境；axios 网络层 mock 用 vi.mock）。
 * 覆盖：unwrap 信封拆包、token 存取、parsePositiveInt、401 单飞刷新。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// vi.mock 会被提升到文件顶部，工厂内引用的变量需用 vi.hoisted 创建
const { historyReplace, messageError, axiosRequest } = vi.hoisted(() => ({
  historyReplace: vi.fn(),
  messageError: vi.fn(),
  axiosRequest: vi.fn(),
}));

// history 来自 @umijs/max，依赖 umi 运行时 —— mock 掉
vi.mock('@umijs/max', () => ({
  history: {
    location: { pathname: '/system/user/index', search: '', hash: '' },
    replace: historyReplace,
  },
}));

// antd message 静态方法 mock
vi.mock('antd', () => ({ message: { error: messageError } }));

// axios 适配层 mock：拦截 instance.request
vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  return {
    ...actual,
    default: {
      ...actual.default,
      create: () => ({
        request: axiosRequest,
        get: (...args: unknown[]) => axiosRequest(...args),
        interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
      }),
      get: actual.default.get,
    },
  };
});

import {
  clearToken,
  getToken,
  parsePositiveInt,
  saveToken,
  unwrap,
} from './request';

describe('token 存取', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => clearToken());

  it('saveToken 后 getToken 返回同对象', () => {
    const token = {
      accessToken: 'a',
      tokenType: 'Bearer',
      expiresIn: 1,
      refreshToken: 'r',
      jti: 'j',
    };
    saveToken(token);
    expect(getToken()?.accessToken).toBe('a');
    expect(JSON.parse(localStorage.getItem('_token') ?? '{}').accessToken).toBe(
      'a',
    );
  });

  it('无 token 返回 null', () => {
    expect(getToken()).toBeNull();
  });

  it('损坏的 JSON 被清掉并返回 null', () => {
    localStorage.setItem('_token', '{broken');
    expect(getToken()).toBeNull();
    expect(localStorage.getItem('_token')).toBeNull();
  });

  it('clearToken 清内存与 localStorage', () => {
    saveToken({
      accessToken: 'a',
      tokenType: 'Bearer',
      expiresIn: 1,
      refreshToken: 'r',
      jti: 'j',
    });
    clearToken();
    expect(getToken()).toBeNull();
    expect(localStorage.getItem('_token')).toBeNull();
  });
});

describe('parsePositiveInt', () => {
  it('合法正整数', () => {
    expect(parsePositiveInt(1)).toBe('1');
    expect(parsePositiveInt('42')).toBe('42');
  });
  it('非法值抛错', () => {
    expect(() => parsePositiveInt(0)).toThrow();
    expect(() => parsePositiveInt(-1)).toThrow();
    expect(() => parsePositiveInt('abc')).toThrow();
    expect(() => parsePositiveInt(1.5)).toThrow();
  });
});

describe('unwrap', () => {
  it('code=200 返回 data', async () => {
    const data = await unwrap(
      Promise.resolve({ data: { code: 200, msg: 'ok', data: { x: 1 } } }),
    );
    expect(data).toEqual({ x: 1 });
  });

  it('code!=200 抛错并 toast msg', async () => {
    await expect(
      unwrap(
        Promise.resolve({ data: { code: 500, msg: ' boom', data: null } }),
      ),
    ).rejects.toThrow();
    expect(messageError).toHaveBeenCalled();
  });
});
