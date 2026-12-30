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

/** 用户列表分页结果（信封 data 结构：records + total） */
export interface PageResult<T> {
  records: T[];
  total: number;
}

/** 用户详情（/system/user/info/{id} 信封 data 结构） */
export interface UserDetail {
  user: SysUser;
  roles: RoleOption[];
  roleIds: number[];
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
  roleKey?: string;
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

/** 当前登录用户个人信息（/system/user/getProfile）
 * 实测仅返回 {userName, avatar}；postGroup/roleGroup 保留为可选（后端可能扩展） */
export interface Profile {
  userName: string;
  avatar?: string;
  postGroup?: string;
  roleGroup?: string;
}

/** 下拉选项（optionSelects 系列接口） */
export interface OptionItem {
  value: string;
  label: string;
}

// ===========================================================================
// astro-service 资料列表（档案管理页，契约见 astro-parent ProfileController）
// ===========================================================================

/** 资料文件夹（t_profile_folder） */
export interface AstroProfileFolder {
  id: string;
  name: string;
  createdAtMillis?: number;
  updatedAtMillis?: number;
  /** 仅快照行携带墓碑标记；管理列表接口只返回活行 */
  deleted?: boolean;
  deletedAtMillis?: number | null;
}

/** 资料（t_profile_document，盘主档案） */
export interface AstroProfileDocument {
  id: string;
  /** 所属文件夹；null = 根目录散落资料 */
  folderId?: string | null;
  name: string;
  /** 0 其他 / 1 男 / 2 女（与 app 端 ProfileGender.index 一致） */
  gender: number;
  /** 出生时刻 epoch 毫秒（与 app 端同语义：本地墙钟按 UTC+8 解释） */
  birthMillis: number;
  /** 时区标签，如 `UTC +8`（与 app 端 GmtOffsetCatalog 标签风格一致） */
  gmtLabel: string;
  isDst: boolean;
  place: string;
  /** 经度度分标签，如 `112°E33'` */
  lonLabel: string;
  /** 纬度度分标签，如 `27°N59'` */
  latLabel: string;
  createdAtMillis?: number;
  updatedAtMillis?: number;
  /** 仅快照行携带墓碑标记；管理列表接口只返回活行 */
  deleted?: boolean;
  deletedAtMillis?: number | null;
}

/** /astro/profile/list 响应：活文件夹 + 活资料（不含墓碑）+ 地图选点 key */
export interface AstroProfileList {
  folders: AstroProfileFolder[];
  documents: AstroProfileDocument[];
  /** 腾讯位置服务 Web 端 key（application.yml: map.tencent.web-key；未配置时缺省） */
  mapKey?: string;
}

/** 资料新增/编辑请求（add 不带 id；update 必带 id） */
export interface AstroProfileSaveRequest {
  id?: string;
  folderId?: string | null;
  name: string;
  gender: number;
  birthMillis: number;
  gmtLabel: string;
  isDst: boolean;
  place: string;
  lonLabel: string;
  latLabel: string;
}

/** 资料夹保存请求（id 空=新建，非空=重命名） */
export interface AstroFolderSaveRequest {
  id?: string;
  name: string;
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
