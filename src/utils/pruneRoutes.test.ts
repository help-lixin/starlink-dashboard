import { describe, expect, it } from 'vitest';
import {
  buildAuthorizedPaths,
  pruneRoutes,
  toAuthorizedPath,
} from './pruneRoutes';

const staticRoutes = [
  { path: '/login', layout: false },
  { path: '/', name: 'home' },
  { path: '/about', name: 'about' },
  { path: '/system/user/index', name: 'user' },
  { path: '/system/role/index', name: 'role' },
  { path: '/system/menu/index', name: 'menu' },
  { path: '/system/plugin/definition/index', name: 'plugin-definition' },
  { path: '/system/plugin/instance/index', name: 'plugin-instance' },
  { path: '/*', component: './exception/404' },
];

describe('toAuthorizedPath', () => {
  it('无 / 前缀时补全', () => {
    expect(toAuthorizedPath('system/user/index')).toBe('/system/user/index');
  });
  it('已有 / 前缀保持不变', () => {
    expect(toAuthorizedPath('/system/user/index')).toBe('/system/user/index');
  });
});

describe('buildAuthorizedPaths', () => {
  it('规范化所有 component', () => {
    const set = buildAuthorizedPaths([
      { component: 'system/user/index' },
      { component: '/system/role/index' },
    ]);
    expect(set.has('/system/user/index')).toBe(true);
    expect(set.has('/system/role/index')).toBe(true);
    expect(set.size).toBe(2);
  });
});

describe('pruneRoutes', () => {
  it('全量授权：system 路由全部保留', () => {
    const authorized = buildAuthorizedPaths(
      [
        'system/user/index',
        'system/role/index',
        'system/menu/index',
        'system/plugin/definition/index',
        'system/plugin/instance/index',
      ].map((component) => ({ component })),
    );
    const pruned = pruneRoutes(staticRoutes, authorized);
    expect(pruned).toHaveLength(staticRoutes.length);
  });

  it('部分授权：仅保留授权的 system 路由，非 system 路由不受影响', () => {
    const authorized = buildAuthorizedPaths([
      { component: 'system/user/index' },
    ]);
    const pruned = pruneRoutes(staticRoutes, authorized);
    const paths = pruned.map((r) => r.path);
    expect(paths).toContain('/system/user/index');
    expect(paths).not.toContain('/system/role/index');
    expect(paths).not.toContain('/system/menu/index');
    expect(paths).not.toContain('/system/plugin/definition/index');
    expect(paths).not.toContain('/system/plugin/instance/index');
    // 非 system 路由保留
    expect(paths).toContain('/login');
    expect(paths).toContain('/');
    expect(paths).toContain('/about');
    expect(paths).toContain('/*');
  });

  it('空授权：system 路由全部剔除', () => {
    const pruned = pruneRoutes(staticRoutes, new Set());
    expect(pruned.every((r) => !(r.path ?? '').startsWith('/system/'))).toBe(
      true,
    );
    expect(pruned).toHaveLength(4); // login / home / about / 404
  });

  it('纯函数：不修改入参', () => {
    const original = structuredClone(staticRoutes);
    pruneRoutes(staticRoutes, new Set());
    expect(staticRoutes).toEqual(original);
  });

  it('嵌套路由：子级 system 路由也被裁剪', () => {
    const nested = [
      {
        path: '/parent',
        routes: [{ path: '/system/user/index' }, { path: '/child' }],
      },
    ];
    const pruned = pruneRoutes(nested, new Set());
    expect(pruned[0].routes).toEqual([{ path: '/child' }]);
  });
});
