#!/usr/bin/env bash
# 每日备份：数据库 + 上传文件，保留 30 天（NFR-13）
# 用法：在项目目录执行 ./scripts/backup.sh ；建议加入 crontab：
#   30 3 * * * cd /opt/lianc && ./scripts/backup.sh >> /var/log/lianc-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
TS="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
set -a; . ./.env; set +a

echo "[$(date)] 备份数据库…"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-lianc}" -d "${POSTGRES_DB:-lianc}" -Fc > "$BACKUP_DIR/db-$TS.dump"

echo "[$(date)] 备份上传文件…"
docker compose run --rm --no-deps -v "$(cd "$BACKUP_DIR" && pwd)":/backup --entrypoint sh app \
  -c "tar czf /backup/files-$TS.tar.gz -C /app/data storage" || echo "（未找到本地存储目录；如使用对象存储请开启其版本管理）"

find "$BACKUP_DIR" -name 'db-*.dump' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -name 'files-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "[$(date)] 完成：$BACKUP_DIR/db-$TS.dump"
