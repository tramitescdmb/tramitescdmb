#!/bin/bash
# Respaldo diario de la plataforma en la propia VM, con copia externa opcional (nube) por parámetro.
#
# Cada ejecución crea /var/backups/tramites/diario/AAAAMMDD-HHMMSS/ con:
#   base.dump               copia completa de la base PostgreSQL (pg_dump -Fc), verificada con pg_restore --list
#   configuracion.tar.gz    nginx, unidades systemd tramites-*, /opt/tramites/bin, fstab y este archivo de parámetros
#   inventario-nas.tsv.gz   metadatos de cada documento del NAS: ruta, tamaño y fecha (no el contenido)
#   manifiesto.txt          fecha, commit desplegado, versión de PostgreSQL, tablas, filas, tamaños
#   SHA256SUMS              huella SHA-256 de cada archivo de la copia (sha256sum -c SHA256SUMS para verificar)
# Opcional (RESPALDO_DOCUMENTOS=1): copia de los documentos del NAS en documentos/AAAAMMDD-HHMMSS/, con enlaces
# duros entre días (solo ocupa espacio lo que cambió).
#
# Parámetros en /etc/default/tramites-respaldo (todos opcionales; ver docs/RESPALDOS.md).
# El resultado queda en Administración → Procesos programados («Respaldo diario») y, si falla, systemd avisa
# por correo a TI (OnFailure=tramites-falla@). Uso manual (como root): respaldo-diario.sh
set -uo pipefail
umask 077
export TZ="${TZ:-America/Bogota}"

[ -r /etc/default/tramites-respaldo ] && . /etc/default/tramites-respaldo

RESPALDO_DIR="${RESPALDO_DIR:-/var/backups/tramites/diario}"
RESPALDO_BASE="${RESPALDO_BASE:-tramites}"
RESPALDO_RETENCION_DIAS="${RESPALDO_RETENCION_DIAS:-10}"
RESPALDO_MINIMO_COPIAS="${RESPALDO_MINIMO_COPIAS:-3}"
RESPALDO_APP_DIR="${RESPALDO_APP_DIR:-/opt/tramites/app}"
RESPALDO_INVENTARIO_NAS="${RESPALDO_INVENTARIO_NAS:-1}"
RESPALDO_DOCUMENTOS="${RESPALDO_DOCUMENTOS:-0}"
RESPALDO_INCLUIR_ENV="${RESPALDO_INCLUIR_ENV:-0}"
RESPALDO_NUBE_MODO="${RESPALDO_NUBE_MODO:-}"            # vacío (sin copia externa), rsync o rclone
RESPALDO_NUBE_DESTINO="${RESPALDO_NUBE_DESTINO:-}"      # rsync: usuario@ip:/ruta   rclone: remoto:ruta
RESPALDO_NUBE_LLAVE="${RESPALDO_NUBE_LLAVE:-/root/.ssh/respaldo_nube}"
RESPALDO_NUBE_DOCUMENTOS="${RESPALDO_NUBE_DOCUMENTOS:-0}"

F=$(date +%Y%m%d-%H%M%S)
DESTINO="$RESPALDO_DIR/$F"
TEMPORAL="$RESPALDO_DIR/.en-curso-$F"
ID_EJECUCION="respaldo-$F-$$"
ERRORES=()
INICIO=$(date +%s)

psql_base() { sudo -u postgres psql -X -q -At -d "$RESPALDO_BASE" "$@"; }

# Registro en «Procesos programados» (tabla EjecucionProceso). Si la base no responde, el respaldo sigue igual.
registrar_inicio() {
  psql_base -v id="$ID_EJECUCION" <<'SQL' >/dev/null 2>&1 || true
INSERT INTO "EjecucionProceso" (id, proceso, origen, inicio) VALUES (:'id', 'respaldo-diario', 'programado', now());
SQL
}
registrar_fin() {
  local ok="$1" resumen="$2"
  psql_base -v id="$ID_EJECUCION" -v ok="$ok" -v resumen="$resumen" <<'SQL' >/dev/null 2>&1 || true
UPDATE "EjecucionProceso" SET fin = now(), ok = (:'ok')::boolean, resumen = :'resumen' WHERE id = :'id';
SQL
}

terminar() {
  local codigo=$?
  rm -rf "$TEMPORAL" 2>/dev/null || true
  if [ "${TERMINADO:-0}" != 1 ]; then
    registrar_fin false "El respaldo se interrumpió (código $codigo) antes de terminar."
  fi
}
trap terminar EXIT

exec 9>/run/tramites-respaldo.lock
if ! flock -n 9; then echo "Ya hay un respaldo en curso."; exit 1; fi

mkdir -p "$RESPALDO_DIR" && chmod 700 "$RESPALDO_DIR"
registrar_inicio
echo "Respaldo $F → $DESTINO"

