# starlink-dashboard 基础设施事实（Phase 0 核实 · 2026-12）

> 本文档为重构期间的部署/联调依据，所有结论均经实测验证。

## 1. 服务器拓扑（实测确认）

| 节点          | 地址           | 职责                                                                                                                                                                         |
| ------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 120.53.234.50 | 内网 10.2.0.10 | **nginx 边缘节点**：80→443 301、443(HTTPS)、5000(HTTP) 三个监听共用同一 server block（`server_name astro.hk.cn www.astro.hk.cn`）；托管前端静态产物 `/usr/share/nginx/html/` |
| 82.156.148.56 | 内网 10.2.4.14 | **全部后端**：gateway `:9000`、passport(authorization-service) `:8080`、system-service 等                                                                                    |

- nginx 反代：`location /api/ → http://gateway/`（upstream 10.2.4.14:9000，**proxy_pass 末尾带 /，/api 前缀被剥掉**）；`location /passport/ → http://passport/`（upstream 10.2.4.14:8080，不剥前缀）。
- 公网可达入口：`http://120.53.234.50:5000/**`（IP 直连 default server，/api 与 /passport 均生效）与 `https://...443`。
- 82.156.148.56 的 9000/8080 **被安全组拦截，公网不可直连**（本地实测 timeout）。
- 域名 `starlink.lixin.help` / `astro.hk.cn` 均无公网 A 记录（DNS NXDOMAIN）；证书 CN=astro.hk.cn（Let's Encrypt，acme.sh 自动续签覆盖 conf）。
- 本地与 SNI=astro.hk.cn 的 443 握手被 reset（疑似运营商 SNI 干扰）；SNI=starlink.lixin.help 可通但证书不匹配。**本地联调一律走 5000 端口 HTTP，不碰 443。**

## 2. 本地 T2 联调方式（最终方案）

```
浏览器 → localhost:8000 (umi dev proxy)
  ├─ /api/**     → strip 首段 /api → http://120.53.234.50:5000/api/**    → gateway
  └─ /passport/** → 不重写           → http://120.53.234.50:5000/passport/** → passport
```

- 无需 SSH 隧道、无需 hosts、无证书问题。
- passport Cookie：`JSESSIONID; Path=/; HttpOnly`（**无 Domain 属性，host-only**）→ 经本地 proxy 中转浏览器正常存储，withCredentials 行为与生产一致。
- 应急备份：SSH 隧道 `ssh -f -N -L 19000:10.2.4.14:9000 -L 18080:10.2.4.14:8080 ubuntu@120.53.234.50`。

## 3. 远程构建环境（实测确认）

- Node：nvm 管理，default = **v24.22.1**（另有 v20.20.2），npm 11.19.1。
- **非交互 SSH shell 没有 node**（nvm 只在 .bashrc 交互加载）→ 远程脚本必须先 `source ~/.nvm/nvm.sh`。
- npm registry：`https://mirrors.tencentyun.com/npm`（腾讯云内网镜像，速度快）。
- git：`/opt/starlink-dashboard` checkout 在 astro，能正常 fetch GitHub（新分支/tag 已同步成功）。
- 磁盘余量 13G、内存 3.6G（构建大项目留意内存，可加 NODE_OPTIONS=--max-old-space-size）。
- SSH 免密：`ssh ubuntu@120.53.234.50`、`ssh ubuntu@82.156.148.56`。

## 4. Git 基线（已固化）

| 分支/tag               | 说明                                     |
| ---------------------- | ---------------------------------------- |
| `astro` @ 3329256      | 线上版本（=main+2 提交），冻结，回滚基线 |
| tag `legacy-vue-final` | 指向 3329256，已推送                     |
| `rebuild/webui-arch`   | 新版开发分支，已从 astro 切出并推送      |
| `main` @ f100d9e       | 落后旧基线，本次不动                     |

## 5. 部署流程（Phase 5 执行）

