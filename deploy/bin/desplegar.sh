#!/bin/bash
# Despliega la plataforma en la VM.
# Uso: desplegar.sh [rama]    (sin argumento: la rama en uso; si no hay rama, main)
# Instalar en /opt/tramites/bin/ (ver deploy/bin/INSTALAR.md). Corre como root.
#
# Lo que hace: baja el código, copia la base, reinstala dependencias si hace falta, aplica los
# cambios de la base (prisma db push, sin perder datos), compila, reinicia y comprueba la plataforma.
# Si algo falla, vuelve a la versión anterior y deja anotado el commit que falló para que el
# despliegue automático no lo reintente hasta que llegue uno nuevo. El último commit desplegado con
# éxito queda en /opt/tramites/.desplegado; si el despliegue se interrumpe (Ctrl+C, corte), el
# automático lo reintenta en el siguiente ciclo.
# Con AUTOMATICO=1 (lo pone auto-desplegar.sh) NO se despliegan cambios del esquema de la base: quedan
# pendientes (termina bien, sin el aviso de falla) y se envía UN correo «Actualización pendiente» al administrador.
set -euo pipefail

APP=/opt/tramites/app
ESTADO=/opt/tramites
RESPALDOS=/var/backups/tramites
REGISTROS=/var/log/tramites
cd "$APP"

exec 9>/var/lock/tramites-desplegar.lock
if ! flock -n 9; then echo "Ya hay un despliegue en curso."; exit 1; fi

git_app() { sudo -u tramites git "$@"; }

ACTUAL=$(git_app rev-parse --abbrev-ref HEAD)
if [ "$ACTUAL" = "HEAD" ]; then ACTUAL=main; fi
RAMA="${1:-$ACTUAL}"
# ANTES = último commit desplegado con éxito (no el HEAD: si un despliegue se interrumpió, HEAD ya
# apunta al commit nuevo pero la plataforma sigue con la compilación vieja).
ANTES=$(cat "$ESTADO/.desplegado" 2>/dev/null || git_app rev-parse HEAD)
git_app fetch origin "$RAMA"
DESPUES=$(git_app rev-parse FETCH_HEAD)
# Cualquier fallo a partir de aquí (copia de la base, npm ci...) anota el commit para que el automático
# no lo reintente cada 5 minutos. Una interrupción (Ctrl+C, kill: código >= 128) NO se anota: se reintenta.
TEMPORAL=""
trap 'rc=$?; [ -z "$TEMPORAL" ] || rm -rf "$TEMPORAL"; if [ "$rc" -ne 0 ] && [ "$rc" -lt 128 ]; then echo "$DESPUES" > "$ESTADO/.despliegue-fallido"; fi' EXIT

CAMBIA_ESQUEMA=0
if ! git_app diff --quiet "$ANTES" "$DESPUES" -- prisma/schema.prisma; then CAMBIA_ESQUEMA=1; fi
if [ "$CAMBIA_ESQUEMA" = 1 ] && [ "${AUTOMATICO:-0}" = 1 ]; then
  # No es una falla: queda pendiente de instalar a mano. La plataforma sigue con la versión anterior.
  # Se avisa una sola vez por cada versión instalada (los commits siguientes no repiten el correo) y el
  # temporizador termina bien, para que no llegue el correo de «falló un proceso».
  echo "$DESPUES" > "$ESTADO/.despliegue-fallido"
  echo "El cambio ${DESPUES:0:8} modifica el esquema de la base: queda pendiente; se despliega a mano con: sudo $ESTADO/bin/desplegar.sh $RAMA"
  if [ "$(cat "$ESTADO/.esquema-avisado" 2>/dev/null || true)" != "$ANTES" ]; then
    SECRETO=$(grep -E '^CRON_SECRET=' "$APP/.env" | head -n1 | cut -d= -f2- | tr -d '"'"'"'\r')
    if curl -fsS -m 60 -X POST -H "Authorization: Bearer $SECRETO" \
        "http://127.0.0.1:3000/api/sistema/aviso-falla?unidad=tramites-auto-desplegar.service&tipo=esquema&commit=${DESPUES:0:12}&rama=$RAMA" >/dev/null; then
      echo "$ANTES" > "$ESTADO/.esquema-avisado"
    else
      echo "No se pudo enviar el aviso de actualización pendiente."
    fi
  fi
  trap - EXIT
  exit 0
fi

instalar_dependencias() {
  local hash
  hash=$(sha256sum package-lock.json | cut -d' ' -f1)
  if [ ! -d node_modules ] || [ "$(cat "$ESTADO/.deps-hash" 2>/dev/null || true)" != "$hash" ]; then
    rm -f "$ESTADO/.deps-hash"
    sudo -u tramites bash -lc "cd $APP && npm ci" || return 1
    echo "$hash" > "$ESTADO/.deps-hash"
  fi
}

