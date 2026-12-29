/**
 * menuTree(后端) → ProLayout 菜单数据（纯函数）。
 *
 * 从 app.tsx 抽出的原因：
 * 1. app.tsx 的导出项是 Umi 运行时配置注册表，多余导出会导致生产构建
 *    "register failed, invalid key xxx" 而白屏（实际事故）；
 * 2. 单测需要直接导入本函数。
 *
 * 真实后端 component 形如 'system/user/index'（无前导斜杠）或 null（目录节点）。
 * 必须补前导斜杠：否则子级会被 React Router 当作相对路径，
 * 拼在父级兜底路径下（如 /_1/system/role/index）→ 404。
 */
import type { MenuDataItem } from '@umijs/route-utils';

import { renderIcon } from '@/components/MenuIcon';
import type { MenuNode } from '@/services/typings';
import { toAuthorizedPath } from '@/utils/pruneRoutes';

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
