#!/bin/bash
# Copia a la plataforma las redes de monitoreo del Oracle de la CDMB: calidad del aire (CAI),
# corrientes (MDC) e hidrometeorología (RHC). Corre en el servidor Oracle, con sqlplus y curl.
# Solo consulta (SELECT). Repetirlo no duplica: el mismo día se reemplaza.
#
#   export RED_URL="https://<plataforma>/api/red-monitoreo/ingest"
#   export RED_TOKEN="…"            # el FONDO_INGEST_TOKEN de la plataforma
#   export RED_ORACLE_USER="…"      # cuenta de solo lectura
#   read -rs RED_ORACLE_PASSWORD; export RED_ORACLE_PASSWORD
#   export RED_DESDE=1979-01-01     # opcional; sin ella, los últimos 120 días
#   bash extraer-red-monitoreo.sh
#
# RED_SOLO_ARCHIVO=1 deja el resultado en ./red-monitoreo.txt y no envía nada.
#
# Automático (crontab): RED_CONF señala un archivo con esas variables, legible solo por su dueño.
# La plataforma decide si toca extraer: una vez al día o cuando alguien lo pide con el botón.
#
#   */10 * * * * RED_AUTOMATICO=1 RED_CONF=$HOME/.red-monitoreo.conf bash $HOME/extraer-red-monitoreo.sh >> $HOME/red-monitoreo.log 2>&1

set -eu

if [ -n "${RED_CONF:-}" ]; then
  [ -r "$RED_CONF" ] || { echo "No se puede leer $RED_CONF."; exit 1; }
  case "$(ls -l "$RED_CONF")" in
    -r?-------*) ;;
    *) echo "$RED_CONF debe ser legible solo por su dueño (chmod 600)."; exit 1 ;;
  esac
  . "$RED_CONF"
fi
AUTOMATICO="${RED_AUTOMATICO:-0}"

: "${RED_ORACLE_USER:?falta RED_ORACLE_USER}"
: "${RED_ORACLE_PASSWORD:?falta RED_ORACLE_PASSWORD}"
SOLO_ARCHIVO="${RED_SOLO_ARCHIVO:-0}"
if [ "$SOLO_ARCHIVO" != 1 ]; then
  : "${RED_URL:?falta RED_URL}"
  : "${RED_TOKEN:?falta RED_TOKEN}"
fi
DESDE="${RED_DESDE:-$(date -d '120 days ago' +%Y-%m-%d)}"
case "$DESDE" in
  [12][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]) ;;
  *) echo "RED_DESDE debe ser AAAA-MM-DD."; exit 1 ;;
esac
SID="${RED_ORACLE_SID:-P}"
ESQ="${RED_ORACLE_SCHEMA:-C}"
LINEAS="${RED_LINEAS:-10000}"

SQLPLUS="$(command -v sqlplus || true)"
if [ -z "$SQLPLUS" ]; then
  for d in /u01/app/oracle/product/*/*/bin /u01/app/oracle/product/*/bin; do
    if [ -x "$d/sqlplus" ]; then SQLPLUS="$d/sqlplus"; break; fi
  done
fi
[ -n "$SQLPLUS" ] || { echo "No se encuentra sqlplus."; exit 1; }
ORACLE_HOME="$(cd "$(dirname "$SQLPLUS")/.." && pwd)"
export ORACLE_HOME
export LD_LIBRARY_PATH="$ORACLE_HOME/lib:${LD_LIBRARY_PATH:-}"
export NLS_LANG=AMERICAN_AMERICA.AL32UTF8

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
chmod 700 "$TMP"

# La clave va por la entrada estándar (CONNECT), no en la línea de comandos: así no se ve con ps.
consultar() {
  {
    echo 'whenever sqlerror exit failure'
    printf 'connect %s/"%s"@(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=%s)(PORT=%s))(CONNECT_DATA=(SID=%s)))\n' \
      "$RED_ORACLE_USER" "$RED_ORACLE_PASSWORD" "${RED_ORACLE_HOST:-192.168.7.40}" "${RED_ORACLE_PORT:-1521}" "$SID"
    cat <<'SQL'
set pagesize 0 linesize 1000 trimspool on trimout on feedback off heading off verify off echo off tab off define off
alter session set nls_numeric_characters='.,';
set transaction read only;
SQL
    cat
  } | "$SQLPLUS" -s -L /nolog
}

DIA="DATE '$DESDE'"
limpio() { printf "TRANSLATE(%s,'|'||CHR(10)||CHR(13),'   ')" "$1"; }
cifra() { printf "CASE WHEN REGEXP_LIKE(%s,'^[0-9]*[.,]?[0-9]+\$') THEN TO_NUMBER(REPLACE(%s,',','.')) END" "$1" "$1"; }

enviar() { # $1 acción, $2 carga, $3 archivo
  curl -sS --connect-timeout 20 --max-time 180 -X POST "$RED_URL" -H "Authorization: Bearer $RED_TOKEN" \
    -H "Content-Type: text/plain" -H "Expect:" -H "X-Accion: $1" -H "X-Sync: $2" -H "X-Desde: $DESDE" --data-binary "@$3"
}
leer_sync() { sed -n 's/.*"sync":"\([^"]*\)".*/\1/p'; }

