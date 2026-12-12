#!/bin/bash
# Prueba que el último respaldo de la base se puede restaurar. NO toca la base de producción:
# crea una base temporal "tramites_prueba_restauracion", restaura ahí, compara y la borra.
# Uso (como root): probar-restauracion.sh [carpeta-de-respaldos]    (por defecto /var/backups/tramites)
# Mide cuánto tarda la restauración y deja el resultado en Administración → Procesos programados
# («Prueba de restauración»). Lo corre solo, una vez al mes, tramites-prueba-restauracion.timer; si falla,
# systemd avisa por correo a TI (OnFailure=tramites-falla@).
set -euo pipefail

ID_EJECUCION="restauracion-$(date +%Y%m%d-%H%M%S)-$$"
registrar() {  # registrar <ok:true|false> <resumen>
  sudo -u postgres psql -X -q -At -d tramites -v id="$ID_EJECUCION" -v ok="$1" -v resumen="$2" -v segundos="$SEGUNDOS" <<'SQL' >/dev/null 2>&1 || true
INSERT INTO "EjecucionProceso" (id, proceso, origen, inicio, fin, ok, resumen)
VALUES (:'id', 'prueba-restauracion', 'programado', now() - make_interval(secs => :'segundos'::int), now(), (:'ok')::boolean, :'resumen');
SQL
}
SEGUNDOS=0
trap 'c=$?; [ "$c" -ne 0 ] && [ "${REGISTRADO:-0}" != 1 ] && registrar false "La prueba de restauración falló (código $c)."' EXIT

CARPETA="${1:-/var/backups/tramites}"
TEMPORAL=tramites_prueba_restauracion
DUMP=$(find "$CARPETA" -maxdepth 2 -name '*.dump' -printf '%T@ %p\n' | sort -n | tail -1 | cut -d' ' -f2-)
if [ -z "$DUMP" ]; then echo "No hay respaldos .dump en $CARPETA"; exit 1; fi
INICIO=$(date +%s)
echo "Respaldo: $DUMP ($(du -h "$DUMP" | cut -f1), $(date -r "$DUMP" '+%F %T'))"

sudo -u postgres dropdb --if-exists "$TEMPORAL"
sudo -u postgres createdb "$TEMPORAL"
trap 'c=$?; sudo -u postgres dropdb --if-exists "$TEMPORAL" >/dev/null 2>&1 || true; [ "$c" -ne 0 ] && [ "${REGISTRADO:-0}" != 1 ] && registrar false "La prueba de restauración falló (código $c)."' EXIT

# El archivo lo abre root (los respaldos tienen permiso 600) y se lo pasa a pg_restore por la entrada estándar.
# pg_restore puede avisar de roles u objetos que no existen en la base temporal; lo que importa es el resultado.
sudo -u postgres pg_restore --no-owner --no-privileges -d "$TEMPORAL" < "$DUMP" 2>"/tmp/restauracion-avisos.txt" || true
SEGUNDOS=$(( $(date +%s) - INICIO ))
echo "Restauración: $SEGUNDOS s"
echo "Avisos de pg_restore: $(wc -l < /tmp/restauracion-avisos.txt) líneas (ver /tmp/restauracion-avisos.txt)"

contar() { sudo -u postgres psql -At -d "$1" -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'"; }
filas() {
  sudo -u postgres psql -At -d "$1" -c "ANALYZE" >/dev/null
  sudo -u postgres psql -At -d "$1" -c "SELECT coalesce(sum(n_live_tup),0)::bigint FROM pg_stat_user_tables"
}
T_PROD=$(contar tramites); T_REST=$(contar "$TEMPORAL")
F_PROD=$(filas tramites); F_REST=$(filas "$TEMPORAL")
echo "Tablas:  producción=$T_PROD  restaurada=$T_REST"
echo "Filas:   producción=$F_PROD  restaurada=$F_REST   (pueden diferir un poco: la producción sigue recibiendo datos)"
RESUMEN="$(basename "$DUMP") ($(du -h "$DUMP" | cut -f1), $(date -r "$DUMP" '+%F %T')) restaurado en $SEGUNDOS s en una base temporal: tablas $T_REST de $T_PROD, filas $F_REST de $F_PROD."
if [ "$T_PROD" = "$T_REST" ] && [ "$T_REST" -gt 0 ]; then
  echo "RESULTADO: el respaldo se restauró con todas sus tablas."
  REGISTRADO=1; registrar true "$RESUMEN"
else
  echo "RESULTADO: REVISAR, el número de tablas no coincide."
  REGISTRADO=1; registrar false "REVISAR: $RESUMEN"; exit 1
fi