# 1. Espacio libre: al menos el doble del último respaldo (o 1 GB si es el primero).
ULTIMO_DUMP=$(find "$RESPALDO_DIR" -mindepth 2 -maxdepth 2 -name base.dump -printf '%T@ %s\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2)
NECESARIO=$(( ${ULTIMO_DUMP:-0} * 2 )); [ "$NECESARIO" -lt 1073741824 ] && NECESARIO=1073741824
LIBRE=$(df --output=avail -B1 "$RESPALDO_DIR" | tail -1 | tr -d ' ')
if [ "$LIBRE" -lt "$NECESARIO" ]; then
  echo "ERROR: espacio libre insuficiente en $RESPALDO_DIR ($((LIBRE / 1048576)) MB; se necesitan $((NECESARIO / 1048576)) MB)."
  TERMINADO=1; registrar_fin false "Espacio libre insuficiente en $RESPALDO_DIR: $((LIBRE / 1048576)) MB."
  exit 1
fi

mkdir -p "$TEMPORAL"

# 2. Base de datos.
# «| cat»: en el NAS debe escribir root; postgres no tiene permiso sobre la carpeta y falla con «Stale file handle».
if sudo -u postgres pg_dump -Fc -d "$RESPALDO_BASE" | cat > "$TEMPORAL/base.dump" && pg_restore --list "$TEMPORAL/base.dump" >/dev/null; then
  echo "Base: $(du -h "$TEMPORAL/base.dump" | cut -f1)"; BASE_OK=1
else
  ERRORES+=("copia de la base")
fi

# 3. Configuración del servidor (sin secretos salvo que RESPALDO_INCLUIR_ENV=1).
CONFIG=()
for r in /etc/nginx/sites-available/tramites /etc/nginx/sites-available/tramites-* /etc/systemd/system/tramites* \
         /opt/tramites/bin /etc/fstab /etc/default/tramites-respaldo; do
  [ -e "$r" ] && CONFIG+=("$r")
done
[ "$RESPALDO_INCLUIR_ENV" = 1 ] && [ -e "$RESPALDO_APP_DIR/.env" ] && CONFIG+=("$RESPALDO_APP_DIR/.env")
if [ ${#CONFIG[@]} -gt 0 ]; then
  tar czf "$TEMPORAL/configuracion.tar.gz" --absolute-names "${CONFIG[@]}" 2>/dev/null || ERRORES+=("copia de la configuración")
fi

# 4. Inventario de documentos del NAS (metadatos) y copia opcional de los documentos.
ALMACEN=$(grep -E '^ALMACEN_LOCAL_DIR=' "$RESPALDO_APP_DIR/.env" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d "\"' ")
DOCS_ARCHIVOS="-"; DOCS_BYTES="-"
if [ "$RESPALDO_INVENTARIO_NAS" = 1 ] || [ "$RESPALDO_DOCUMENTOS" = 1 ]; then
  if [ -z "$ALMACEN" ] || ! timeout 30 test -d "$ALMACEN/documentos"; then
    ERRORES+=("el NAS no responde en ${ALMACEN:-<ALMACEN_LOCAL_DIR sin definir>}")
  fi
fi
if [ "$RESPALDO_INVENTARIO_NAS" = 1 ] && [ -n "$ALMACEN" ] && timeout 30 test -d "$ALMACEN/documentos"; then
  if timeout 3600 find "$ALMACEN" -type f -printf '%P\t%s\t%TY-%Tm-%Td %TH:%TM\n' > "$TEMPORAL/inventario-nas.tsv"; then
    DOCS_ARCHIVOS=$(wc -l < "$TEMPORAL/inventario-nas.tsv")
    DOCS_BYTES=$(awk -F'\t' '{s+=$2} END {printf "%.0f", s}' "$TEMPORAL/inventario-nas.tsv")
    gzip -9 "$TEMPORAL/inventario-nas.tsv"
  else
    rm -f "$TEMPORAL/inventario-nas.tsv"; ERRORES+=("inventario del NAS")
  fi
fi
if [ "$RESPALDO_DOCUMENTOS" = 1 ] && [ -n "$ALMACEN" ] && timeout 30 test -d "$ALMACEN/documentos"; then
  mkdir -p "$RESPALDO_DIR/documentos"
  ANTERIOR=$(find "$RESPALDO_DIR/documentos" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort | tail -1)
  if rsync -a --delete --exclude 'documentos/derivados/' --exclude 'documentos/_subidas/' \
       ${ANTERIOR:+--link-dest="$ANTERIOR"} "$ALMACEN/" "$RESPALDO_DIR/documentos/$F/"; then
    echo "Documentos copiados en $RESPALDO_DIR/documentos/$F"
  else
    ERRORES+=("copia de los documentos del NAS")
  fi
fi

# 5. Manifiesto y huellas.
COMMIT=$(cat /opt/tramites/.desplegado 2>/dev/null || echo "desconocido")
{
  echo "Respaldo de la plataforma"
  echo "fecha=$(date '+%F %T %Z')"
  echo "servidor=$(hostname)"
  echo "commit_desplegado=$COMMIT"
  echo "postgresql=$(psql_base -c 'SHOW server_version' 2>/dev/null)"
  echo "base=$RESPALDO_BASE"
  echo "tablas=$(psql_base -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'" 2>/dev/null)"
  echo "filas_aprox=$(psql_base -c 'SELECT coalesce(sum(n_live_tup),0)::bigint FROM pg_stat_user_tables' 2>/dev/null)"
  echo "base_dump_bytes=$(stat -c %s "$TEMPORAL/base.dump" 2>/dev/null || echo 0)"
  echo "nas=$ALMACEN"
  echo "nas_archivos=$DOCS_ARCHIVOS"
  echo "nas_bytes=$DOCS_BYTES"
  echo "documentos_copiados=$RESPALDO_DOCUMENTOS"
  echo "incluye_env=$RESPALDO_INCLUIR_ENV"
  echo "errores=${ERRORES[*]:-ninguno}"
} > "$TEMPORAL/manifiesto.txt"
( cd "$TEMPORAL" && sha256sum -- * > SHA256SUMS )
chmod 600 "$TEMPORAL"/*

[ -e "$DESTINO" ] && { echo "ERROR: ya existe $DESTINO"; exit 1; }
mv "$TEMPORAL" "$DESTINO"
echo "Copia lista en $DESTINO"

# 6. Retención: se borran las copias de más de N días, pero siempre quedan las M más recientes.
#    Si la copia de la base de hoy falló, no se borra nada.
[ "${BASE_OK:-0}" = 1 ] || COPIAS=()
[ "${BASE_OK:-0}" = 1 ] && mapfile -t COPIAS < <(find "$RESPALDO_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort -r)
for ((i = RESPALDO_MINIMO_COPIAS; i < ${#COPIAS[@]}; i++)); do
  c="${COPIAS[$i]}"
  if [ -n "$(find "$c" -maxdepth 0 -mtime +"$RESPALDO_RETENCION_DIAS")" ]; then rm -rf -- "$c"; echo "Borrada copia vieja $c"; fi
done
if [ "${BASE_OK:-0}" = 1 ] && [ -d "$RESPALDO_DIR/documentos" ]; then
  mapfile -t COPIAS < <(find "$RESPALDO_DIR/documentos" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort -r)
  for ((i = RESPALDO_MINIMO_COPIAS; i < ${#COPIAS[@]}; i++)); do
    c="${COPIAS[$i]}"
    if [ -n "$(find "$c" -maxdepth 0 -mtime +"$RESPALDO_RETENCION_DIAS")" ]; then rm -rf -- "$c"; fi
  done
fi

# 7. Copia externa (nube), solo si está configurada.
NUBE="sin copia externa"
if [ -n "$RESPALDO_NUBE_MODO" ] && [ -n "$RESPALDO_NUBE_DESTINO" ]; then
  case "$RESPALDO_NUBE_MODO" in
    rsync)
      SSH="ssh -i $RESPALDO_NUBE_LLAVE -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30"
      if rsync -a -e "$SSH" "$DESTINO" "$RESPALDO_NUBE_DESTINO/" \
         && { [ "$RESPALDO_NUBE_DOCUMENTOS" != 1 ] || [ "$RESPALDO_DOCUMENTOS" != 1 ] || rsync -a --delete -e "$SSH" "$RESPALDO_DIR/documentos/$F/" "$RESPALDO_NUBE_DESTINO/documentos-actual/"; }; then
        NUBE="copiado a $RESPALDO_NUBE_DESTINO"
      else
        ERRORES+=("copia externa (rsync)")
      fi ;;
    rclone)
      if rclone copy "$DESTINO" "$RESPALDO_NUBE_DESTINO/$F" \
         && { [ "$RESPALDO_NUBE_DOCUMENTOS" != 1 ] || [ "$RESPALDO_DOCUMENTOS" != 1 ] || rclone sync "$RESPALDO_DIR/documentos/$F" "$RESPALDO_NUBE_DESTINO/documentos-actual"; }; then
        NUBE="copiado a $RESPALDO_NUBE_DESTINO"
      else
        ERRORES+=("copia externa (rclone)")
      fi ;;
    *) ERRORES+=("RESPALDO_NUBE_MODO no válido: $RESPALDO_NUBE_MODO") ;;
  esac
fi

DURACION=$(( $(date +%s) - INICIO ))
TAM=$(du -sh "$DESTINO" | cut -f1)
LIBRE_MB=$(( $(df --output=avail -B1 "$RESPALDO_DIR" | tail -1 | tr -d ' ') / 1048576 ))
COPIAS_N=$(find "$RESPALDO_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*' | wc -l)
if [ ${#ERRORES[@]} -eq 0 ]; then
  RESUMEN="Copia $F ($TAM) en $DESTINO, verificada; documentos del NAS inventariados: $DOCS_ARCHIVOS; $NUBE; $COPIAS_N copias guardadas; libres $LIBRE_MB MB; $DURACION s."
  echo "$RESUMEN"; TERMINADO=1; registrar_fin true "$RESUMEN"; exit 0
else
  RESUMEN="Copia $F con fallas en: ${ERRORES[*]}. Lo demás quedó en $DESTINO; $NUBE; libres $LIBRE_MB MB."
  echo "ERROR: $RESUMEN"; TERMINADO=1; registrar_fin false "$RESUMEN"; exit 1
fi
