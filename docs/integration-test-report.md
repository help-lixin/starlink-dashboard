# Starlink Dashboard 集成测试报告

**版本**：rebuild/webui-arch @ c6d1d88
**线上地址**：http://120.53.234.50:5000（新版 UmiJS/AntD Pro）
**测试日期**：2026-12-29
**测试账号**：admin（JWT token 直接注入 localStorage `_token`，不测登录功能）

---

## 一、测试方式（遵守约束：Playwright 只在本机执行）

| 项 | 说明 |
|---|---|
| 运行位置 | **全部在本机**（macOS 12，Google Chrome 150，`channel: chrome`） |
| 被测环境 | 本地 dev（proxy 直连真实后端）+ **线上生产**（发版后本机 Chrome 直连 120.53.234.50:5000） |
| 用例数 | 16 条（serial，真实 CRUD 用后即删，含兜底清理） |
| 单元测试 | Vitest 41 条（纯逻辑：单飞刷新/401 拦截/路由裁剪/树工具/权限） |

服务器上不安装、不运行任何 Playwright 组件。

## 二、测试期间发现并修复的 Bug（按影响排序）

| # | Bug | 根因 | 修复 |
|---|---|---|---|
| 1 | **编辑提交全部失效**，且抓包可见提交走了「新增」接口 | `userId/roleId/menuId` 不是 Form.Item 字段，`validateFields()` 永不返回 → 编辑分支判断恒 false → 全部误走新增；新增分支又缺必填 `userName` → 后端 400 | 三页统一改为 `editingId` 状态跟踪；user edit 补传 `userName` |
| 2 | **生产环境整站白屏**（0c85d68 版本） | `app.tsx` 多导出了 `toProLayoutMenus`，违反 Umi 运行时注册约定 → `register failed, invalid key` | 函数迁移至 `src/utils/menuData.ts` |
| 3 | **侧边菜单点击 → `/_1/system/role/index` 404** | 后端 menuTree 子菜单 component 无前导斜杠，被 React Router 当相对路径拼在父级兜底路径下 | `toProLayoutMenus` 统一 `toAuthorizedPath()` 规范化 |
| 4 | getRouters 失败 → 全部 /system 页面 404 | 新版失败时置空授权集全量裁剪；旧版语义是失败不裁剪 | 失败/空列表 → 不裁剪（降级保留） |
| 5 | 4xx 失败完全静默（弹窗卡死无提示，观感"点了没反应"） | 拦截器只对网络错误/5xx 提示 | 4xx 统一去重提示（含后端 msg） |
| 6 | 菜单页「展开/折叠」按钮无效 | `defaultExpandAllRows` 仅首渲染生效 + ProTable 状态变更重跑 request 导致 ref 时序错位 | 改为 `expandedRowKeys` 受控单数据源 + topKeys state |
| 7 | 菜单图标缺失（House/peoples/tree-table） | 后端 icon 为 element-plus 名，映射表未收录 | 补齐映射 |
| 8 | 「状态」列重复（开关列+标签列） | 迁移时照抄了旧版冗余设计 | 删除「状态标签」列 |
| 9 | 操作栏三个链接挤在一起（用户反馈"丑"） | 无分隔排版 | `Space + Divider` 分隔、删除红色、宽度固定 |

## 三、最终测试结果（本机 Chrome × 线上生产，全部通过）

