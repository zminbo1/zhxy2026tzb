#!/usr/bin/env bash
# 恢复：./scripts/restore.sh backups/db-20261201-033000.dump [backups/files-20261201-033000.tar.gz]
# 注意：会覆盖当前数据库内容，请先停止对外服务并确认备份文件无误。
set -euo pipefail
cd "$(dirname "$0")/.."
DB_FILE="${1:?请指定数据库备份文件}"
FILES_TAR="${2:-}"
set -a; . ./.env; set +a
read -r -p "将用 $DB_FILE 覆盖当前数据库，输入 yes 继续：" ok
[ "$ok" = "yes" ] || { echo "已取消"; exit 1; }
docker compose stop app
docker compose exec -T db pg_restore -U "${POSTGRES_USER:-lianc}" -d "${POSTGRES_DB:-lianc}" --clean --if-exists --no-owner < "$DB_FILE"
if [ -n "$FILES_TAR" ]; then
  docker compose run --rm --no-deps -v "$(cd "$(dirname "$FILES_TAR")" && pwd)":/backup --entrypoint sh app \
    -c "rm -rf /app/data/storage && tar xzf /backup/$(basename "$FILES_TAR") -C /app/data"
fi
docker compose start app
echo "恢复完成"
