#!/bin/sh
set -eu

dump=${1:?Usage: CONFIRM_RESTORE=studysnap-production sh deploy/restore.sh /absolute/postgres.dump /absolute/minio.tar.gz}
archive=${2:?Missing MinIO archive}
[ "${CONFIRM_RESTORE:-}" = studysnap-production ] || { echo "Set CONFIRM_RESTORE=studysnap-production" >&2; exit 2; }
case "$dump:$archive" in /*:/*) ;; *) echo "Restore paths must be absolute" >&2; exit 2;; esac
[ -f "$dump" ] && [ -f "$archive" ] || { echo "Backup file not found" >&2; exit 2; }
compose='docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml'
$compose exec -T postgres dropdb -U studysnap --if-exists studysnap
$compose exec -T postgres createdb -U studysnap studysnap
$compose exec -T postgres pg_restore -U studysnap -d studysnap --clean --if-exists < "$dump"
$compose exec -T minio sh -c 'rm -rf /data/studysnap-media && mkdir -p /data' 
$compose exec -T minio tar -C /data -xzf - < "$archive"
echo "Restore completed; restart server and verify /v1/health/ready"