COPIA_NEXT=0   # 1 cuando ya se guardó la compilación actual en .next-anterior (solo entonces hay algo que restaurar)
volver_atras() {
  echo "$1"
  echo "$DESPUES" > "$ESTADO/.despliegue-fallido"
  git_app checkout -q -B "$ACTUAL" "$ANTES"
  instalar_dependencias
  rm -rf .next-nueva
  if [ "$COPIA_NEXT" = 1 ] && [ -d "$ESTADO/.next-anterior" ]; then
    rm -rf .next
    cp -a "$ESTADO/.next-anterior" .next
    chown -R tramites:tramites .next
  fi
  systemctl restart tramites
  exit 1
}

git_app checkout -q -B "$RAMA" "$DESPUES"
echo "Código: ${ANTES:0:8} -> ${DESPUES:0:8} ($RAMA)"

F=$(date -u +%Y%m%d-%H%M)
mkdir -p "$RESPALDOS" "$REGISTROS"
# La copia se genera y se verifica en el disco local y luego root la pasa al NAS, con reintentos. Si pg_dump escribe
# directo en el NAS falla con «Stale file handle» cuando tarda más de unos segundos: postgres no tiene permiso
# sobre esa carpeta. La copia local se borra siempre al terminar.
copiar_base() {
  local destino="$RESPALDOS/antes-desplegar-$F.dump" intento
  TEMPORAL=$(mktemp -d /var/tmp/tramites-desplegar.XXXXXX) || return 1
  sudo -u postgres pg_dump -Fc -d tramites > "$TEMPORAL/base.dump" || return 1
  sudo -u postgres pg_restore -f /dev/null < "$TEMPORAL/base.dump" || return 1
  for intento in 1 2 3 4 5; do
    if cp "$TEMPORAL/base.dump" "$destino" && chmod 600 "$destino" && cmp -s "$TEMPORAL/base.dump" "$destino"; then
      rm -rf "$TEMPORAL"; TEMPORAL=""
      return 0
    fi
    echo "La copia en $RESPALDOS falló (intento $intento de 5)."
    rm -f "$destino" || true
    sleep 15
  done
  return 1
}
copiar_base || volver_atras "ERROR al copiar la base de datos. Se vuelve a la versión anterior."

instalar_dependencias || volver_atras "ERROR al instalar las dependencias. Se vuelve a la versión anterior."

if [ "$CAMBIA_ESQUEMA" = 1 ]; then
  echo "Cambió prisma/schema.prisma: se aplica con prisma db push (sin --accept-data-loss: si pudiera perder datos, se detiene)."
  sudo -u tramites bash -lc "cd $APP && npx prisma db push" || volver_atras "ERROR al aplicar el cambio de esquema. Se vuelve a la versión anterior."
fi

# Se compila en .next-nueva (next.config.ts lee NEXT_DIST_DIR) y no encima de .next: la plataforma
# sigue atendiendo con la compilación en uso mientras dura la compilación. Compilar sobre .next con el
# servicio en marcha dejaba páginas en «Internal Server Error» («client reference manifest ... does
# not exist», sin pages/500.html) hasta el reinicio. Al terminar, se cambia la carpeta y se reinicia
# de inmediato.
rm -rf .next-nueva
if sudo -u tramites bash -lc "cd $APP && npx prisma generate >/dev/null && NEXT_DIST_DIR=.next-nueva npm run build" > "$REGISTROS/desplegar-$F.log" 2>&1 \
   && [ -f .next-nueva/BUILD_ID ]; then
  rm -rf "$ESTADO/.next-anterior"
  if [ -d .next ]; then mv .next "$ESTADO/.next-anterior"; COPIA_NEXT=1; fi
  mv .next-nueva .next
  systemctl restart tramites
  sleep 5
  CODIGO=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/login || true)
  echo "Plataforma: HTTP $CODIGO"
  if [ "$CODIGO" != "200" ]; then volver_atras "ERROR: la plataforma no respondió 200 al reiniciar. Se vuelve a la versión anterior."; fi
  echo "$DESPUES" > "$ESTADO/.desplegado"
  rm -f "$ESTADO/.despliegue-fallido" "$ESTADO/.esquema-avisado"
else
  volver_atras "ERROR en la compilación (ver $REGISTROS/desplegar-$F.log). Se vuelve a la versión anterior."
fi

# Copias previas a un despliegue: se conservan 60 días.
find "$RESPALDOS" -name 'antes-desplegar-*.dump' -mtime +60 -delete || true
find "$REGISTROS" -name 'desplegar-*.log' -mtime +60 -delete || true
