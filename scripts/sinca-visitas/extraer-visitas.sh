#!/bin/bash
# Coordenadas de visita y última etapa de las solicitudes de SINCA — vía sqlplus.
#
# Corre en el servidor Oracle (host `martin`, 192.168.7.40, Oracle 10g). SOLO LECTURA:
# transacción READ ONLY y solo SELECT sobre C.NCA_VISITA, C.NCA_SOLICITUDEDO y C.NCA_ESTADOS.
#
# Deja el archivo /root/visitas-sinca-AAAAMMDD.txt con una línea por registro:
#   V|nroSolicitud|fechaVisita|latGrados|latMin|latSeg|lonGrados|lonMin|lonSeg|altitud|esUltima(S/N)
#   E|nroSolicitud|etapa|fechaEntrada
#   FIN|cantidadV|cantidadE
# El archivo solo queda si la consulta terminó bien y las cantidades cuadran; si algo
# falla no se deja ningún archivo a medias. Se carga en la VM con `npm run sinca:visitas`.
#
# Solo se exportan número de solicitud, fecha, coordenadas y altitud de la visita
# (nada de funcionario, quién atendió, observaciones ni documentos).
#
# Uso (como root en martin):
#   bash extraer-visitas.sh
# Pide usuario y clave de Oracle sin mostrarlos (o los toma de FONDO_ORACLE_USER y
# FONDO_ORACLE_PASSWORD si ya están en el entorno). La clave no pasa por la línea de
# comandos de sqlplus: se envía por la entrada estándar.

set -eu
umask 077

ORA_HOST="192.168.7.40"
ORA_PORT="1521"
ORA_SID="P"
SALIDA="/root/visitas-sinca-$(date +%Y%m%d).txt"

if [ -z "${FONDO_ORACLE_USER:-}" ]; then read -r -p "Usuario de Oracle (solo lectura): " FONDO_ORACLE_USER; fi
if [ -z "${FONDO_ORACLE_PASSWORD:-}" ]; then read -r -s -p "Clave de Oracle: " FONDO_ORACLE_PASSWORD; echo; fi
[ -n "$FONDO_ORACLE_USER" ] && [ -n "$FONDO_ORACLE_PASSWORD" ] || { echo "Faltan usuario o clave de Oracle."; exit 1; }

SQLPLUS="$(command -v sqlplus || true)"
if [ -z "$SQLPLUS" ]; then
  for d in /u01/app/oracle/product/*/*/bin /u01/app/oracle/product/*/bin /opt/oracle/*/bin; do
    if [ -x "$d/sqlplus" ]; then SQLPLUS="$d/sqlplus"; ORACLE_HOME="${d%/bin}"; break; fi
  done
fi
[ -n "$SQLPLUS" ] || { echo "No encuentro sqlplus."; exit 1; }
[ -n "${ORACLE_HOME:-}" ] || ORACLE_HOME="$(cd "$(dirname "$SQLPLUS")/.." && pwd)"
export ORACLE_HOME
export LD_LIBRARY_PATH="$ORACLE_HOME/lib:${LD_LIBRARY_PATH:-}"
# Texto en UTF-8 (tildes en los nombres de etapa).
export NLS_LANG="AMERICAN_AMERICA.AL32UTF8"

TMP="$(mktemp /root/visitas-sinca.XXXXXX)"
trap 'rm -f "$TMP"' EXIT

# Valor como texto, sin el separador ni saltos de línea.
LIMPIO="REPLACE(REPLACE(REPLACE(TO_CHAR(%s),'|',' '),CHR(13),' '),CHR(10),' ')"
c() { printf "$LIMPIO" "$1"; }