: > "$TMP/vacio"
SYNC=""
if [ "$AUTOMATICO" = 1 ]; then
  RESPUESTA="$(enviar turno "" "$TMP/vacio")"
  case "$RESPUESTA" in
    *'"sync"'*) ;;
    *) echo "$(date '+%Y-%m-%d %H:%M') La plataforma no respondió: revise RED_URL y RED_TOKEN."; exit 1 ;;
  esac
  SYNC="$(echo "$RESPUESTA" | leer_sync)"
  [ -n "$SYNC" ] || exit 0
  date '+%Y-%m-%d %H:%M'
fi
fallar() {
  echo "$1"
  if [ -n "$SYNC" ]; then
    printf '%s' "$1" > "$TMP/error"
    enviar fallar "$SYNC" "$TMP/error" > /dev/null || true
  fi
  exit 1
}

errores() { grep -E '^(ORA|SP2)-' "$TMP/salida" | head -3 || true; }

# Temperatura del agua medida en campo y altitud del punto. Con ellas y el oxígeno disuelto se calcula el porcentaje de saturación
# que pide el ICA7 del IDEAM; la plataforma calcula el ICA7 y los índices de contaminación (ICOMI, ICOMO, ICOSUS) al terminar la carga. No se usan ica_mue ni los ico*_mue.
CAMPO="SELECT m.codigo_mue, m.codigo_pun, TO_CHAR(m.fechatoma_mue,'YYYY-MM-DD') f, $(cifra d.valor_dca) t, $(cifra p.altitud_pun) alt
FROM $ESQ.mdc_datoscampo d, $ESQ.mdc_muestras m, $ESQ.mdc_puntos p
WHERE m.codigo_mue = d.codigo_mue AND p.codigo_pun = m.codigo_pun AND p.codigo_tip IN ('CAL','ORD') AND m.fechatoma_mue BETWEEN $DIA AND SYSDATE
AND d.sigla_sus = 'Temperatura agua'"

<<<<<<< HEAD
# Contaminantes del SVCA por hora (hora00_dep a hora23_dep; -999 es «sin dato»). La Resolución 2254 de 2017 evalúa los gases en 1 y 8 horas:
=======
# Gases del SVCA por hora (hora00_dep a hora23_dep; -999 es «sin dato»). La Resolución 2254 de 2017 los evalúa en 1 y 8 horas:
>>>>>>> origin/main
# de cada día se envía el mayor valor horario y el mayor promedio móvil de 8 horas, este con 6 horas válidas o más.
HORAS=""
for i in 00 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23; do
  HORAS="$HORAS
