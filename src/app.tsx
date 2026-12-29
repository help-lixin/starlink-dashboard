/**
 * Umi 运行时配置。
 *
 * 认证与权限骨架（等价旧版 Vue 项目的 stores + beforeEach + processRoutes）：
 * - render + patchClientRoutes：登录后按 /getRouters 结果裁剪 /system/** 路由
 *   （等价旧版「动态路由 + removeRoute」，路径逐字一致）；
 * - getInitialState：并行拉取个人信息 / 按钮权限 / 侧边菜单树
 *   （旧版分别缓存于 localStorage 的 _perms/_menus/_routes，新版仅保留
 *   _token 持久化，其余每次启动重新拉取，避免权限过期缓存问题）；
 * - layout：menuTree 驱动侧边栏 + onPageChange 登录守卫 + 退出登录；
 * - request：本项目的 services 层使用 axios 封装（src/utils/request.ts），
 *   此处仅声明空配置（保留 request 插件供未来使用）。
 */

import { LogoutOutlined } from '@ant-design/icons';
import type { Settings as LayoutSettings } from '@ant-design/pro-components';
import { SettingDrawer } from '@ant-design/pro-components';
import type { RunTimeLayoutConfig } from '@umijs/max';
import { history } from '@umijs/max';
import type { MenuDataItem } from '@umijs/route-utils';
import { Avatar, Dropdown } from 'antd';
import React from 'react';
import { renderIcon } from '@/components/MenuIcon';
import { getPerms, getProfile, getRouters, logout } from '@/services/auth';
import { getMenuTree } from '@/services/system/menu';
import type { MenuNode, Profile, RouteInfo } from '@/services/typings';
import {
  type AppRoute,
  buildAuthorizedPaths,
  pruneRoutes,
  toAuthorizedPath,
} from '@/utils/pruneRoutes';
import { getToken } from '@/utils/request';
import defaultSettings from '../config/defaultSettings';

const LOGIN_PATH = '/login';

// ---------------------------------------------------------------------------
// 动态路由裁剪
// ---------------------------------------------------------------------------

/**
 * 当前登录人可访问的路由路径集合。
 * null = 不裁剪（getRouters 失败/返回空 —— 对齐旧版「routesData.length==0 不裁剪」的降级语义）。
 */
let authorizedPaths: Set<string> | null = null;

/**
 * @see https://umijs.org/docs/api/runtime-config#patchclientroutes
 * 裁剪逻辑在 src/utils/pruneRoutes.ts（纯函数，单测覆盖）。
 */
export function patchClientRoutes(routes: AppRoute[]): void {
  if (authorizedPaths === null) {
    return; // 降级：保留全部路由
  }
  const pruned = pruneRoutes(routes, authorizedPaths);
  routes.length = 0;
  routes.push(...pruned);
}

/**
 * @see https://umijs.org/docs/api/runtime-config#render
 * 首屏渲染前拉取路由授权数据；无 token 直接渲染（登录守卫会接管跳转）。
 */
export function render(oldRender: () => void): void {
  if (!getToken()?.accessToken) {
    authorizedPaths = new Set();
    oldRender();
    return;
  }
  getRouters()
    .then((routeInfos: RouteInfo[]) => {
      // 空列表也降级为不裁剪（对齐旧版 routesData.length==0 语义）
      authorizedPaths =
        routeInfos.length > 0 ? buildAuthorizedPaths(routeInfos) : null;
    })
    .catch(() => {
      // getRouters 失败不阻塞渲染，且不裁剪（401 由 request 层处理；
      // 降级保留全部路由 —— 对齐旧版行为，避免整系统 404）
      authorizedPaths = null;
    })
    .finally(oldRender);
}

// ---------------------------------------------------------------------------
// 初始状态
// ---------------------------------------------------------------------------

export interface InitialState {
  settings?: Partial<LayoutSettings>;
  currentUser?: Profile;
  /** 按钮权限码集合 */
  perms: ReadonlySet<string>;
  /** 侧边菜单树 */
  menus: MenuNode[];
  fetchUserProfile?: () => Promise<Profile | undefined>;
}

/**
 * @see https://umijs.org/docs/api/runtime-config#getinitialstate
 */
