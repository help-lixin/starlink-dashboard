/**
 * 动态路由裁剪（纯函数，便于单测）。
 *
 * 语义对齐旧版 processRoutes()/filter()：
 * - 候选集 = 静态声明的 /system/** 路由（旧 dynamicRoutes 全部 requiresAuth）；
 * - getRouters.component 规范化为 / 开头后与路由 path 匹配；
 * - 未出现在授权集合中的 /system/** 路由被剔除（不可达 = 404，而非 403）。
 */

/** 应用路由的局部结构类型（umi 未公开导出 clientRoute） */
export interface AppRoute {
  path?: string;
  routes?: AppRoute[];
  [key: string]: unknown;
}

/** getRouters.component → 带 / 前缀的路径（对齐旧版规范化逻辑） */
export function toAuthorizedPath(component: string): string {
  return component.startsWith('/') ? component : `/${component}`;
}

/** RouteInfo[] → 授权路径集合 */
export function buildAuthorizedPaths(
  routeInfos: { component: string }[],
): Set<string> {
  return new Set(routeInfos.map((r) => toAuthorizedPath(r.component)));
}

/** 递归裁剪：返回保留的路由数组（纯函数，不改入参） */
export function pruneRoutes(
  routes: readonly AppRoute[],
  authorized: ReadonlySet<string>,
): AppRoute[] {
  return routes.flatMap((route) => {
    const path = route.path ?? '';
    if (path.startsWith('/system/')) {
      if (!authorized.has(path)) return [];
      return [
        {
          ...route,
          routes: route.routes
            ? pruneRoutes(route.routes, authorized)
            : route.routes,
        },
      ];
    }
    if (route.routes) {
      return [{ ...route, routes: pruneRoutes(route.routes, authorized) }];
    }
    return [{ ...route }];
  });
}
