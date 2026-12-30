/**
 * 字典常量（对齐旧版 utils/common.ts 的 statusDicts / sexDicts）。
 */
export interface DictItem {
  value: string;
  label: string;
}

/** 通用状态：0=正常 1=停用 */
export const STATUS_DICTS: DictItem[] = [
  { value: '0', label: '正常' },
  { value: '1', label: '停用' },
];

/** 性别：0=男 1=女 2=未知 */
export const SEX_DICTS: DictItem[] = [
  { value: '0', label: '男' },
  { value: '1', label: '女' },
  { value: '2', label: '未知' },
];

/** 菜单类型：M=目录 C=菜单 F=按钮 */
export const MENU_TYPE_DICTS: DictItem[] = [
  { value: 'M', label: '目录' },
  { value: 'C', label: '菜单' },
  { value: 'F', label: '按钮' },
];

/** 是否：0=是 1=否（isFrame/isCache/visible 等） */
export const YES_NO_DICTS: DictItem[] = [
  { value: '0', label: '是' },
  { value: '1', label: '否' },
];

/** 显示状态：0=显示 1=隐藏 */
export const VISIBLE_DICTS: DictItem[] = [
  { value: '0', label: '显示' },
  { value: '1', label: '隐藏' },
];

/**
 * 资料列表性别（astro-service，与 app 端 ProfileGender 一致）：0=其他 1=男 2=女。
 * 展示顺序固定 男/女/其它（产品要求 2026-12）；value 顺序不动，存库与 app 互认兼容。
 */
export const ASTRO_GENDER_DICTS: DictItem[] = [
  { value: '1', label: '男' },
  { value: '2', label: '女' },
  { value: '0', label: '其它' },
];

/** 权限码（与后端菜单 perms 字段一致，为 URL 路径形式） */
export const PERMS = {
  user: {
    add: '/system/user/add',
    edit: '/system/user/edit',
    del: '/system/user/del/*',
    resetPwd: '/system/user/resetPwd',
  },
  role: {
    add: '/system/role/add',
    edit: '/system/role/edit',
    del: '/system/role/del/*',
  },
  menu: {
    add: '/system/menu/add',
    edit: '/system/menu/edit',
    del: '/system/menu/del/*',
  },
  astroProfile: {
    list: '/astro/profile/list',
    add: '/astro/profile/add',
    edit: '/astro/profile/update',
    del: '/astro/profile/delete/*',
    folderSave: '/astro/profile/folder/save',
    folderDel: '/astro/profile/folder/delete/*',
  },
} as const;
