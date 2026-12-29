# Starlink Dashboard

管理控制台。技术底座与 [starlink-claw/apps/webui](../starlink-claw/apps/webui) 架构对齐：

- **框架**：UmiJS Max 4（utoopack 构建）+ React 19
- **UI**：Ant Design 6 + ProComponents 3（ProLayout / ProTable / ProForm）
- **状态**：Umi initialState + TanStack Query
- **样式**：Tailwind CSS v4 + antd-style
- **规范**：Biome（lint/format）+ TypeScript strict（禁 `@ts-nocheck`）
- **测试**：Vitest（L1 单测）+ Playwright（L3 E2E，远程/CI 执行）

## 快速开始

```bash
npm install
npm run dev          # http://localhost:8000（UMI_ENV=dev，MOCK=none，代理直连真实后端）
npm run start:mock   # 走 Umi mock（离线开发，admin/123456 + 任意验证码）
```

## 常用命令

| 命令                 | 说明                                                      |
| -------------------- | --------------------------------------------------------- |
| `npm run dev`        | 开发（真实后端，proxy 见 `config/proxy.ts`）              |
| `npm run start:mock` | 开发（mock 数据，无需后端）                               |
| `npm run build`      | 构建生产产物到 `dist/`                                    |
| `npm run lint`       | biome lint + tsc --noEmit（提交门禁同款）                 |
| `npm run test`       | Vitest 单测（L1）                                         |
| `npm run e2e`        | Playwright E2E（需 chromium，mac12 不支持，远程/CI 执行） |
| `npm run preview`    | 预览构建产物                                              |

## 目录结构

```
config/
  config.ts        # Umi 配置（locale/antd/access/reactQuery/tailwind）
  routes.ts        # 路由（路径与旧版 Vue 逐字一致）
  proxy.ts         # 开发代理（/api → 120.53.234.50:5000；/passport 同）
  defaultSettings.ts
src/
  app.tsx          # 运行时：render/patchClientRoutes 路由裁剪、getInitialState、layout
  access.ts        # 权限（access.hasPerm(code)，等价旧版 v-hasPerms）
  pages/           # 页面：user/login、Welcome、About、system/{user,role,menu}
  services/        # API 层（auth / system/{user,role,menu} / typings）
  utils/
    request.ts     # axios 封装：token 注入、401 单飞刷新重放、unwrap 信封
    singleFlight.ts    # 单飞（并发去重）
    authInterceptor.ts # 401 处理逻辑（纯函数，单测覆盖）
    pruneRoutes.ts     # 动态路由裁剪（纯函数，单测覆盖）
    tree.ts            # handleTree / toTree
  constants/dicts.ts   # 字典与权限码
  locales/zh-CN/       # 仅中文（按决策，其它语言包未迁移）
mock/route.ts      # T1 离线联调 mock（信封结构与后端一致）
e2e/               # Playwright 用例
docs/
  api-contract.md  # 新旧 API 契约勾稽表
  infra-notes.md   # 服务器/网络/部署事实（实测结论）
deploy.sh          # 部署脚本（备份 + 覆盖 nginx 目录）
```

## 认证与权限

1. **双轨鉴权**（与旧版完全一致）：
   - 网关 API：`Authorization: {tokenType} {accessToken}`，token 存 `localStorage._token`（同 key 同结构，旧版登录态无缝保留）；
   - passport：Cookie 会话（`JSESSIONID`，host-only），验证码/登录绑定 Cookie。
2. **401 处理**：单飞刷新 `/passport/refresh/token` → 重放原请求；失败 → 清凭据跳 `/login?redirect=...`。
3. **动态路由裁剪**：`/getRouters` 返回的授权列表与静态 `/system/**` 路由求交集，未授权路由运行时移除（等价旧版 `removeRoute`）。
4. **按钮权限**：`<Access accessible={access.hasPerm('/system/user/edit')}>`，权限码为 URL 路径形式。

## 范围说明（相对旧版）

| 已迁移   | 说明                             |
| -------- | -------------------------------- |
| 用户管理 | 完整（查询/CRUD/启停/重置密码）  |
| 角色管理 | 完整（含菜单权限树、父子联动）   |
| 菜单管理 | 完整（树形表格、M/C/F 类型联动） |

| 未迁移                        | 原因                                                 |
| ----------------------------- | ---------------------------------------------------- |
| 消息中心 SystemMsg            | 决策：旧版为写死 mock，不需要                        |
| envs / groups（环境、环境组） | 决策：旧版只有 API 无页面                            |
| 插件定义 / 插件实例           | 决策：不做                                           |
| 首页图表（bar/line/pie）      | 旧版首页图表代码已全部注释、组件已删除，实际为空白页 |
| i18n 多语言                   | 决策：仅 zh-CN                                       |
| 旧版 `/system/env             | group` 菜单项                                        | 需在菜单管理中清理（后端若仍返回会导致侧边栏空链接） |

## 部署

```bash
# 服务器（/opt/starlink-dashboard）
source ~/.nvm/nvm.sh && git fetch origin rebuild/webui-arch && git checkout FETCH_HEAD
npm ci && npm run build
sudo bash deploy.sh    # 自动备份旧产物 → 覆盖 /usr/share/nginx/html
```

详见 [docs/infra-notes.md](docs/infra-notes.md)。

## 仓库分支

| 分支                   | 说明                                 |
| ---------------------- | ------------------------------------ |
| `astro`                | 旧 Vue 3 版本 = 线上版本（回滚基线） |
| tag `legacy-vue-final` | 旧版最后一个提交                     |
| `rebuild/webui-arch`   | 本次重构分支                         |
