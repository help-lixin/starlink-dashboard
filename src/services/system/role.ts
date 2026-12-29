/**
 * system-service 角色管理。
 * @contract 旧版 src/api/roles.ts（URL/方法/参数逐字节一致）。
 */
import { request, unwrap, parsePositiveInt, SYSTEM_SERVICE } from '@/utils/request';
import type { PageResult, RoleMenuTreeSelect, RoleQuery, SysRole } from '../typings';

/** 查询角色列表（POST json body） */
export function listRole(query: RoleQuery): Promise<PageResult<SysRole>> {
  return unwrap<PageResult<SysRole>>(request.post(`${SYSTEM_SERVICE}/system/role/list`, query));
}

/** 新增角色 */
export function addRole(data: Partial<SysRole>): Promise<unknown> {
  return unwrap(request.post(`${SYSTEM_SERVICE}/system/role/add`, data));
}

/** 修改角色 */
export function updateRole(data: Partial<SysRole>): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/role/edit`, data));
}

/** 删除角色 */
export function delRole(roleId: number): Promise<unknown> {
  return unwrap(request.delete(`${SYSTEM_SERVICE}/system/role/del/${roleId}`));
}

/** 查询角色详细 */
export function getRole(roleId: number): Promise<SysRole> {
  return unwrap<SysRole>(request.get(`${SYSTEM_SERVICE}/system/role/info/${parsePositiveInt(roleId)}`));
}

/** 根据角色 ID 查询菜单下拉树结构（角色授权用） */
export function roleMenuTreeSelect(roleId: number): Promise<RoleMenuTreeSelect> {
  return unwrap<RoleMenuTreeSelect>(
    request.get(`${SYSTEM_SERVICE}/system/menu/roleMenuTreeSelect/${parsePositiveInt(roleId)}`),
  );
}

/** 角色状态修改 */
export function changeRoleStatus(roleId: number, status: string): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/role/changeStatus`, { roleId, status }));
}