1. 本地 push `rebuild/webui-arch` → 服务器 `git fetch && git checkout origin/rebuild/webui-arch`（或本地 pull）。
2. `source ~/.nvm/nvm.sh && npm ci && npm run build`（registry 已配腾讯镜像）。
3. 产物先验证（T3 预发）→ 备份 `/usr/share/nginx/html` → `dist-backup-<日期>` → 覆盖。
4. nginx 仅需追加：`location = /index.html { add_header Cache-Control "no-cache"; }`。
5. 回滚：恢复备份目录，~1 分钟。

## 6. 构建产物结构差异（Phase 5 实测）

- 新版 dist 为**平铺结构**（hash chunk 直接在 dist/ 根目录 + icons/ + scripts/），旧 Vite 版为 dist/assets/；
- deploy.sh 已兼容两种结构的备份与清理（3099f85）；
- dist 体量约 2.9MB（旧 Element Plus 版相近）。

## 7. T3 预发（实测通过）

- 预发配置：/etc/nginx/conf.d/preview-dashboard.conf，监听 8081，root=/opt/starlink-dashboard/preview，反代 /api→gateway、/passport→passport；
- 服务器本机验证：4 路由 200、/api 401 透传、/passport/captcha 出图；
- **8081 未对公网开放**（安全组），外部浏览器无法访问预发——如需人工验证可临时加安全组规则或 SSH 隧道 `ssh -L 18081:127.0.0.1:8081 ubuntu@120.53.234.50`；
- 上线切换时 nginx 需补 `location = /index.html { add_header Cache-Control "no-cache"; }`（astro.hk.cn.conf 的 443/5000 server block 内）。

## 8. 后端 astro 服务部署要点（2026-12-30 首次实操）

- 代码仓 `~/GitRepository/astro-parent`（main），服务器部署目录 `/opt/astro-parent`（属主 ubuntu，git remote 为 SSH，免 sudo pull）；
- 运行方式：systemd `astro`（120.53.234.50 上 root 进程），jar=`/opt/astro-parent/astro-api/target/astro-api-0.1.0-SNAPSHOT.jar`，JDK=`/opt/jdk17.0.19`；
- 构建命令（**必须 clean**，增量 package 不会重打内嵌 `BOOT-INF/lib/astro-visualization-*.jar`，曾致改动未生效）：
  `JAVA_HOME=/opt/jdk17.0.19 PATH=/opt/jdk17.0.19/bin:$PATH mvn -pl astro-api -am clean package -Dmaven.test.skip=true`
- 发布前备份：`cp -a <jar> ~/astro-jar-backups/<jar>.$(date +%Y%m%d-%H%M%S)`；
- 重启：`sudo systemctl restart astro`（sudo 免密），`systemctl is-active astro` 验活；
- 验证：直接 POST `http://120.53.234.50:5000/api/astro-service/astro/chart/svg` 取 SVG 断言几何；时区参数只认 `UTC+8` / `+08:00` / IANA（`UTC+8.00` 非法 400）；
- 回滚：恢复备份 jar + restart，约 1 分钟。宫头线修复提交 `b0297e1`（2026-12-30）；黄道带守护星移除+标签外推/滑移提交 `52d2dbd`（2026-12-30 同日二发，jar 备份 `…20261230-214107`，线上断言：守护星 0 颗/24 标签 @0.956R/最小间距 10.4°/宫头线 609.7 护栏不变）；整宫制统一四分制布局（符号回宫头线、0°/00′ ±5.2 包裹）提交 `393bad2`（2026-12-30 三发，jar 备份 `…20261230-220714`，线上整宫制断言 12 符号压线/24 标签包裹 PASS）。

## 10. 发版记录（2026-12-31：相位表福点 + 小视口解除等高）

