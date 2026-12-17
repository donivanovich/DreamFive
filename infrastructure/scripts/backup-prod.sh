#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# DreamFive — Backup automático verificado de PostgreSQL y avatares (producción)
# -----------------------------------------------------------------------------
# Uso manual o desde cron/systemd en la Raspberry Pi 5:
#   /opt/docker/apps/DreamFive/infrastructure/scripts/backup-prod.sh
#
# Variables opcionales:
#   DEPLOY_PATH             Ruta del despliegue (por defecto: /opt/docker/apps/DreamFive)
#   BACKUP_DIR              Directorio de copias (por defecto: ${DEPLOY_PATH}/backups/daily)
#   BACKUP_RETENTION_DAYS   Días de retención local (por defecto: 14)
#   BACKUP_RCLONE_REMOTE    Destino remoto opcional cifrado con rclone (p. ej. crypt-remote:dreamfive-backups)
# -----------------------------------------------------------------------------
set -euo pipefail
umask 077

DEPLOY_PATH="${DEPLOY_PATH:-/opt/docker/apps/DreamFive}"
COMPOSE_FILE="${DEPLOY_PATH}/docker-compose.prod.yml"
BACKUP_DIR="${BACKUP_DIR:-${DEPLOY_PATH}/backups/daily}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_RCLONE_REMOTE="${BACKUP_RCLONE_REMOTE:-}"
TIMESTAMP="$(date -u +%Y%m%d-%H%M%S)"

DB_DUMP="${BACKUP_DIR}/dreamfive-db-${TIMESTAMP}.dump"
UPLOADS_ARCHIVE="${BACKUP_DIR}/dreamfive-uploads-${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"
cd "${DEPLOY_PATH}"

echo "[backup] Iniciando volcado lógico de PostgreSQL (${TIMESTAMP})..."
docker compose -f "${COMPOSE_FILE}" exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --compress=9' \
  > "${DB_DUMP}"
chmod 600 "${DB_DUMP}"

echo "[backup] Verificando integridad del volcado con pg_restore --list..."
docker compose -f "${COMPOSE_FILE}" exec -T postgres \
  pg_restore --list < "${DB_DUMP}" >/dev/null

echo "[backup] Archivando volumen de avatares (dreamfive_api-uploads)..."
docker run --rm \
  -v dreamfive_api-uploads:/source:ro \
  -v "${BACKUP_DIR}:/backup" \
  alpine:3.24 tar -czf "/backup/$(basename "${UPLOADS_ARCHIVE}")" -C /source .
chmod 600 "${UPLOADS_ARCHIVE}"

echo "[backup] Verificando integridad del archivo tar.gz..."
tar -tzf "${UPLOADS_ARCHIVE}" >/dev/null

if [ -n "${BACKUP_RCLONE_REMOTE}" ]; then
  if command -v rclone >/dev/null 2>&1; then
    echo "[backup] Sincronizando copias fuera del host hacia ${BACKUP_RCLONE_REMOTE}..."
    rclone copy "${DB_DUMP}" "${BACKUP_RCLONE_REMOTE}/"
    rclone copy "${UPLOADS_ARCHIVE}" "${BACKUP_RCLONE_REMOTE}/"
  else
    echo "[backup] AVISO: BACKUP_RCLONE_REMOTE está definido pero rclone no está instalado." >&2
    exit 1
  fi
fi

echo "[backup] Aplicando política de retención (${BACKUP_RETENTION_DAYS} días)..."
find "${BACKUP_DIR}" -maxdepth 1 -type f \( -name 'dreamfive-db-*.dump' -o -name 'dreamfive-uploads-*.tar.gz' \) \
  -mtime "+${BACKUP_RETENTION_DAYS}" -delete

echo "[backup] Completado y verificado: ${DB_DUMP} y ${UPLOADS_ARCHIVE}"
