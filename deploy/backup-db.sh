#!/usr/bin/env bash
# Copia de seguridad comprimida de MySQL desde el contenedor Docker 'db'.
# Pensado para ejecutarse desde cron en el VPS (retención por defecto: 7 días).
#
# Ejemplo cron diario a las 03:30 UTC:
#   30 3 * * * /opt/alysion/deploy/backup-db.sh >> /var/log/alysion-backup.log 2>&1

set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${ENV_FILE:-${REPO_DIR}/.env.prod}"
BACKUP_DIR="${BACKUP_DIR:-${REPO_DIR}/deploy/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] No se encontró ${ENV_FILE}" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

: "${MYSQL_DATABASE:=alysion_tcg}"
: "${MYSQL_USER:?Falta MYSQL_USER en ${ENV_FILE}}"
: "${MYSQL_PASSWORD:?Falta MYSQL_PASSWORD en ${ENV_FILE}}"

mkdir -p "${BACKUP_DIR}"

TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/${MYSQL_DATABASE}_${TIMESTAMP}.sql.gz"
TMP_FILE="${BACKUP_FILE}.tmp"

trap 'rm -f "${TMP_FILE}"' EXIT

echo "[$(date -u +%FT%TZ)] Iniciando backup de '${MYSQL_DATABASE}' -> ${BACKUP_FILE}"

docker compose --env-file "${ENV_FILE}" -f "${REPO_DIR}/docker-compose.yml" \
  exec -T -e MYSQL_PWD="${MYSQL_PASSWORD}" db \
  mysqldump \
    --single-transaction \
    --quick \
    --routines \
    --triggers \
    --no-tablespaces \
    -u "${MYSQL_USER}" \
    "${MYSQL_DATABASE}" \
  | gzip -9 > "${TMP_FILE}"

if [[ ! -s "${TMP_FILE}" ]]; then
  echo "[ERROR] El backup generado está vacío; abortando." >&2
  exit 1
fi

mv "${TMP_FILE}" "${BACKUP_FILE}"
trap - EXIT

echo "[$(date -u +%FT%TZ)] Backup completado ($(du -h "${BACKUP_FILE}" | awk '{print $1}'))"

# Rotación: elimina backups con más de RETENTION_DAYS días
find "${BACKUP_DIR}" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "[$(date -u +%FT%TZ)] Limpieza de backups anteriores a ${RETENTION_DAYS} días finalizada."