- 后端 astro-parent `d2d91d4`：`ModernAspectEngine.isValidObject` 准入 `Part of Fortune`（ARABIC_PART，镜像轮盘口径）+ `ModernAspectEngineTest` 3 用例。服务器 `git pull` → 备份 jar `astro-api-0.1.0-SNAPSHOT.jar.20261231-004848`（`~/astro-jar-backups/`）→ `-pl astro-api -am clean package` → `systemctl restart astro` active；
- 前端 dashboard `58aa12f`：`aspectLabelKey` 归一（`Part of Fortune`→`Fortune`，仅此一条，莉莉丝不修）+ 相位标签 SVG 字形防线断言 + 小视口（CSS 宽<1100）解除相位卡等高跟随（`@media` + `AspectGrid` 同断点固定行高 20px 防振荡）+ `.chart-aspect-fit` overflow-y:auto 兜底。**纯 git 流**：服务器 `/opt/starlink-dashboard` `git pull` → `npm ci`（lockfile 有变更）→ `npm run build` → `deploy.sh` 切换；dist 备份回滚点 `/usr/share/nginx/html-backup-20261231-005048`；
- 线上断言 PASS：`/report/generate` 相位行 69→77（福点 8 行：Sun/Jupiter/Uranus/Neptune/Chiron 六合/三分等）；三档视口探测（e2e-out/probe-final.mjs）：1000×458@dpr2（用户屏幕）相位卡按内容长高 398px、17 行整表无裁切（AC/MC/Vertex 可见）、32 标签槽全 SVG 字形（glyphTexts=0）、Fortune 命中 fortune 字形；1600×733 与 2000×916 等高底对齐保持、零溢出（overflow -1.5/-11）；
- 备注：mcp 并行会话（astro-mcp P0~P3）已于本轮发版前收尾推送，本地与 origin/main 同步，后端走正常 git 流无阻塞；
- **二轮修复（同日）**：首轮 1100px 写死断点留下 1100~1375 宽带死区（等高可行边界实为 ~1375px，加福点 17 行后边界再推高 ~20px）——用户实际视口 ≈1150~1250 落入死区，等高高度不足 → 表格溢出 → 滚动后首行被裁（顶部白带）。改 `0494364`：`AspectGrid` 运行时量测星盘 SVG 高/信息卡高（与解除动作解耦、无振荡回路），`svgH-infoH-12 < n×20+2` 自动挂 `chart-aspect-fit--grow`，CSS `:has()` 联动解除等高；断点写死不再存在，行数/信息卡高/任意缩放全自适应。教训两条：① 视口验证必须全网格扫描（宽 800~2000×高 380~816 共 136 组合），不能只测假设的三档；② SVG 元素判型不能 `instanceof HTMLElement`（SVGElement→Element）。线上复扫 136 组合 0 溢出、双向切换与临界带 1360↔1400 无振荡、dist 备份回滚点 `/usr/share/nginx/html-backup-20261231-011931`；
- **三轮修复（同日）**：用户截图指认矩阵「左顶空白过大 + 末列 MC 阶梯符号被裁」。grow 带全宽实测钉死根因：fit 改 static 后自带 `padding:14px 16px` 与 `.chart-card` 自身 padding 叠加双重留白（左 40/顶 29，正常 24/15），且格宽公式按 clientWidth（含 padding）计算 → 表格伸进留白区被边缘裁切（超 20~25px）。改 `9113d1c`：`--grow` 与 <1100 媒体查询两处 fit `padding: 0`（卡片自带留白已足够）→ 修后 grow 带逐点 scrollW==tableW（零裁切）、railInsetL=24、tableInsetT=15；阶梯右上三角空白为 app 同款固有形态，按用户裁决不动。线上复扫 grow 带 + 136 组合 + 自适应全 PASS；dist 备份回滚点 `/usr/share/nginx/html-backup-20261231-100639`；
- **四轮（同日，后端 AI 材料瘦身）**：App【古占解读(AI)】材料中法达星限（~60 行）与小限法（~40 行）数据过大，用户裁决**注释移除**（非删除）。改 astro-parent `bf593a4`：`ClassicalChartMaterialBuilder.build()` 两行调用注释（`appendFirdaria`/`appendProfection`，方法本体保留）+ `ClassicalChartMaterialBuilderTest` 专断这两段的 2 个用例同步注释（5→3 用例）；排盘引擎计算不动，Web 报告/JSON 不受影响，恢复=取消 2+2 处注释重新发版。验证：本地探针实测材料（法达/小限标记消失、板块顺序完好 定位星链→阿拉伯点，astro-api 全模块 0 失败）→ 服务器 pull → clean 构建 rc=0 → 新 jar 字节码取证 `appendFirdaria`/`appendProfection` 各 2 处（声明+调用）降为 1 处（仅声明）→ `systemctl restart astro` active → E2E token 实调 `/astro/ai/chat` SSE 冒烟，Bot 收材料加载 astrolabe skill 正常解读、落在重启后新进程（journalctl 10:38:28 会话开始无 ERROR）。jar 回滚点 `~/astro-jar-backups/astro-api-0.1.0-SNAPSHOT.jar.20261231-103719`。
- **五轮（同日，App 本命盘相位表补福点）**：App 相位表缺福点根因=**命名不同源未归一**——后端本命盘顶层 `aspects` 节福点名是引擎层名 `Part of Fortune`（流年/太阳弧/次限/三限/月返各节均为 `Fortune`），App `report_bundle_mapper._aspects()` 按 `aspectLabelOrder`（只有 `Fortune`）过滤 → 福点标签+全部相位格被整段滤掉；Web 端四轮已用 `aspectLabelKey` 归一，App 漏同款。改 astro-app `2043143`：`_aspectLabelKey`（`Part of Fortune`→`Fortune`）在 `_aspects()` present 收集与 index 查找两处套用 + 新增回归用例；字形零新增（`'福'`→`fortune.svg` 映射与素材早已就绪）；莉莉丝(`Mean Apogee`)/小行星维持既有名单过滤口径（与 Web 同）。验证：flutter test 全量 442 用例 0 失败 → 真机复核（HUAWEI ANA-AN00，profile 包与已装包同为 debug 签名，`adb install -r` 覆盖安装数据保留，注意：将来出正式 upload-key 包须卸载重装会清本地资料）——本命盘（邢佳蓉 2002-02-14 18:30 海南省人民医院 Placidus）全屏相位表 17 标签 ☉☽☿♀♂♃♄♅♆♇☊☋⚷⊗ACMC✚(Vertex)，福点行 4 格（☽☍0°52′/♇□0°31′/☊□7°20′/☋□7°20′）+ MC 行 ⊗ 列 △6°36′，与后端该盘 6 条福点相位逐格核对一致（莉莉丝 ☍1°51′ 按口径不显示）；App 端 v24 起点楼梯图标直接弹全屏相位表（卡内切换状态机休眠）。注意 App 包所有环境 ASTRO_BASE_URL 均指 `http://120.53.234.50:5000/api/astro-service`。

