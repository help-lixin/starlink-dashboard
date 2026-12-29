/**
 * 权限定义（等价旧版 v-hasPerms 指令语义）。
 *
 * 用法：<Access accessible={access.hasPerm('system:user:add')}>…</Access>
 * hasPerm 即旧版 hasPerms：perms 集合包含权限码 → true。
 * canAdmin 为超管快捷标记（admin / 通配权限码）。
 *
 * @see https://umijs.org/docs/max/access
 */
export interface AccessResult {
  canAdmin: boolean;
  hasPerm: (code: string) => boolean;
}

export default function access(
  initialState: { perms?: ReadonlySet<string> } | undefined,
): AccessResult {
  const perms = initialState?.perms ?? new Set<string>();
  return {
    canAdmin: perms.has('admin') || perms.has('*:*:*') || perms.has('*'),
    hasPerm: (code: string) => perms.has(code),
  };
}
