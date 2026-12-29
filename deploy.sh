#!/bin/bash
# 部署脚本（新版 UmiJS/AntD Pro 构建产物）
# 用法：先在服务器 /opt/starlink-dashboard 拉取代码并构建，然后执行本脚本。
# 流程：备份旧产物 → 清理旧产物 → 拷贝最新 dist → 输出回滚命令。
#
# 注意：新构建产物平铺在 dist/ 根目录（旧 Vite 版在 dist/assets/），
#       因此清理时同时处理 assets/ 目录与根目录的 hash 文件。
# 保留与 dist 无关的历史文件（如 _index.html）。
# 回滚：恢复备份目录即可（见 docs/infra-notes.md）。

set -euo pipefail

HTML_DIR=/usr/share/nginx/html
DIST_DIR=/opt/starlink-dashboard/dist
BACKUP_DIR="${HTML_DIR}-backup-$(date +%Y%m%d-%H%M%S)"

# 1. 备份旧产物（保留上次可用版本，用于秒级回滚）
sudo mkdir -p "$BACKUP_DIR"
for f in "$HTML_DIR"/assets "$HTML_DIR"/index.html "$HTML_DIR"/favicon.png "$HTML_DIR"/icons "$HTML_DIR"/scripts; do
  [ -e "$f" ] && sudo cp -r "$f" "$BACKUP_DIR"/ || true
done
# 兼容旧版平铺产物：根目录的 hash 文件也备份（跳过 index.html/favicon 已备份项）
find "$HTML_DIR" -maxdepth 1 -type f ! -name 'index.html' ! -name 'favicon.png' ! -name '_index.html' \
  -exec sudo cp -t "$BACKUP_DIR"/ {} + 2>/dev/null || true
echo "已备份旧产物 → $BACKUP_DIR"

# 2. 清理旧产物（旧 hash chunk 堆积 + 兼容目录结构差异）
sudo rm -rf "$HTML_DIR/assets" "$HTML_DIR/index.html" "$HTML_DIR/favicon.png" "$HTML_DIR/icons" "$HTML_DIR/scripts"
find "$HTML_DIR" -maxdepth 1 -type f \( -name '*.js' -o -name '*.css' -o -name '*.async.*' \) -delete

# 3. 拷贝最新 dist
sudo cp -rf "$DIST_DIR"/. "$HTML_DIR"/

echo "部署完成: $(find "$HTML_DIR" -name '*.js' | wc -l) 个 js 文件"
echo "回滚命令: sudo rm -rf $HTML_DIR/assets $HTML_DIR/icons $HTML_DIR/scripts $HTML_DIR/index.html $HTML_DIR/favicon.png && sudo cp -rf $BACKUP_DIR/. $HTML_DIR/"
echo "提醒: nginx 建议配置 index.html no-cache（防新旧混载），见 docs/infra-notes.md"
