# API 契约勾稽表（旧 Vue 版 → 新 UmiJS/React 版）

> 依据：tag `legacy-vue-final` 的 `src/api/*.ts` ↔ 新版 `src/services/**`。
> 验收标准：URL、HTTP 方法、参数位置（query/body/path）、Content-Type 逐字节一致。
> 服务前缀：`SYSTEM_SERVICE = /api/system-service`、`PASSPORT_SERVICE = /passport`（dev 经 umi proxy、prod 经 nginx，路径两端一致）。

## 认证 / passport（src/services/auth.ts）

| #   | 旧 API           | 请求                                                                                                  | 新 service                                            | 状态 |
| --- | ---------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---- |
| 1   | `captcha()`      | GET `/passport/captcha`（Cookie 会话；`<img>` 直连 + 时间戳）                                         | `captchaUrl()`                                        | ✓    |
| 2   | `login(data)`    | POST `/passport/login`，参数在 **query string**，Content-Type: x-www-form-urlencoded，withCredentials | `login()`                                             | ✓    |
| 3   | `logout()`       | GET `/passport/logout`（失败静默）                                                                    | `logout()`                                            | ✓    |
| 4   | `refreshToken()` | GET `/passport/refresh/token?refresh_token=xxx`（单飞）                                               | request 拦截器 `refreshOnce()` + `refreshTokenOnce()` | ✓    |
| 5   | `authorize(url)` | GET `/passport{pathname}{search}`                                                                     | `authorize()`                                         | ✓    |
| 6   | `getProfile()`   | GET `/api/system-service/system/user/getProfile`                                                      | `getProfile()`                                        | ✓    |

## 用户管理（src/services/system/user.ts）

| #   | 旧 API                            | 请求                                              | 状态 |
| --- | --------------------------------- | ------------------------------------------------- | ---- |
| 1   | `listUser(query)`                 | POST `/system/user/list`（json body，RuoYi 分页） | ✓    |
| 2   | `getUser(userId)`                 | GET `/system/user/info/{userId}`                  | ✓    |
| 3   | `addUser(data)`                   | POST `/system/user/add`                           | ✓    |
| 4   | `updateUser(data)`                | PUT `/system/user/edit`                           | ✓    |
| 5   | `delUser(userId)`                 | DELETE `/system/user/del/{userId}`                | ✓    |
| 6   | `changeUserStatus(userId,status)` | PUT `/system/user/changeStatus`                   | ✓    |
| 7   | `resetUserPwd(userId,password)`   | PUT `/system/user/resetPwd`                       | ✓    |

## 角色管理（src/services/system/role.ts）

| #   | 旧 API                            | 请求                                           | 状态                 |
| --- | --------------------------------- | ---------------------------------------------- | -------------------- |
| 1   | `getRoles()`                      | GET `/system/role/optionSelect`                | ✓ `getRoleOptions()` |
| 2   | `listRole(query)`                 | POST `/system/role/list`                       | ✓                    |
| 3   | `addRole(data)`                   | POST `/system/role/add`                        | ✓                    |
| 4   | `updateRole(data)`                | PUT `/system/role/edit`                        | ✓                    |
| 5   | `delRole(roleId)`                 | DELETE `/system/role/del/{roleId}`             | ✓                    |
| 6   | `getRole(roleId)`                 | GET `/system/role/info/{roleId}`               | ✓                    |
| 7   | `roleMenuTreeSelect(roleId)`      | GET `/system/menu/roleMenuTreeSelect/{roleId}` | ✓                    |
| 8   | `changeRoleStatus(roleId,status)` | PUT `/system/role/changeStatus`                | ✓                    |

## 菜单管理（src/services/system/menu.ts）

| #   | 旧 API                  | 请求                               | 状态 |
| --- | ----------------------- | ---------------------------------- | ---- |
| 1   | `getMenuTree()`         | GET `/system/menu/menuTree`        | ✓    |
| 2   | `queryMenuList(params)` | POST `/system/menu/list`           | ✓    |
| 3   | `addMenu(menu)`         | POST `/system/menu/add`            | ✓    |
| 4   | `updateMenu(menu)`      | PUT `/system/menu/edit`            | ✓    |
| 5   | `getMenu(menuId)`       | GET `/system/menu/{menuId}`        | ✓    |
| 6   | `delMenu(menuId)`       | DELETE `/system/menu/del/{menuId}` | ✓    |
| 7   | `treeSelect(params)`    | POST `/system/menu/treeSelect`     | ✓    |