export async function getInitialState(): Promise<InitialState> {
  const fetchUserProfile = async (): Promise<Profile | undefined> => {
    try {
      return await getProfile();
    } catch {
      const { pathname, search, hash } = history.location;
      if (pathname !== LOGIN_PATH) {
        history.replace(
          `${LOGIN_PATH}?redirect=${encodeURIComponent(pathname + search + hash)}`,
        );
      }
      return undefined;
    }
  };

  if (!getToken()?.accessToken || history.location.pathname === LOGIN_PATH) {
    return {
      settings: defaultSettings as Partial<LayoutSettings>,
      perms: new Set(),
      menus: [],
    };
  }

  // 三路并行拉取（旧版串行：profile → perms → routers；互不依赖，可安全并行）
  const [currentUser, permList, menus] = await Promise.all([
    fetchUserProfile(),
    getPerms().catch((): string[] => []),
    getMenuTree().catch((): MenuNode[] => []),
  ]);

  return {
    fetchUserProfile,
    currentUser,
    perms: new Set(permList),
    menus,
    settings: defaultSettings as Partial<LayoutSettings>,
  };
}

// ---------------------------------------------------------------------------
// 布局
// ---------------------------------------------------------------------------

/**
 * menuTree(后端) → ProLayout 菜单数据。
 * 旧版语义：顶层为目录（el-sub-menu），children 为可点击菜单项，
 * 跳转路径 = 节点.component 字段。
 *
 * 真实后端 component 形如 'system/user/index'（无前导斜杠）或 null（目录节点）。
 * 必须补前导斜杠：否则子级会被 React Router 当作相对路径，
 * 拼在父级兜底路径下（如 /_1/system/role/index）→ 404。
 */
export function toProLayoutMenus(menus: MenuNode[]): MenuDataItem[] {
  return menus.map((node) => ({
    path: node.component
      ? toAuthorizedPath(node.component)
      : `/_${node.menuId}`,
    name: node.menuName,
    icon: renderIcon(node.icon),
    children: node.children?.map(
      (child): MenuDataItem => ({
        path: child.component
          ? toAuthorizedPath(child.component)
          : `/_${child.menuId}`,
        name: child.menuName,
        icon: renderIcon(child.icon),
      }),
    ),
  }));
}

/**
 * @see https://umijs.org/docs/api/runtime-config#layout
 */
export const layout: RunTimeLayoutConfig = ({
  initialState,
  setInitialState,
}) => ({
  menuDataRender: () => toProLayoutMenus(initialState?.menus ?? []),
  avatarProps: {
    icon: (
      <Avatar style={{ backgroundColor: '#1677ff' }}>
        {(initialState?.currentUser?.userName ?? 'U').slice(0, 1).toUpperCase()}
      </Avatar>
    ),
    title: initialState?.currentUser?.userName ?? '未登录',
    render: (_, avatarChildren) => (
      <Dropdown
        menu={{
          items: [
            { key: 'logout', icon: <LogoutOutlined />, label: '退出登录' },
          ],
          onClick: async ({ key }) => {
            if (key === 'logout') {
              await logout();
              history.replace(LOGIN_PATH);
            }
          },
        }}
      >
        {avatarChildren}
      </Dropdown>
    ),
  },
  onPageChange: () => {
    const { pathname, search, hash } = history.location;
    if (!initialState?.currentUser && pathname !== LOGIN_PATH) {
      history.replace(
        `${LOGIN_PATH}?redirect=${encodeURIComponent(pathname + search + hash)}`,
      );
    }
  },
  menuHeaderRender: undefined,
  childrenRender: (children) => (
    <>
      {children}
      <SettingDrawer
        disableUrlParams
        enableDarkTheme
        settings={initialState?.settings}
        onSettingChange={(settings) => {
          setInitialState((prev) => ({
            perms: prev?.perms ?? new Set<string>(),
            menus: prev?.menus ?? [],
            currentUser: prev?.currentUser,
            fetchUserProfile: prev?.fetchUserProfile,
            settings,
          }));
        }}
      />
    </>
  ),
  ...initialState?.settings,
});

/**
 * @name request 配置
 * services 层使用 axios 封装（src/utils/request.ts），
 * umi request 插件保留为空配置（暂不使用）。
 */
export const request: Record<string, unknown> = {};
