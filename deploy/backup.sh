#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

readonly PROJECT_DIR="/opt/task-app"
readonly BACKUP_DIR="${PROJECT_DIR}/backups"

cd "${PROJECT_DIR}"
mkdir -p "${BACKUP_DIR}"
backup_file="${BACKUP_DIR}/task-db-$(date +%Y%m%d-%H%M%S).sql.gz"

docker compose --project-directory "${PROJECT_DIR}" -f "${PROJECT_DIR}/compose.yaml" \
  exec -T db sh -c '
    MYSQL_PWD="$MYSQL_PASSWORD" mysqldump \
      --no-tablespaces --single-transaction --routines --triggers \
      --databases "$MYSQL_DATABASE" --user="$MYSQL_USER"
  ' | gzip -c > "${backup_file}"

gzip -t "${backup_file}"
printf 'Backup created and gzip-verified: %s\n' "${backup_file}"
