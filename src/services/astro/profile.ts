/**
 * astro-service 资料列表管理（档案管理页）。
 *
 * 契约见 astro-parent `ProfileController`（/astro/profile/**）：
 - list   GET    /astro/profile/list               活文件夹 + 活资料（不含墓碑）
 - add    POST   /astro/profile/add                id 服务端生成
 - update PUT    /astro/profile/update             全字段覆盖，支持移动文件夹
 - delete DELETE /astro/profile/delete/{id}        墓碑化，幂等
 - folder save   POST /astro/profile/folder/save   id 空新建 / 非空重命名
 - folder del    DELETE /astro/profile/folder/delete/{id}  级联墓碑化其下资料
 *
 * 业务码与 app 云同步端点一致：4001 文件夹重名 / 4002 孤儿引用 / 404 不存在。
 */
import { ASTRO_SERVICE, request, unwrap } from '@/utils/request';
import type {
  AstroFolderSaveRequest,
  AstroProfileDocument,
  AstroProfileFolder,
  AstroProfileList,
  AstroProfileSaveRequest,
} from '../typings';

/** 管理列表：当前登录人的活文件夹 + 活资料（不含墓碑） */
export function listProfiles(): Promise<AstroProfileList> {
  return unwrap<AstroProfileList>(
    request.get(`${ASTRO_SERVICE}/astro/profile/list`),
  );
}

/** 新增资料（id 服务端生成；重名/孤儿等业务码由 unwrap 统一提示） */
export function addProfile(
  data: AstroProfileSaveRequest,
): Promise<AstroProfileDocument> {
  return unwrap<AstroProfileDocument>(
    request.post(`${ASTRO_SERVICE}/astro/profile/add`, data),
  );
}

/** 编辑资料（全字段覆盖，含移动文件夹） */
export function updateProfile(
  data: AstroProfileSaveRequest,
): Promise<AstroProfileDocument> {
  return unwrap<AstroProfileDocument>(
    request.put(`${ASTRO_SERVICE}/astro/profile/update`, data),
  );
}

/** 删除资料（墓碑化，幂等；app 端下次同步本地删除） */
export function delProfile(id: string): Promise<unknown> {
  return unwrap(
    request.delete(`${ASTRO_SERVICE}/astro/profile/delete/${encodeURIComponent(id)}`),
  );
}

/** 资料夹保存（id 空=新建 / 非空=重命名；重名返回 4001 由 unwrap 提示） */
export function saveFolder(
  data: AstroFolderSaveRequest,
): Promise<AstroProfileFolder> {
  return unwrap<AstroProfileFolder>(
    request.post(`${ASTRO_SERVICE}/astro/profile/folder/save`, data),
  );
}

/** 删除资料夹（级联墓碑化其下全部资料，幂等） */
export function delFolder(id: string): Promise<unknown> {
  return unwrap(
    request.delete(
      `${ASTRO_SERVICE}/astro/profile/folder/delete/${encodeURIComponent(id)}`,
    ),
  );
}
