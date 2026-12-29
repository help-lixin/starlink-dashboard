#!/bin/bash
# 部署脚本（新版 UmiJS/AntD Pro 构建产物）
# 用法：先在服务器 /opt/starlink-dashboard 拉取代码并构建，然后执行本脚本。
# 流程：备份旧产物 → 清理旧 hash 产物 → 拷贝最新 dist → 提示 nginx index.html 缓存建议。
# 保留与 dist 无关的历史文件（如 _index.html）。
# 回滚：恢复备份目录即可（见 docs/infra-notes.md）。

set -euo pipefail

HTML_DIR=/usr/share/nginx/html
DIST_DIR=/opt/starlink-dashboard/dist
BACKUP_DIR="${HTML_DIR}-backup-$(date +%Y%m%d-%H%M%S)"

# 1. 备份旧产物（保留上次可用版本，用于秒级回滚）
sudo mkdir -p "$BACKUP_DIR"
for f in "$HTML_DIR"/assets "$HTML_DIR"/index.html "$HTML_DIR"/favicon.png; do
  [ -e "$f" ] && sudo cp -r "$f" "$BACKUP_DIR"/ || true
done
echo "已备份旧产物 → $BACKUP_DIR"

# 2. 清理旧 hash 产物（避免历次部署的旧 chunk 堆积）
sudo rm -rf "$HTML_DIR/assets" "$HTML_DIR/index.html" "$HTML_DIR/favicon.png"

# 3. 拷贝最新 dist
sudo cp -rf "$DIST_DIR"/. "$HTML_DIR"/

# 4. 建议检查项（不自动改 nginx，避免误伤线上）
echo "部署完成: $(ls "$HTML_DIR"/assets | wc -l) 个 asset 文件"
echo "回滚命令: sudo rm -rf $HTML_DIR/assets $HTML_DIR/index.html $HTML_DIR/favicon.png && sudo cp -rf $BACKUP_DIR/. $HTML_DIR/"
echo "提醒: nginx 建议配置 index.html no-cache（防新旧混载），见 docs/infra-notes.md"
