import { describe, expect, it } from 'vitest';
import { handleTree, toTree } from './tree';

describe('handleTree', () => {
  it('按 parentId 组装两级树', () => {
    const flat = [
      { menuId: 1, parentId: 0, menuName: '系统管理' },
      { menuId: 2, parentId: 1, menuName: '用户管理' },
      { menuId: 3, parentId: 1, menuName: '角色管理' },
    ];
    const tree = handleTree(flat, 'menuId');
    expect(tree).toHaveLength(1);
    expect(tree[0].children).toHaveLength(2);
    expect(tree[0].children?.[0].menuName).toBe('用户管理');
  });

  it('孤儿节点（parentId 不存在）作为根', () => {
    const flat = [
      { menuId: 1, parentId: 0, menuName: 'A' },
      { menuId: 2, parentId: 99, menuName: 'B' },
    ];
    const tree = handleTree(flat, 'menuId');
    expect(tree.map((t) => t.menuName).sort()).toEqual(['A', 'B']);
  });

  it('空数组返回空树', () => {
    expect(handleTree([], 'menuId')).toEqual([]);
  });

  it('纯函数：不修改入参', () => {
    const flat = [
      { menuId: 1, parentId: 0, menuName: 'A', children: [] as unknown[] },
    ];
    const snapshot = JSON.parse(JSON.stringify(flat));
    handleTree(flat, 'menuId');
    expect(flat).toEqual(snapshot);
  });
});

describe('toTree', () => {
  it('以 rootValue 作为虚拟根构建下拉树', () => {
    const flat = [
      { menuId: 1, parentId: 0, menuName: '系统管理' },
      { menuId: 2, parentId: 1, menuName: '用户管理' },
    ];
    const tree = toTree(flat, 0);
    expect(tree).toHaveLength(1);
    expect(tree[0].value).toBe(1);
    expect(tree[0].children?.[0].value).toBe(2);
  });

  it('无子节点时不带 children 字段', () => {
    const tree = toTree([{ menuId: 1, parentId: 0, menuName: 'A' }], 0);
    expect(tree[0].children).toBeUndefined();
  });
});