| # | 用例 | 结果 |
|---|---|---|
| 1 | 工作台加载 + 侧边菜单渲染正确（子菜单 href 为绝对路径，404 修复回归） | ✅ |
| 2 | 侧边栏点击「角色管理」直达 /system/role/index | ✅ |
| 3 | 用户管理：列表加载（admin 行可见） | ✅ |
| 4 | 用户管理：新增临时用户（表单校验+提交+列表刷新） | ✅ |
| 5 | 用户管理：按用户名搜索（过滤生效） | ✅ |
| 6 | 用户管理：修改昵称（修改成功提示+数据回显） | ✅ |
| 7 | 用户管理：重置密码弹窗开/关 | ✅ |
| 8 | 用户管理：删除临时用户（Popconfirm+列表消失，数据清理） | ✅ |
| 9 | 角色管理：列表加载 | ✅ |
| 10 | 角色管理：新增临时角色 | ✅ |
| 11 | 角色管理：修改弹窗含菜单权限树（父子联动选项） | ✅ |
| 12 | 角色管理：删除临时角色（数据清理） | ✅ |
| 13 | 菜单管理：树形表格加载 + 展开/折叠按钮（7↔2 行） | ✅ |
| 14 | 头像下拉含「退出登录」入口 | ✅ |
| 15 | About 页渲染 | ✅ |
| 16 | 星盘管理菜单点击 → 应用内 404 页（决策 B 预期行为，非白屏） | ✅ |

**汇总：16/16 通过（本地 1.4 分钟 + 生产 52 秒复验）**；登录页失败路径 2/2（提示/不刷新/验证码重置）；线上人工复验：footer 已移除、操作列 fixed right 不再溢出、悬浮齿轮已移除、暗色模式经顶栏设置按钮正常。

## 四、数据安全

- 所有 CRUD 使用 `e2e-` 前缀临时数据，用例内即删；
- serial 失败中断时有 `afterAll` 兜底清理；
- 调试期间产生的临时数据（e2e-dbg1/e2e-dbg2/e2e临时按钮/e2e调试角色）已逐一通过 API 确认删除。

## 五、第二轮修复（2026-12-29 晚，用户反馈四项）

| # | 反馈 | 根因 | 修复 | 生产验证 |
|---|---|---|---|---|
| 1 | 登录页底部脚手架 footer 要求全部去掉 | 登录页渲染了脚手架 `<Footer />`（含旧 Vue 提交号） | 组件与引用一并删除 | ✅ 页脚残留 0 |
| 2 | 登录失败无提示 + 整页刷新 | 401 拦截器照搬旧版语义执行 `window.location.reload()`，toast 被刷新杀死；catch 又把真实 msg 吞掉 | 登录 401 只弹真实 msg 不 reload；验证码重置由页面完成 | ✅ toast 可见 + 无刷新 |
| 3 | 菜单页操作栏「删除」溢出卡片、横向滚动丑 | 表格无 scroll.x、操作列未 fixed | 三页统一 `scroll={{x}}` + 操作列 `fixed:'right'` | ✅ 收在卡片内 |
| 4 | （附带）右缘悬浮蓝色齿轮突兀 | SettingDrawer 触发器固定贴右缘且无法受控 | 移除；自绘设置抽屉 + 顶栏设置按钮，暗色模式功能不变 | ✅ 悬浮数 0、抽屉可用 |

第二轮验证：tsc/biome/41 单测/登录 2/2/集成 16/16（本地）+ 16/16（本机 Chrome × 线上生产）。

## 六、遗留事项（下一迭代）

1. **星盘管理两页**（排盘/档案，`astro/*`）：按决策 B 菜单保留显示、点击 404，下迭代实现；
2. 后端菜单库如仍返回「环境管理/环境组管理/插件管理」等已废弃菜单项，需在菜单管理中清理（否则侧边栏出现死链）；
3. 单元测试 41 条中含 app 运行时逻辑；建议后续将 L2 组件测试（browser mode）纳入回归。

## 七、复现命令

```bash
# 本地集成测试（dev proxy 直连真实后端）
npm run dev  # 终端 1
E2E_TOKEN=<jwt> npx playwright test e2e/integration.spec.ts  # 终端 2

# 线上验证（本机 Chrome 直连生产）
E2E_BASE_URL=http://120.53.234.50:5000 E2E_TOKEN=<jwt> npx playwright test e2e/integration.spec.ts

# 单测
npm run test
```
