import { describe, expect, it } from 'vitest';
import access from './access';

describe('access', () => {
  it('canAdmin: 拥有 admin 权限码时为 true', () => {
    const result = access({ perms: new Set(['admin', 'system:user:list']) });
    expect(result.canAdmin).toBe(true);
  });

  it('canAdmin: 拥有通配权限码时为 true', () => {
    expect(access({ perms: new Set(['*:*:*']) }).canAdmin).toBe(true);
    expect(access({ perms: new Set(['*']) }).canAdmin).toBe(true);
  });

  it('canAdmin: 普通权限时为 false', () => {
    const result = access({ perms: new Set(['system:user:list']) });
    expect(result.canAdmin).toBe(false);
  });

  it('hasPerm: 权限码命中', () => {
    const result = access({
      perms: new Set(['system:user:add', 'system:role:edit']),
    });
    expect(result.hasPerm('system:user:add')).toBe(true);
    expect(result.hasPerm('system:user:remove')).toBe(false);
  });

  it('initialState 为空时全部拒绝', () => {
    const result = access(undefined);
    expect(result.canAdmin).toBe(false);
    expect(result.hasPerm('system:user:list')).toBe(false);
  });
});
