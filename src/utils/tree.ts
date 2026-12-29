/**
 * 树结构工具（对齐旧版 utils/common.ts 的 handleTree / toTree）。
 */

type AnyNode = Record<string, unknown> & { children?: AnyNode[] };

/** 打平成树：按 idKey/parentIdKey 组装（旧版 handleTree） */
export function handleTree<T extends Record<string, unknown>>(
  data: readonly T[],
  idKey = 'id',
  parentIdKey = 'parentId',
  childrenKey = 'children',
): (T & { children?: T[] })[] {
  const nodes = new Map<unknown, AnyNode>();
  for (const item of data) {
    nodes.set(item[idKey], { ...item } as AnyNode);
  }
  const roots: AnyNode[] = [];
  for (const node of nodes.values()) {
    const parentId = node[parentIdKey];
    const parent = parentId != null ? nodes.get(parentId) : undefined;
    if (parent) {
      parent[childrenKey] = [
        ...((parent[childrenKey] as AnyNode[] | undefined) ?? []),
        node,
      ];
    } else {
      roots.push(node);
    }
  }
  // 收尾：叶子不挂空 children 键。rc-table 判定叶子用 `record.children` 的
  // truthy（BodyRow#hasNestChildren），空数组也渲染出可点展开图标且展开为空；
  // 后端平铺行（如 /system/menu/list）常自带空 children:[]，拷贝时被一并带入。
  for (const node of nodes.values()) {
    const children = node[childrenKey];
    if (Array.isArray(children) && children.length === 0) {
      delete node[childrenKey];
    }
  }
  return roots as unknown as (T & { children?: T[] })[];
}

/** 菜单列表 → 下拉树（旧版 toTree：rootValue 作为虚拟根） */
export interface TreeSelectNode {
  value: number;
  label: string;
  children?: TreeSelectNode[];
}

export function toTree<
  T extends { menuId: number; parentId: number; menuName: string },
>(
  data: readonly T[],
  rootValue: number,
  labelKey: keyof T = 'menuName',
): TreeSelectNode[] {
  const build = (parentId: number): TreeSelectNode[] =>
    data
      .filter((item) => Number(item.parentId) === Number(parentId))
      .map((item) => {
        const children = build(Number(item.menuId));
        return {
          value: Number(item.menuId),
          label: String(item[labelKey]),
          ...(children.length > 0 ? { children } : {}),
        };
      });
  return build(rootValue);
}
