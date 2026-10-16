#!/bin/sh
set -eu

backup_dir=${1:?Usage: sh deploy/backup.sh /absolute/backup/directory}
case "$backup_dir" in /*) ;; *) echo "Backup path must be absolute" >&2; exit 2;; esac
mkdir -p "$backup_dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
compose='docker compose --env-file deploy/.env.production -f deploy/docker-compose.production.yml'
$compose exec -T postgres pg_dump -U studysnap -d studysnap -Fc > "$backup_dir/postgres-$stamp.dump"
$compose exec -T minio sh -c 'tar -C /data -czf - .' > "$backup_dir/minio-$stamp.tar.gz"
sha256sum "$backup_dir/postgres-$stamp.dump" "$backup_dir/minio-$stamp.tar.gz" > "$backup_dir/checksums-$stamp.sha256"
echo "Backup completed: $stamp"
