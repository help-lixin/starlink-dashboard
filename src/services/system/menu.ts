/**
 * system-service 菜单管理 + 侧边栏菜单树。
 * @contract 旧版 src/api/menus.ts（URL/方法/参数逐字节一致）。
 */
import { request, unwrap, parsePositiveInt, SYSTEM_SERVICE } from '@/utils/request';
import type { MenuNode, MenuRequest, MenuTreeSelectNode, SysMenuItem } from '../typings';

/** 菜单树（侧边栏数据源；空/异常时返回 []，对齐旧版容错语义） */
export async function getMenuTree(): Promise<MenuNode[]> {
  try {
    return await unwrap<MenuNode[]>(request.get(`${SYSTEM_SERVICE}/system/menu/menuTree`));
  } catch {
    return [];
  }
}

/** 菜单列表（树形，POST json body） */
export function queryMenuList(params: { menuName?: string; status?: string } = {}): Promise<SysMenuItem[]> {
  return unwrap<SysMenuItem[]>(request.post(`${SYSTEM_SERVICE}/system/menu/list`, params));
}

/** 添加菜单 */
export function addMenu(menu: MenuRequest): Promise<unknown> {
  return unwrap(request.post(`${SYSTEM_SERVICE}/system/menu/add`, menu));
}

/** 更新菜单 */
export function updateMenu(menu: MenuRequest): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/menu/edit`, menu));
}

/** 某个菜单的详细信息 */
export function getMenu(menuId: number): Promise<SysMenuItem> {
  return unwrap<SysMenuItem>(request.get(`${SYSTEM_SERVICE}/system/menu/${parsePositiveInt(menuId)}`));
}

/** 删除菜单 */
export function delMenu(menuId: number): Promise<unknown> {
  return unwrap(request.delete(`${SYSTEM_SERVICE}/system/menu/del/${menuId}`));
}

/** 菜单下拉树（父节点选择用） */
export function treeSelect(params: { menuName?: string; status?: string } = {}): Promise<MenuTreeSelectNode[]> {
  return unwrap<MenuTreeSelectNode[]>(request.post(`${SYSTEM_SERVICE}/system/menu/treeSelect`, params));
}