WHEN $((10#$i)) THEN d.hora${i}_dep"
done
<<<<<<< HEAD
HORARIO="SELECT d.codigo_est e, REPLACE(d.sigla_sus,'SVCA','') s, TRUNC(d.fecha_dep) + h.n * INTERVAL '1' HOUR t,
CASE WHEN CASE h.n$HORAS END > -900 THEN CASE h.n$HORAS END END v
FROM (SELECT x.*, ROW_NUMBER() OVER (PARTITION BY codigo_est, sigla_sus, TRUNC(fecha_dep) ORDER BY porcentaje_dep DESC, codigo_dep DESC, codigo_mud DESC) o
FROM $ESQ.cai_depurar x WHERE sigla_sus IN ('PM10SVCA','PM2.5SVCA','O3SVCA','NO2SVCA','SO2SVCA','COSVCA') AND prom_dep > -900 AND porcentaje_dep > 0
AND fecha_dep BETWEEN $DIA - 1 AND SYSDATE) d, (SELECT LEVEL - 1 n FROM dual CONNECT BY LEVEL <= 24) h WHERE d.o = 1"
MOVIL="OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '7' HOUR PRECEDING AND CURRENT ROW)"
GASES="SELECT e, s, t, v, CASE WHEN COUNT(v) $MOVIL >= 6 THEN AVG(v) $MOVIL END m FROM ($HORARIO)"

# Niveles de prevención, alerta y emergencia (artículos 10 y 11). x es el promedio en el tiempo de exposición de la tabla 4: 24 horas
# para PM10 y PM2.5 (18 horas válidas o más), 8 para ozono y CO, 1 para SO2 y NO2. a, b y c son las horas de las 48 siguientes que
# siguen en cada nivel o por encima. Se envía el mayor x de cada día y, por cada nivel alcanzado, las horas del día y el mayor de a, b o c.
MOVIL24="OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '23' HOUR PRECEDING AND CURRENT ROW)"
SIGUIENTES="OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '1' HOUR FOLLOWING AND INTERVAL '48' HOUR FOLLOWING)"
EXPOSICION="SELECT e, s, t, CASE WHEN s IN ('PM10','PM2.5') THEN CASE WHEN COUNT(v) $MOVIL24 >= 18 THEN AVG(v) $MOVIL24 END
WHEN s IN ('O3','CO') THEN CASE WHEN COUNT(v) $MOVIL >= 6 THEN AVG(v) $MOVIL END ELSE v END x,
DECODE(s,'PM10',155,'PM2.5',38,'O3',139,'SO2',198,'NO2',190,'CO',10820) p1,
DECODE(s,'PM10',255,'PM2.5',56,'O3',168,'SO2',487,'NO2',678,'CO',14255) p2,
DECODE(s,'PM10',355,'PM2.5',151,'O3',208,'SO2',798,'NO2',1222,'CO',17689) p3 FROM ($HORARIO)"
NIVELES="SELECT e, s, t, x, p1, p2, p3, COUNT(CASE WHEN ROUND(x) >= p1 THEN 1 END) $SIGUIENTES a,
COUNT(CASE WHEN ROUND(x) >= p2 THEN 1 END) $SIGUIENTES b, COUNT(CASE WHEN ROUND(x) >= p3 THEN 1 END) $SIGUIENTES c FROM ($EXPOSICION)"
=======
MOVIL="OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '7' HOUR PRECEDING AND CURRENT ROW)"
GASES="SELECT e, s, t, v, CASE WHEN COUNT(v) $MOVIL >= 6 THEN AVG(v) $MOVIL END m FROM (
SELECT d.codigo_est e, REPLACE(d.sigla_sus,'SVCA','') s, TRUNC(d.fecha_dep) + h.n * INTERVAL '1' HOUR t,
CASE WHEN CASE h.n$HORAS END > -900 THEN CASE h.n$HORAS END END v
FROM (SELECT x.*, ROW_NUMBER() OVER (PARTITION BY codigo_est, sigla_sus, TRUNC(fecha_dep) ORDER BY porcentaje_dep DESC, codigo_dep DESC, codigo_mud DESC) o
FROM $ESQ.cai_depurar x WHERE sigla_sus IN ('O3SVCA','NO2SVCA','SO2SVCA','COSVCA') AND prom_dep > -900 AND porcentaje_dep > 0 AND fecha_dep BETWEEN $DIA - 1 AND SYSDATE) d,
(SELECT LEVEL - 1 n FROM dual CONNECT BY LEVEL <= 24) h WHERE d.o = 1)"
>>>>>>> origin/main

# cai_depurar puede traer varias filas de la misma estación, sigla y día (la llave es codigo_dep, codigo_mud, sigla_sus). La
# plataforma conserva la última que recibe: con este orden queda la de más horas válidas y, si empatan, la de mayor codigo_dep.
echo "Consultando Oracle desde $DESDE..."
if ! consultar > "$TMP/salida" <<SQL
SELECT 'E|AIRE|'||codigo_est||'|'||$(limpio nombre_est)||'|'||$(limpio tipo_est)||'|'||munici_mun||'|'||coordx_est||'|'||coordy_est||'|'||$(limpio latitud_est)||'|'||$(limpio longitud_est)
FROM $ESQ.cai_estaciones_v2;
SELECT 'E|MDC|'||p.codigo_pun||'|'||$(limpio p.nombre_pun)||'|'||$(limpio t.nombre_tip)||'||'||p.coordx_pun||'|'||p.coordy_pun||'||'
FROM $ESQ.mdc_puntos p, $ESQ.mdc_tipopunto t WHERE t.codigo_tip = p.codigo_tip AND p.codigo_tip IN ('CAL','ORD');
SELECT 'E|RHC|'||e.codigo_est||'|'||$(limpio e.nombre_est)||'|'||$(limpio t.descri_tip)||'|'||e.codmun_est||'|'||e.coorplax_est||'|'||e.coorplay_est||'|'||
CASE WHEN e.latgrados_est IS NOT NULL THEN e.latgrados_est||' '||NVL(e.latmin_est,0)||' '||TO_CHAR(NVL(e.latseg_est,0),'FM90.000') END||'|'||
CASE WHEN e.longrados_est IS NOT NULL THEN ABS(e.longrados_est)||' '||NVL(e.longmin_est,0)||' '||TO_CHAR(NVL(e.longseg_est,0),'FM90.000') END
FROM $ESQ.rhc_estacion e, $ESQ.rhc_tipoest t WHERE t.tipo_tip(+) = e.tipo_est;
SELECT DISTINCT 'E|RHC|'||l.codigo_lim||'|||||||' FROM $ESQ.rhc_limnimet l
WHERE l.media_lim IS NOT NULL AND NOT EXISTS (SELECT 1 FROM $ESQ.rhc_estacion e WHERE e.codigo_est = l.codigo_lim);
SELECT 'E|RHC|A'||e.codigo_est||'|'||$(limpio e.nombre_est)||'|'||$(limpio e.tipo_est)||'|'||e.munici_mun||'|'||e.coordx_est||'|'||e.coordy_est||'|'||$(limpio e.latitud_est)||'|'||$(limpio e.longitud_est)
FROM $ESQ.cai_estaciones_v2 e WHERE EXISTS (SELECT 1 FROM $ESQ.cai_depurar d WHERE d.codigo_est = e.codigo_est AND d.sigla_sus IN ('TEMP','HUMR','PRECIP'));
SELECT 'D|AIRE|'||codigo_est||'|'||sigla_sus||'|'||TO_CHAR(fecha_dep,'YYYY-MM-DD')||'|'||
TO_CHAR(ROUND(CASE WHEN sigla_sus = 'PRECIP' THEN prom_dep * porcentaje_dep ELSE prom_dep END,3),'FM999999990.000')||'|'||porcentaje_dep||'|0'
FROM $ESQ.cai_depurar
WHERE fecha_dep BETWEEN $DIA AND SYSDATE AND prom_dep > -900 AND porcentaje_dep > 0
AND (sigla_sus IN ('TEMP','HUMR','PRECIP') OR REPLACE(sigla_sus,'SVCA','') IN ('PM2.5','PM10','O3','OZONO','NO2','SO2','CO'))
ORDER BY codigo_est, sigla_sus, fecha_dep, porcentaje_dep, codigo_dep, codigo_mud;
SELECT 'D|AIRE|'||e||'|'||s||'8H|'||TO_CHAR(TRUNC(t),'YYYY-MM-DD')||'|'||TO_CHAR(ROUND(MAX(m),3),'FM999999990.000')||'|'||COUNT(m)||'|0'
FROM ($GASES) WHERE s IN ('O3','CO') AND m IS NOT NULL AND t >= $DIA GROUP BY e, s, TRUNC(t);
SELECT 'D|AIRE|'||e||'|'||s||'1H|'||TO_CHAR(TRUNC(t),'YYYY-MM-DD')||'|'||TO_CHAR(ROUND(MAX(v),3),'FM999999990.000')||'|'||COUNT(v)||'|0'
FROM ($GASES) WHERE s IN ('NO2','SO2','CO') AND v IS NOT NULL AND t >= $DIA GROUP BY e, s, TRUNC(t);
<<<<<<< HEAD
SELECT 'D|AIRE|'||e||'|PICO'||s||'|'||TO_CHAR(TRUNC(t),'YYYY-MM-DD')||'|'||TO_CHAR(ROUND(MAX(x),3),'FM999999990.000')||'|'||COUNT(x)||'|0'
FROM ($EXPOSICION) WHERE x IS NOT NULL AND t >= $DIA GROUP BY e, s, TRUNC(t);
SELECT 'D|AIRE|'||e||'|NIVEL'||n||s||'|'||TO_CHAR(TRUNC(t),'YYYY-MM-DD')||'|'||MAX(DECODE(n,1,a,2,b,c))||'|'||COUNT(*)||'|0'
FROM ($NIVELES), (SELECT LEVEL n FROM dual CONNECT BY LEVEL <= 3) WHERE ROUND(x) >= DECODE(n,1,p1,2,p2,p3) AND t >= $DIA GROUP BY e, s, n, TRUNC(t);
=======
>>>>>>> origin/main
SELECT 'D|RHC|A'||codigo_est||'|'||DECODE(sigla_sus,'PRECIP','PRECIPITACION','TEMP','TEMPERATURA','HUMEDAD')||'|'||TO_CHAR(fecha_dep,'YYYY-MM-DD')||'|'||
TO_CHAR(ROUND(CASE WHEN sigla_sus = 'PRECIP' THEN prom_dep * porcentaje_dep ELSE prom_dep END,3),'FM999999990.000')||'|'||porcentaje_dep||'|0'
FROM $ESQ.cai_depurar
WHERE fecha_dep BETWEEN $DIA AND SYSDATE AND prom_dep > -900 AND porcentaje_dep > 0 AND sigla_sus IN ('TEMP','HUMR','PRECIP')
ORDER BY codigo_est, sigla_sus, fecha_dep, porcentaje_dep, codigo_dep, codigo_mud;
SELECT 'D|MDC|'||m.codigo_pun||'|'||INITCAP(r.sigla_sus)||'|'||TO_CHAR(TRUNC(m.fechatoma_mue),'YYYY-MM-DD')||'|'||TO_CHAR(ROUND(AVG(r.valor_rem),4),'FM99999999999990.0000')||'||'||
MAX(CASE WHEN r.tipvalor_rem LIKE '%<%' THEN 1 ELSE 0 END)
FROM $ESQ.mdc_resultmue r, $ESQ.mdc_muestras m, $ESQ.mdc_puntos p
WHERE m.codigo_mue = r.codigo_mue AND p.codigo_pun = m.codigo_pun AND p.codigo_tip IN ('CAL','ORD')
AND r.valor_rem IS NOT NULL AND m.fechatoma_mue BETWEEN $DIA AND SYSDATE
AND (r.sigla_sus IN ('O.D','DBO5','DQO','pH','Turbiedad','Coliformes Fecales','Coliformes Totales','Nitratos','Dureza','Alcalinidad','Conductividad','conductividad')
OR r.sigla_sus LIKE 'S_lidos Suspendidos' OR r.sigla_sus LIKE 'F_sforo Total')
GROUP BY m.codigo_pun, INITCAP(r.sigla_sus), TRUNC(m.fechatoma_mue);
SELECT 'D|MDC|'||codigo_pun||'|NITROGENOTOTAL|'||f||'|'||TO_CHAR(ROUND(AVG(NVL(nt,ntk+no2+no3)),4),'FM99999999999990.0000')||'||0'
FROM (SELECT m.codigo_mue, m.codigo_pun, TO_CHAR(m.fechatoma_mue,'YYYY-MM-DD') f, MAX(CASE WHEN r.sigla_sus LIKE 'Nitr_geno Total' THEN r.valor_rem END) nt,
MAX(CASE WHEN r.sigla_sus LIKE 'Nitr_geno Total K%' THEN r.valor_rem END) ntk, MAX(DECODE(r.sigla_sus,'Nitritos',r.valor_rem)) no2, MAX(DECODE(r.sigla_sus,'Nitratos',r.valor_rem)) no3
FROM $ESQ.mdc_resultmue r, $ESQ.mdc_muestras m, $ESQ.mdc_puntos p
WHERE m.codigo_mue = r.codigo_mue AND p.codigo_pun = m.codigo_pun AND p.codigo_tip IN ('CAL','ORD') AND m.fechatoma_mue BETWEEN $DIA AND SYSDATE
GROUP BY m.codigo_mue, m.codigo_pun, TO_CHAR(m.fechatoma_mue,'YYYY-MM-DD'))
WHERE NVL(nt,ntk+no2+no3) IS NOT NULL GROUP BY codigo_pun, f;
SELECT 'D|MDC|'||codigo_pun||'|TEMPERATURAAGUA|'||f||'|'||TO_CHAR(ROUND(AVG(t),2),'FM9999990.00')||'||0' FROM ($CAMPO) WHERE t IS NOT NULL GROUP BY codigo_pun, f;
SELECT 'D|MDC|'||c.codigo_pun||'|SATURACION|'||c.f||'|'||
TO_CHAR(ROUND(AVG(100*r.valor_rem/((14.652-0.41022*c.t+0.007991*c.t*c.t-0.000077774*c.t*c.t*c.t)*POWER(1-0.0000225577*c.alt,5.25588))),1),'FM9999990.0')||'||0'
FROM ($CAMPO) c, $ESQ.mdc_resultmue r
WHERE r.codigo_mue = c.codigo_mue AND r.sigla_sus = 'O.D' AND r.valor_rem BETWEEN 0 AND 30 AND c.t BETWEEN 1 AND 45 AND c.alt BETWEEN 1 AND 4500
GROUP BY c.codigo_pun, c.f;
SELECT 'D|RHC|'||codigo_pre||'|PRECIPITACION|'||TO_CHAR(fecha_pre,'YYYY-MM-DD')||'|'||TO_CHAR(lectur_pre,'FM9999990.000')||'||0'
FROM $ESQ.rhc_precipit WHERE lectur_pre IS NOT NULL AND fecha_pre BETWEEN $DIA AND SYSDATE;
SELECT 'D|RHC|'||codigo_cob||'|TEMPERATURA|'||TO_CHAR(fecha_cob,'YYYY-MM-DD')||'|'||TO_CHAR(mediats_cob,'FM9999990.000')||'||0'
FROM $ESQ.rhc_cobertizo WHERE mediats_cob IS NOT NULL AND fecha_cob BETWEEN $DIA AND SYSDATE;
SELECT 'D|RHC|'||codigo_hre||'|HUMEDAD|'||TO_CHAR(fecha_hre,'YYYY-MM-DD')||'|'||TO_CHAR(media_hre,'FM9999990.000')||'||0'
FROM $ESQ.rhc_hrelativ WHERE media_hre IS NOT NULL AND fecha_hre BETWEEN $DIA AND SYSDATE;
SELECT 'D|RHC|'||codigo_lim||'|NIVEL|'||TO_CHAR(fecha_lim,'YYYY-MM-DD')||'|'||TO_CHAR(media_lim,'FM9999990.000')||'||0'
FROM $ESQ.rhc_limnimet WHERE media_lim IS NOT NULL AND fecha_lim BETWEEN $DIA AND SYSDATE;
SELECT 'D|RHC|'||codigo_afo||'|CAUDAL|'||TO_CHAR(TRUNC(fecha_afo),'YYYY-MM-DD')||'|'||TO_CHAR(ROUND(AVG(caudal_afo),4),'FM999999990.0000')||'||0'
FROM $ESQ.rhc_aforo WHERE caudal_afo IS NOT NULL AND fecha_afo BETWEEN $DIA AND SYSDATE
GROUP BY codigo_afo, TRUNC(fecha_afo);
exit
SQL
then
  fallar "Oracle respondió con un error: $(errores)"
fi

grep -E '^E\|' "$TMP/salida" > "$TMP/estaciones" || true
grep -E '^D\|' "$TMP/salida" > "$TMP/datos" || true
echo "Estaciones: $(wc -l < "$TMP/estaciones"). Datos: $(wc -l < "$TMP/datos")."
[ -s "$TMP/estaciones" ] || fallar "La consulta no devolvió estaciones. $(errores)"

if [ "$SOLO_ARCHIVO" = 1 ]; then
  cat "$TMP/estaciones" "$TMP/datos" > red-monitoreo.txt
  echo "Guardado en red-monitoreo.txt; no se envió nada."
  exit 0
fi

[ -n "$SYNC" ] || SYNC="$(enviar abrir "" "$TMP/vacio" | leer_sync)"
[ -n "$SYNC" ] || { echo "La plataforma no abrió la carga: revise RED_URL y RED_TOKEN."; exit 1; }

split -l "$LINEAS" -a 4 "$TMP/datos" "$TMP/lote."
N=0
for f in "$TMP/estaciones" "$TMP"/lote.*; do
  [ -s "$f" ] || continue
  R="$(enviar lote "$SYNC" "$f" || true)"
  echo "$R" | grep -q '"recibidos"' || { echo; fallar "Falló el envío: $R"; }
  N=$((N + 1))
  [ "$AUTOMATICO" = 1 ] || printf '\r  lotes enviados: %s' "$N"
done
[ "$AUTOMATICO" = 1 ] || echo
echo "Listo. $(enviar cerrar "$SYNC" "$TMP/vacio")"
