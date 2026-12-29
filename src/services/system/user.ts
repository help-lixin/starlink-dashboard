/**
 * system-service 用户管理。
 * @contract 旧版 src/api/users.ts 的用户 CRUD 部分（URL/方法/参数逐字节一致）。
 */
import { request, unwrap, parsePositiveInt, SYSTEM_SERVICE } from '@/utils/request';
import type { PageResult, RoleOption, SysUser, UserDetail, UserQuery } from '../typings';

/** 查询用户列表（POST json body） */
export function listUser(query: UserQuery): Promise<PageResult<SysUser>> {
  return unwrap<PageResult<SysUser>>(
    request.post(`${SYSTEM_SERVICE}/system/user/list`, query),
  );
}

/** 查询用户详细（信封 data：{user, roles, roleIds}） */
export function getUser(userId: number): Promise<UserDetail> {
  return unwrap<UserDetail>(
    request.get(`${SYSTEM_SERVICE}/system/user/info/${parsePositiveInt(userId)}`),
  );
}

/** 新增用户 */
export function addUser(data: Partial<SysUser>): Promise<unknown> {
  return unwrap(request.post(`${SYSTEM_SERVICE}/system/user/add`, data));
}

/** 修改用户 */
export function updateUser(data: Partial<SysUser>): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/user/edit`, data));
}

/** 删除用户 */
export function delUser(userId: number): Promise<unknown> {
  return unwrap(request.delete(`${SYSTEM_SERVICE}/system/user/del/${userId}`));
}

/** 用户状态修改 */
export function changeUserStatus(userId: number, status: string): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/user/changeStatus`, { userId, status }));
}

/** 用户密码重置 */
export function resetUserPwd(userId: number, password: string): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/user/resetPwd`, { userId, password }));
}

/** 角色下拉（新增/编辑用户时分配角色） */
export function getRoleOptions(): Promise<RoleOption[]> {
  return unwrap<RoleOption[]>(request.get(`${SYSTEM_SERVICE}/system/role/optionSelect`));
}