set +e
{
  cat <<'SQL'
whenever sqlerror exit failure rollback
whenever oserror exit failure
set define off
set pagesize 0
set feedback off
set heading off
set verify off
set echo off
set linesize 4000
set trimspool on
set trimout on
set tab off
SQL
  # CONNECT por la entrada estándar: la clave no aparece en la lista de procesos.
  printf 'connect %s/"%s"@(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=%s)(PORT=%s))(CONNECT_DATA=(SID=%s)))\n' \
    "$FONDO_ORACLE_USER" "$FONDO_ORACLE_PASSWORD" "$ORA_HOST" "$ORA_PORT" "$ORA_SID"
  cat <<SQL
alter session set nls_numeric_characters = '.,';
set transaction read only;

-- Todas las visitas con latitud y longitud. esUltima = S si es la visita más reciente de la
-- solicitud (calculada sobre TODAS sus visitas, tengan o no coordenadas).
select 'V|' || NROSOLICITUD_SOL
  || '|' || to_char(FECHAVISITA_VIS, 'YYYY-MM-DD HH24:MI:SS')
  || '|' || $(c LATGRADOS_VIS) || '|' || $(c LATMIN_VIS) || '|' || $(c LATSEG_VIS)
  || '|' || $(c LONGRADOS_VIS) || '|' || $(c LONGMIN_VIS) || '|' || $(c LONGSEG_VIS)
  || '|' || $(c ALTITUD_VIS)
  || '|' || case when FECHAVISITA_VIS = ULTIMA then 'S' else 'N' end
from (
  select v.NROSOLICITUD_SOL, v.FECHAVISITA_VIS, v.LATGRADOS_VIS, v.LATMIN_VIS, v.LATSEG_VIS,
         v.LONGRADOS_VIS, v.LONGMIN_VIS, v.LONGSEG_VIS, v.ALTITUD_VIS,
         max(v.FECHAVISITA_VIS) over (partition by v.NROSOLICITUD_SOL) as ULTIMA
  from C.NCA_VISITA v
)
where LATGRADOS_VIS is not null and LONGRADOS_VIS is not null
order by NROSOLICITUD_SOL, FECHAVISITA_VIS;

-- Última etapa: registro con mayor ID_RGS de cada solicitud.
select 'E|' || s.NROSOLICITUD_SOL || '|' || $(c e.DESCRIPCION_EST)
  || '|' || to_char(s.FECHAASIGNA_RGS, 'YYYY-MM-DD HH24:MI:SS')
from C.NCA_SOLICITUDEDO s
join C.NCA_ESTADOS e on e.ESTADO_EST = s.ESTADO_EST
where s.ID_RGS = (select max(x.ID_RGS) from C.NCA_SOLICITUDEDO x where x.NROSOLICITUD_SOL = s.NROSOLICITUD_SOL);

-- Cierre con las cantidades esperadas (mismas condiciones que arriba).
select 'FIN|'
  || (select count(*) from C.NCA_VISITA where LATGRADOS_VIS is not null and LONGRADOS_VIS is not null)
  || '|'
  || (select count(*) from C.NCA_SOLICITUDEDO s join C.NCA_ESTADOS e on e.ESTADO_EST = s.ESTADO_EST
      where s.ID_RGS = (select max(x.ID_RGS) from C.NCA_SOLICITUDEDO x where x.NROSOLICITUD_SOL = s.NROSOLICITUD_SOL))
from dual;

rollback;
exit success
SQL
} | "$SQLPLUS" -s -L /nolog > "$TMP"
ESTADO=$?
set -e

fallar() {
  echo "ERROR: $1"
  echo "Primeras líneas de la salida de sqlplus:"
  grep -v '^[VE]|' "$TMP" | head -10
  exit 1
}

[ "$ESTADO" -eq 0 ] || fallar "sqlplus terminó con error (código $ESTADO). No se dejó ningún archivo."

# Quitar líneas vacías y comprobar que todo sea V|, E| o FIN|.
sed -i '/^[[:space:]]*$/d' "$TMP"
DESCONOCIDAS=$(grep -cv '^\(V\|E\|FIN\)|' "$TMP" || true)
[ "$DESCONOCIDAS" -eq 0 ] || fallar "hay $DESCONOCIDAS líneas que no son de datos."
[ "$(grep -c '^FIN|' "$TMP" || true)" -eq 1 ] && tail -n 1 "$TMP" | grep -q '^FIN|' || fallar "falta la línea final FIN."

V=$(grep -c '^V|' "$TMP" || true)
E=$(grep -c '^E|' "$TMP" || true)
S=$(grep -c '^V|.*|S$' "$TMP" || true)
FIN_V=$(tail -n 1 "$TMP" | cut -d'|' -f2)
FIN_E=$(tail -n 1 "$TMP" | cut -d'|' -f3)
[ "$V" -gt 0 ] && [ "$E" -gt 0 ] || fallar "el archivo no trae visitas o etapas (V=$V, E=$E)."
[ "$V" = "$FIN_V" ] && [ "$E" = "$FIN_E" ] || fallar "las cantidades no cuadran (V=$V/$FIN_V, E=$E/$FIN_E)."

mv "$TMP" "$SALIDA"
trap - EXIT
echo "Archivo: $SALIDA"
echo "Visitas con coordenadas: $V (última visita de la solicitud: $S) · Etapas: $E"
echo "Para cargarlo, copiarlo a la VM y correr allí:"
echo "  npm run sinca:visitas -- /ruta/$(basename "$SALIDA")"
