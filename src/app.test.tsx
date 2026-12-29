// @vitest-environment node
/**
 * app.tsx 运行时逻辑单测。
 * 重点回归：真实后端 component 无前导斜杠时的菜单路径规范化（线上 404 事故根因）。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

// vi.mock 提升到顶部，工厂内引用的变量用 vi.hoisted
const { mockGetRouters, mockGetToken } = vi.hoisted(() => ({
  mockGetRouters: vi.fn(),
  mockGetToken: vi.fn(),
}));

vi.mock('@/services/auth', () => ({
  getRouters: mockGetRouters,
  getPerms: vi.fn(),
  getProfile: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('@/utils/request', () => ({
  getToken: mockGetToken,
}));
vi.mock('@/services/system/menu', () => ({
  getMenuTree: vi.fn(),
}));
vi.mock('../config/defaultSettings', () => ({ default: {} }));

// 被测模块（顶层导入即可，依赖均已 mock）
import { patchClientRoutes, render } from './app';
import { toProLayoutMenus } from './utils/menuData';

describe('toProLayoutMenus（真实后端数据形态）', () => {
  it('component 无前导斜杠时补全为绝对路径（线上 404 回归用例）', () => {
    const menus = [
      {
        menuId: 1,
        parentId: 0,
        menuName: '系统管理',
        component: null as unknown as string,
        orderNum: 1,
        children: [
          {
            menuId: 12,
            parentId: 1,
            menuName: '角色管理',
            component: 'system/role/index',
            orderNum: 1,
          },
        ],
      },
    ];
    const result = toProLayoutMenus(menus as never);
    expect(result[0].path).toBe('/_1'); // 目录节点兜底路径
    expect(result[0].children?.[0].path).toBe('/system/role/index'); // 绝对路径，不再是 /_1/system/role/index
  });

  it('component 已带斜杠时保持不变', () => {
    const menus = [
      {
        menuId: 1,
        parentId: 0,
        menuName: '系统管理',
        component: '/system',
        orderNum: 1,
        children: [
          {
            menuId: 2,
            parentId: 1,
            menuName: '用户管理',
            component: '/system/user/index',
            orderNum: 1,
          },
        ],
      },
    ];
    const result = toProLayoutMenus(menus as never);
    expect(result[0].children?.[0].path).toBe('/system/user/index');
  });
});

describe('patchClientRoutes 裁剪降级语义（对齐旧版）', () => {
  const staticRoutes = [
    { path: '/login' },
    { path: '/system/user/index' },
    { path: '/*' },
  ];

  beforeEach(() => {
    // 每个用例重置模块级 authorizedPaths：无 token → render 置空集
    mockGetToken.mockReturnValue(undefined);
  });

  it('getRouters 失败 → 不裁剪（全部保留）', () => {
    mockGetToken.mockReturnValue({ accessToken: 't' } as never);
    mockGetRouters.mockRejectedValue(new Error('network'));
    return new Promise<void>((resolve) => {
      render(() => {
        patchClientRoutes({ routes: staticRoutes as never });
        expect(staticRoutes).toHaveLength(3); // /system 路由未被裁掉
        resolve();
      });
    });
  });

  it('getRouters 返回空数组 → 不裁剪（旧版 routesData.length==0 语义）', () => {
    mockGetToken.mockReturnValue({ accessToken: 't' } as never);
    mockGetRouters.mockResolvedValue([]);
    return new Promise<void>((resolve) => {
      render(() => {
        patchClientRoutes({ routes: staticRoutes as never });
        expect(staticRoutes).toHaveLength(3);
        resolve();
      });
    });
  });

  it('getRouters 有授权列表 → 按集合裁剪', () => {
    mockGetToken.mockReturnValue({ accessToken: 't' } as never);
    mockGetRouters.mockResolvedValue([
      { component: 'system/user/index', menuName: '用户管理', path: null },
    ]);
    return new Promise<void>((resolve) => {
      render(() => {
        const routes = [...staticRoutes] as never[];
        patchClientRoutes({ routes: routes as never });
        const paths = (routes as { path?: string }[]).map((r) => r.path);
        expect(paths).toContain('/system/user/index'); // 已授权，保留
        resolve();
      });
    });
  });
});
