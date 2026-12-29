/**
 * 与后端(system-service / passport)交互的实体与信封类型。
 * 字段与旧版 Vue 项目的实际接口返回对齐（见 docs/api-contract.md 勾稽表）。
 */
import type { ApiEnvelope } from '@/utils/request';

/** 角色下拉项（/system/role/optionSelect） */
export interface RoleOption {
  roleId: number;
  roleName: string;
}

/** 用户实体 */
export interface SysUser {
  userId: number;
  userName: string;
  nickName: string;
  phonenumber?: string;
  email?: string;
  /** 0=男 1=女 2=未知 */
  sex?: string;
  /** 0=正常 1=停用 */
  status: string;
  createTime?: string;
  remark?: string;
  roleIds?: number[];
  password?: string;
}

/** 通用分页查询参数（RuoYi 风格） */
export interface PageQuery {
  pageNum?: number;
  pageSize?: number;
  params?: Record<string, string | undefined>;
}

/** 用户列表查询 */
export interface UserQuery extends PageQuery {
  userName?: string;
  phonenumber?: string;
  status?: string;
}

/** 用户列表分页结果 */
export interface PageResult<T> {
  total: number;
  rows: T[];
}

/** 角色实体 */
export interface SysRole {
  roleId: number;
  roleName: string;
  roleKey?: string;
  roleSort?: number;
  /** 0=正常 1=停用 */
  status: string;
  remark?: string;
  createTime?: string;
  menuIds?: number[];
}

/** 角色列表查询 */
export interface RoleQuery extends PageQuery {
  roleName?: string;
  status?: string;
}

/** 菜单实体（列表接口返回的树节点） */
export interface SysMenuItem {
  menuId: number;
  menuName: string;
  parentName?: string;
  parentId: number;
  orderNum: number;
  path?: string;
  component?: string;
  query?: string;
  isFrame?: string;
  isCache?: string;
  /** M=目录 C=菜单 F=按钮 */
  menuType: string;
  visible?: string;
  status?: string;
  perms?: string;
  icon?: string;
  children?: SysMenuItem[];
}

/** 菜单树（侧边栏数据源 /system/menu/menuTree） */
export interface MenuNode {
  menuId: string;
  parentId: string;
  menuName: string;
  component: string;
  orderNum: number;
  icon?: string;
  children?: MenuNode[];
}

/** 菜单新增/修改请求 */
export interface MenuRequest {
  menuId?: number;
  perms?: string;
  parentId: number;
  menuName: string;
  icon?: string;
  menuType: string;
  orderNum: number;
  isFrame?: string;
  isCache?: string;
  visible?: string;
  status?: string;
}

/** 菜单下拉树（roleMenuTreeSelect / treeSelect） */
export interface MenuTreeSelectNode {
  id: number;
  label: string;
  children?: MenuTreeSelectNode[];
}

/** /system/menu/roleMenuTreeSelect/{roleId} 返回 */
export interface RoleMenuTreeSelect {
  menus: MenuTreeSelectNode[];
  checkedKeys: number[];
}

/** /getRouters 返回的授权路由项 */
export interface RouteInfo {
  component: string;
  menuName: string;
  path: string;
}

/** 当前登录用户个人信息（/system/user/getProfile） */
export interface Profile {
  postGroup: string;
  userName: string;
  roleGroup: string;
  avatar: string;
}

/** 插件定义实体 */
export interface PluginDefinition {
  id: number;
  pluginCode: string;
  pluginName: string;
  /** 插件元数据(JSON schema 字符串)，驱动动态表单 */
  pluginMeta?: string;
  /** 0=正常 1=停用 */
  status: string;
  remark?: string;
  createTime?: string;
}

/** 插件定义查询 */
export interface PluginDefinitionQuery extends PageQuery {
  pluginName?: string;
  pluginCode?: string;
  status?: string;
}

/** 插件实例实体 */
export interface PluginInstance {
  id: number;
  pluginCode: string;
  instanceName?: string;
  instanceCode?: string;
  /** 实例配置(JSON)，结构由插件定义的 meta schema 约定 */
  config?: string;
  /** 0=正常 1=停用 */
  status: string;
  remark?: string;
  createTime?: string;
}

/** 插件实例查询 */
export interface PluginInstanceQuery extends PageQuery {
  pluginCode?: string;
  instanceName?: string;
  status?: string;
}

/** 下拉选项（optionSelects 系列接口） */
export interface OptionItem {
  value: string;
  label: string;
}

/** passport login/captcha 响应（登录成功时 data 为 token） */
export type LoginResponse = ApiEnvelope<{ token?: AuthTokenLike }>;
interface AuthTokenLike {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
  jti: string;
}
