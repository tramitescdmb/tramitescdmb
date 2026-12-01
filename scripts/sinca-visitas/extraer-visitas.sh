#!/bin/bash
# Coordenadas de visita y última etapa de las solicitudes de SINCA — vía sqlplus.
#
# Corre en el servidor Oracle (host `martin`, 192.168.7.40, Oracle 10g). SOLO LECTURA:
# solo hace SELECT sobre C.NCA_VISITA, C.NCA_SOLICITUDEDO y C.NCA_ESTADOS.
#
# Deja el archivo /root/visitas-sinca-AAAAMMDD.txt con una línea por registro:
#   V|nroSolicitud|fechaVisita|latGrados|latMin|latSeg|lonGrados|lonMin|lonSeg|altitud
#   E|nroSolicitud|etapa|fecha
# y, si se definen SINCA_VISITAS_URL y FONDO_INGEST_TOKEN, lo sube a la plataforma
# (POST https://<plataforma>/api/historico-sinca/visitas), que reemplaza la carga anterior.
#
# Uso (como root en martin):
#   FONDO_ORACLE_USER=… FONDO_ORACLE_PASSWORD=… bash extraer-visitas.sh   # solo genera el archivo
#   SINCA_VISITAS_URL="https://192.168.7.61/api/historico-sinca/visitas" \
#   FONDO_INGEST_TOKEN="…" FONDO_ORACLE_USER=… FONDO_ORACLE_PASSWORD=… bash extraer-visitas.sh   # genera y sube
#
# Las credenciales de Oracle NO están en el script: se pasan por variables
#   export FONDO_ORACLE_USER=…  FONDO_ORACLE_PASSWORD=…
# Solo se exportan número de solicitud, fecha, coordenadas y altitud de la visita
# (nada de funcionario, quién atendió, observaciones ni documentos).

set -eu

ORA_USER="${FONDO_ORACLE_USER:?falta FONDO_ORACLE_USER (usuario de solo lectura)}"
ORA_PASS="${FONDO_ORACLE_PASSWORD:?falta FONDO_ORACLE_PASSWORD}"
ORA_HOST="${FONDO_ORACLE_HOST:-192.168.7.40}"
ORA_PORT="${FONDO_ORACLE_PORT:-1521}"
ORA_SID="${FONDO_ORACLE_SID:-P}"
SCHEMA="${FONDO_ORACLE_SCHEMA:-C}"
# Nombre de la etapa (NCA_ESTADOS.DESCRIPCION_EST) y fecha en que entró (NCA_SOLICITUDEDO.FECHAASIGNA_RGS).
ETAPA_NOMBRE_COL="${SINCA_ETAPA_NOMBRE_COL:-DESCRIPCION_EST}"
ETAPA_FECHA_COL="${SINCA_ETAPA_FECHA_COL:-FECHAASIGNA_RGS}"
SALIDA="${SINCA_VISITAS_SALIDA:-/root/visitas-sinca-$(date +%Y%m%d).txt}"

CONN="${ORA_USER}/${ORA_PASS}@(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=${ORA_HOST})(PORT=${ORA_PORT}))(CONNECT_DATA=(SID=${ORA_SID})))"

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

# c(col): valor como texto, sin el separador.
c() { printf "REPLACE(TO_CHAR(%s),'|',' ')" "$1"; }
if [ -n "$ETAPA_FECHA_COL" ]; then FECHA_ETAPA="TO_CHAR(s.${ETAPA_FECHA_COL},'YYYY-MM-DD HH24:MI:SS')"; else FECHA_ETAPA="''"; fi

"$SQLPLUS" -s -L "$CONN" > "$SALIDA" <<SQL
set pagesize 0
set feedback off
set heading off
set verify off
set echo off
set linesize 4000
set trimspool on
set trimout on
set tab off
alter session set nls_numeric_characters = '.,';
whenever sqlerror exit sql.sqlcode

-- Todas las visitas con latitud y longitud (una solicitud puede tener varias).
select 'V|' || v.NROSOLICITUD_SOL
  || '|' || to_char(v.FECHAVISITA_VIS, 'YYYY-MM-DD HH24:MI:SS')
  || '|' || $(c v.LATGRADOS_VIS) || '|' || $(c v.LATMIN_VIS) || '|' || $(c v.LATSEG_VIS)
  || '|' || $(c v.LONGRADOS_VIS) || '|' || $(c v.LONGMIN_VIS) || '|' || $(c v.LONGSEG_VIS)
  || '|' || $(c v.ALTITUD_VIS)
from ${SCHEMA}.NCA_VISITA v
where v.LATGRADOS_VIS is not null and v.LONGRADOS_VIS is not null
order by v.NROSOLICITUD_SOL, v.FECHAVISITA_VIS;

-- Última etapa: registro con mayor ID_RGS de cada solicitud.
select 'E|' || s.NROSOLICITUD_SOL || '|' || $(c "e.${ETAPA_NOMBRE_COL}") || '|' || ${FECHA_ETAPA}
from ${SCHEMA}.NCA_SOLICITUDEDO s
join ${SCHEMA}.NCA_ESTADOS e on e.ESTADO_EST = s.ESTADO_EST
where s.ID_RGS = (select max(x.ID_RGS) from ${SCHEMA}.NCA_SOLICITUDEDO x where x.NROSOLICITUD_SOL = s.NROSOLICITUD_SOL);

exit
SQL

V=$(grep -c '^V|' "$SALIDA" || true)
E=$(grep -c '^E|' "$SALIDA" || true)
echo "Archivo: $SALIDA"
echo "Visitas con coordenadas: $V · Etapas: $E"
if grep -qv '^[VE]|' "$SALIDA"; then
  echo "Aviso: el archivo tiene líneas que no son V| ni E| (mensajes de sqlplus):"
  grep -v '^[VE]|' "$SALIDA" | head -5
fi

if [ -n "${SINCA_VISITAS_URL:-}" ] && [ -n "${FONDO_INGEST_TOKEN:-}" ]; then
  echo "Subiendo a $SINCA_VISITAS_URL …"
  # -k: la plataforma usa un certificado propio mientras no haya dominio.
  curl -sS -k --connect-timeout 20 --max-time 300 -X POST "$SINCA_VISITAS_URL" \
    -H "Authorization: Bearer $FONDO_INGEST_TOKEN" -H "Content-Type: text/plain; charset=utf-8" \
    -H "Expect:" --data-binary "@$SALIDA"
  echo
else
  echo "No se subió (faltan SINCA_VISITAS_URL o FONDO_INGEST_TOKEN). Para cargarlo en la VM:"
  echo "  npm run sinca:visitas -- $SALIDA"
fi