## 权限 / 路由（src/services/auth.ts + app.tsx）

| #   | 旧 API         | 请求                                              | 新实现                                         | 状态 |
| --- | -------------- | ------------------------------------------------- | ---------------------------------------------- | ---- |
| 1   | `getPerms()`   | GET `/system/menu/perms`（withCredentials，单飞） | `getPerms()`                                   | ✓    |
| 2   | `getRouters()` | GET `/getRouters`（单飞）                         | `getRouters()`（render 期单飞由 umi 首屏保证） | ✓    |

## 插件定义（src/services/plugin.ts）

| #   | 旧 API                       | 请求                                                       | 状态                      |
| --- | ---------------------------- | ---------------------------------------------------------- | ------------------------- |
| 1   | `list(queryParams)`          | GET `/system/plugin/definition/list`（query params）       | ✓                         |
| 2   | `get(envId)`                 | GET `/system/plugin/definition/info/{id}`                  | ✓                         |
| 3   | `changeStatus(id,status)`    | PUT `/system/plugin/definition/changeStatus/{id}/{status}` | ✓                         |
| 4   | `update(params)`             | PUT `/system/plugin/definition/edit`                       | ✓                         |
| 5   | `add(data)`                  | POST `/system/plugin/definition/add`                       | ✓                         |
| 6   | `getPluginMeta(pluginCode)`  | GET `/system/plugin/definition/meta/{pluginCode}`          | ✓                         |
| 7   | `removePluginDefinition(id)` | DELETE `/system/plugin/definition/del/{id}`                | ✓ `delPluginDefinition()` |
| 8   | `pluginOptionSelect()`       | GET `/system/plugin/definition/optionSelects`              | ✓                         |

## 插件实例（src/services/plugin.ts）

| #   | 旧 API                                                 | 请求                                                                         | 状态   |
| --- | ------------------------------------------------------ | ---------------------------------------------------------------------------- | ------ |
| 1   | `list(queryParams)`                                    | GET `/system/plugin/instance/list`（query params）                           | ✓      |
| 2   | `get(envId)`                                           | GET `/system/plugin/instance/info/{id}`                                      | ✓      |
| 3   | `changeStatus(id,status)`                              | PUT `/system/plugin/instance/changeStatus/{id}/{status}`                     | ✓      |
| 4   | `update(params)`                                       | PUT `/system/plugin/instance/edit`                                           | ✓      |
| 5   | `add(data)`                                            | POST `/system/plugin/instance/add`                                           | ✓      |
| 6   | `checkPluginCode` / `pluginInstanceOptionSelect`       | GET `/system/plugin/instance/optionSelects/{pluginCode}`（两处同 URL，合并） | ✓      |
| 7   | `pluginInstanceOptionSelect(pluginCode)`（common-api） | 同上                                                                         | ✓ 合并 |

## 按决策不迁移

| 旧 API                                                         | 原因                             |
| -------------------------------------------------------------- | -------------------------------- |
| `src/api/envs.ts` 全部                                         | 决策 #3：无页面不迁移            |
| `src/api/groups.ts` 全部                                       | 决策 #3：无页面不迁移            |
| `src/api/common-api.ts` 中 envOptionSelect / groupOptionSelect | 已被旧版注释掉，且属 envs/groups |

## 鉴权协议（双轨，保持不变）

1. **system-service（网关）**：`Authorization: {tokenType} {accessToken}` 请求头；401 → 单飞刷新 `/passport/refresh/token` → 重放原请求；刷新失败 → 清 `_token` + 跳 `/login?redirect=...`。
2. **passport**：Cookie 会话（JSESSIONID，host-only），全部请求 `withCredentials: true`；验证码/登录态绑定 Cookie。
3. token 持久化：`localStorage._token`（JSON：accessToken/tokenType/expiresIn/refreshToken/jti），**与旧版同 key 同结构，切换新版后用户登录态无缝保留**。
