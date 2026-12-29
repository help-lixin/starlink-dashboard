/**
 * system-service 插件定义 / 插件实例。
 * @contract 旧版 src/api/pluginDefinition.ts + pluginInstance.ts + common-api.ts
 * （URL/方法/参数逐字节一致；envs/groups 相关接口按决策不做迁移）。
 */
import { request, unwrap, parsePositiveInt, SYSTEM_SERVICE } from '@/utils/request';
import type {
  OptionItem,
  PluginDefinition,
  PluginDefinitionQuery,
  PluginInstance,
  PluginInstanceQuery,
} from './typings';

// ---------------------------------------------------------------------------
// 插件定义
// ---------------------------------------------------------------------------

/** 插件定义列表（GET + query params） */
export function listPluginDefinition(query: PluginDefinitionQuery): Promise<{ rows: PluginDefinition[]; total: number }> {
  return unwrap(request.get(`${SYSTEM_SERVICE}/system/plugin/definition/list`, { params: query }));
}

/** 插件定义详情 */
export function getPluginDefinition(id: number): Promise<PluginDefinition> {
  return unwrap<PluginDefinition>(
    request.get(`${SYSTEM_SERVICE}/system/plugin/definition/info/${parsePositiveInt(id)}`),
  );
}

/** 插件定义状态修改（路径参数版） */
export function changePluginDefinitionStatus(id: number, status: string): Promise<unknown> {
  return unwrap(
    request.put(`${SYSTEM_SERVICE}/system/plugin/definition/changeStatus/${parsePositiveInt(id)}/${status}`),
  );
}

/** 新增插件定义 */
export function addPluginDefinition(data: Partial<PluginDefinition>): Promise<unknown> {
  return unwrap(request.post(`${SYSTEM_SERVICE}/system/plugin/definition/add`, data));
}

/** 修改插件定义 */
export function updatePluginDefinition(data: Partial<PluginDefinition>): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/plugin/definition/edit`, data));
}

/** 根据插件 code 获取插件元数据（动态表单 schema） */
export function getPluginMeta(pluginCode: string): Promise<PluginDefinition> {
  return unwrap<PluginDefinition>(
    request.get(`${SYSTEM_SERVICE}/system/plugin/definition/meta/${encodeURIComponent(pluginCode)}`),
  );
}

/** 删除插件定义 */
export function delPluginDefinition(id: number): Promise<unknown> {
  return unwrap(request.delete(`${SYSTEM_SERVICE}/system/plugin/definition/del/${parsePositiveInt(id)}`));
}

/** 插件下拉列表（旧 common-api.pluginOptionSelect） */
export function pluginOptionSelect(): Promise<OptionItem[]> {
  return unwrap<OptionItem[]>(request.get(`${SYSTEM_SERVICE}/system/plugin/definition/optionSelects`));
}

// ---------------------------------------------------------------------------
// 插件实例
// ---------------------------------------------------------------------------

/** 插件实例列表（GET + query params） */
export function listPluginInstance(query: PluginInstanceQuery): Promise<{ rows: PluginInstance[]; total: number }> {
  return unwrap(request.get(`${SYSTEM_SERVICE}/system/plugin/instance/list`, { params: query }));
}

/** 插件实例详情 */
export function getPluginInstance(id: number): Promise<PluginInstance> {
  return unwrap<PluginInstance>(
    request.get(`${SYSTEM_SERVICE}/system/plugin/instance/info/${parsePositiveInt(id)}`),
  );
}

/** 插件实例状态修改（路径参数版） */
export function changePluginInstanceStatus(id: number, status: string): Promise<unknown> {
  return unwrap(
    request.put(`${SYSTEM_SERVICE}/system/plugin/instance/changeStatus/${parsePositiveInt(id)}/${status}`),
  );
}

/** 新增插件实例 */
export function addPluginInstance(data: Partial<PluginInstance>): Promise<unknown> {
  return unwrap(request.post(`${SYSTEM_SERVICE}/system/plugin/instance/add`, data));
}

/** 修改插件实例 */
export function updatePluginInstance(data: Partial<PluginInstance>): Promise<unknown> {
  return unwrap(request.put(`${SYSTEM_SERVICE}/system/plugin/instance/edit`, data));
}

/**
 * 插件编码校验 + 实例下拉二合一接口
 * （旧版 checkPluginCode 与 pluginInstanceOptionSelect 为同一 URL，合并为一个 service）
 */
export function pluginInstanceOptionSelect(pluginCode: string): Promise<OptionItem[]> {
  return unwrap<OptionItem[]>(
    request.get(`${SYSTEM_SERVICE}/system/plugin/instance/optionSelects/${encodeURIComponent(pluginCode)}`),
  );
}