## 9. 上线记录（2026-12-29 14:50）

- 提交 `246fcc0` 构建，`sudo bash deploy.sh` 切换成功；
- **备份：/usr/share/nginx/html-backup-20261229-145041**（旧 Vue 版，assets/ 结构，已校验）；
- 回滚命令见 deploy.sh 输出（恢复备份目录即可）；
- nginx `astro.hk.cn.conf` 已增补 `location = /index.html { add_header Cache-Control "no-cache"; }`（443/5000 同 block 均生效，实测含 Host 与否皆命中）；
- ⚠️ 该 conf 由 acme.sh 续签时会覆盖，**续签后需重新追加 no-cache 块**；
- 预发 nginx conf（8081）已删除，/opt/starlink-dashboard/preview 目录保留为备用副本；
- 公网冒烟：/ 200（新 hash umi.c9d80202.js）、/login 200、/system/user/index 200（history 兜底）、/api 401、captcha 出图；
- 443 本机验证 200（本地→443 的 SNI 干扰为既有网络问题，与本部署无关）。

## 9. 上线后人工验收清单（用户侧）

1. 浏览器打开站点 → 登录页出现「Starlink Dashboard」标题 + 验证码图（新版特征：antd 风格）；
2. 真实账号登录 → 应进入工作台，侧边菜单来自 menuTree；
3. 用户/角色/菜单三页逐页 CRUD 冒烟；
4. 若侧边栏出现「环境管理/环境组管理/插件」等旧菜单项 → 点击 404 属预期（后端菜单未清理），请在菜单管理中删除这些菜单项；
5. 强刷（Ctrl+Shift+R）不应出现新旧混载。
