#!/bin/bash
# Cuenta en el Oracle de la CDMB lo que trae cada consulta de extraer-red-monitoreo.sh, con su primera y última fecha,
# y revisa qué otras tablas de las tres redes tienen fechas. Solo consulta (SELECT). No envía nada a la plataforma.
#
#   RED_CONF=/root/.red-monitoreo.conf bash contar-red-monitoreo.sh
#
# Salida: R|consulta|parámetro|registros|primera fecha|última fecha|fuera de rango|sin estación
#         T|tabla|columna de fecha|registros con fecha|primera|última
#
# RED_EXPLORAR=1 hace otra revisión: qué siglas hay en Oracle, qué estaciones miden lluvia, temperatura y humedad, dónde están
# los valores rechazados y qué otras tablas podrían tener datos de hidrometeorología. Cada línea lleva su título.

set -eu

: "${RED_CONF:?falta RED_CONF}"
. "$RED_CONF"
ESQ="${RED_ORACLE_SCHEMA:-C}"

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

DIA="DATE '1979-01-01'"
MIN_MAX="TO_CHAR(MIN(f),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(f),'YYYY-MM-DD')"

rhc() { # $1 parámetro, $2 tabla, $3 código, $4 fecha, $5 valor, $6 mínimo, $7 máximo
  cat <<SQL
SELECT 'R|$2|$1|'||COUNT(*)||'|'||$MIN_MAX||'|'||NVL(SUM(CASE WHEN v < $6 OR v > $7 THEN 1 ELSE 0 END),0)||'|'||NVL(SUM(CASE WHEN e IS NULL THEN 1 ELSE 0 END),0)
FROM (SELECT d.$4 f, d.$5 v, e.codigo_est e FROM $ESQ.$2 d, $ESQ.rhc_estacion e
WHERE e.codigo_est(+) = d.$3 AND d.$5 IS NOT NULL AND d.$4 BETWEEN $DIA AND SYSDATE);
SQL
}

conteos() {
  cat <<SQL
SELECT 'R|cai_estaciones_v2|estaciones|'||COUNT(*)||'||||' FROM $ESQ.cai_estaciones_v2;
SELECT 'R|mdc_puntos|estaciones|'||COUNT(*)||'||||' FROM $ESQ.mdc_puntos p, $ESQ.mdc_tipopunto t WHERE t.codigo_tip = p.codigo_tip AND p.codigo_tip IN ('CAL','ORD');
SELECT 'R|rhc_estacion|estaciones|'||COUNT(*)||'||||' FROM $ESQ.rhc_estacion;
SELECT 'R|cai_depurar|'||s||'|'||COUNT(*)||'|'||$MIN_MAX||'|'||
SUM(CASE WHEN v < DECODE(s,'TEMP',-10,0) OR v > DECODE(s,'PM2.5',1000,'PM10',1500,'O3',1000,'OZONO',1000,'NO2',5000,'SO2',5000,'CO',100000,'TEMP',50,'HUMR',100,'PRECIP',500) OR h <> TRUNC(h) THEN 1 ELSE 0 END)||'|'||
SUM(CASE WHEN e IS NULL THEN 1 ELSE 0 END)
FROM (SELECT REPLACE(d.sigla_sus,'SVCA','') s, d.fecha_dep f, d.porcentaje_dep h, e.codigo_est e,
CASE WHEN d.sigla_sus = 'PRECIP' THEN d.prom_dep * d.porcentaje_dep ELSE d.prom_dep END v
FROM $ESQ.cai_depurar d, $ESQ.cai_estaciones_v2 e
WHERE e.codigo_est(+) = d.codigo_est AND d.fecha_dep BETWEEN $DIA AND SYSDATE AND d.prom_dep > -900 AND d.porcentaje_dep > 0
AND (d.sigla_sus IN ('TEMP','HUMR','PRECIP') OR REPLACE(d.sigla_sus,'SVCA','') IN ('PM2.5','PM10','O3','OZONO','NO2','SO2','CO')))
GROUP BY s ORDER BY s;
SELECT 'R|mdc_muestras|ICA|'||COUNT(*)||'|'||$MIN_MAX||'|'||NVL(SUM(CASE WHEN v < 0 OR v > 100 THEN 1 ELSE 0 END),0)||'|0'
FROM (SELECT TRUNC(m.fechatoma_mue) f, AVG(m.ica_mue) v FROM $ESQ.mdc_muestras m, $ESQ.mdc_puntos p
WHERE p.codigo_pun = m.codigo_pun AND p.codigo_tip IN ('CAL','ORD') AND m.ica_mue IS NOT NULL AND m.fechatoma_mue BETWEEN $DIA AND SYSDATE
GROUP BY m.codigo_pun, TRUNC(m.fechatoma_mue));
SELECT 'R|mdc_resultmue|'||s||'|'||COUNT(*)||'|'||$MIN_MAX||'|'||
SUM(CASE WHEN v < 0 OR v > DECODE(CASE WHEN s LIKE 'S_lidos%' THEN 'SOLIDOS' ELSE s END,'SOLIDOS',1000000,'O.D',30,'DBO5',100000,'DQO',200000,'pH',14,'Turbiedad',1000000,'Coliformes Fecales',1000000000000,10000) THEN 1 ELSE 0 END)||'|0'
FROM (SELECT r.sigla_sus s, TRUNC(m.fechatoma_mue) f, AVG(r.valor_rem) v FROM $ESQ.mdc_resultmue r, $ESQ.mdc_muestras m, $ESQ.mdc_puntos p
WHERE m.codigo_mue = r.codigo_mue AND p.codigo_pun = m.codigo_pun AND p.codigo_tip IN ('CAL','ORD')
AND r.valor_rem IS NOT NULL AND m.fechatoma_mue BETWEEN $DIA AND SYSDATE
AND (r.sigla_sus IN ('O.D','DBO5','DQO','pH','Turbiedad','Coliformes Fecales','Nitratos')
OR r.sigla_sus LIKE 'S_lidos Suspendidos' OR r.sigla_sus LIKE 'F_sforo Total')
GROUP BY m.codigo_pun, r.sigla_sus, TRUNC(m.fechatoma_mue))
GROUP BY s ORDER BY s;
$(rhc PRECIPITACION rhc_precipit codigo_pre fecha_pre lectur_pre 0 500)
$(rhc TEMPERATURA rhc_cobertizo codigo_cob fecha_cob mediats_cob -10 50)
$(rhc HUMEDAD rhc_hrelativ codigo_hre fecha_hre media_hre 0 100)
$(rhc NIVEL rhc_limnimet codigo_lim fecha_lim media_lim 0 100000)
SELECT 'R|rhc_aforo|CAUDAL|'||COUNT(*)||'|'||$MIN_MAX||'|'||NVL(SUM(CASE WHEN v < 0 OR v > 10000000 THEN 1 ELSE 0 END),0)||'|'||NVL(SUM(CASE WHEN e IS NULL THEN 1 ELSE 0 END),0)
FROM (SELECT TRUNC(d.fecha_afo) f, AVG(d.caudal_afo) v, MAX(e.codigo_est) e FROM $ESQ.rhc_aforo d, $ESQ.rhc_estacion e
WHERE e.codigo_est(+) = d.codigo_afo AND d.caudal_afo IS NOT NULL AND d.fecha_afo BETWEEN $DIA AND SYSDATE
GROUP BY d.codigo_afo, TRUNC(d.fecha_afo));
DECLARE
  n NUMBER;
  a DATE;
  b DATE;
BEGIN
  FOR t IN (SELECT c.table_name, c.column_name FROM all_tab_columns c, all_tables x
            WHERE x.owner = c.owner AND x.table_name = c.table_name AND c.owner = UPPER('$ESQ') AND c.data_type = 'DATE'
            AND SUBSTR(c.table_name,1,4) IN ('CAI_','MDC_','RHC_') ORDER BY c.table_name, c.column_id) LOOP
    BEGIN
      EXECUTE IMMEDIATE 'SELECT COUNT("'||t.column_name||'"), MIN("'||t.column_name||'"), MAX("'||t.column_name||'") FROM "'||UPPER('$ESQ')||'"."'||t.table_name||'"' INTO n, a, b;
      IF n > 0 THEN
        DBMS_OUTPUT.PUT_LINE('T|'||t.table_name||'|'||t.column_name||'|'||n||'|'||TO_CHAR(a,'YYYY-MM-DD')||'|'||TO_CHAR(b,'YYYY-MM-DD'));
      END IF;
    EXCEPTION WHEN OTHERS THEN
      DBMS_OUTPUT.PUT_LINE('T|'||t.table_name||'|'||t.column_name||'|error|'||SQLCODE||'|');
    END;
  END LOOP;
END;
/
SQL
}

explorar() {
  cat <<SQL
SELECT 'SIGLA AIRE|'||sigla_sus||'|'||COUNT(*)||'|'||TO_CHAR(MIN(fecha_dep),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(fecha_dep),'YYYY-MM-DD')
FROM $ESQ.cai_depurar WHERE fecha_dep BETWEEN $DIA AND SYSDATE AND prom_dep > -900 AND porcentaje_dep > 0
GROUP BY sigla_sus ORDER BY sigla_sus;
SELECT 'SIGLA AGUA|'||r.sigla_sus||'|'||COUNT(*)||'|'||TO_CHAR(MIN(m.fechatoma_mue),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(m.fechatoma_mue),'YYYY-MM-DD')
FROM $ESQ.mdc_resultmue r, $ESQ.mdc_muestras m, $ESQ.mdc_puntos p
WHERE m.codigo_mue = r.codigo_mue AND p.codigo_pun = m.codigo_pun AND p.codigo_tip IN ('CAL','ORD')
AND r.valor_rem IS NOT NULL AND m.fechatoma_mue BETWEEN $DIA AND SYSDATE
GROUP BY r.sigla_sus HAVING COUNT(*) >= 200 ORDER BY r.sigla_sus;
SELECT 'CLIMA|'||d.codigo_est||'|'||e.nombre_est||'|'||e.tipo_est||'|'||d.sigla_sus||'|'||COUNT(*)||'|'||TO_CHAR(MIN(d.fecha_dep),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(d.fecha_dep),'YYYY-MM-DD')||'|'||
CASE WHEN d.sigla_sus = 'PRECIP' THEN 'fuera de rango: '||SUM(CASE WHEN d.prom_dep < 0 OR d.prom_dep * d.porcentaje_dep > 500 THEN 1 ELSE 0 END) END
FROM $ESQ.cai_depurar d, $ESQ.cai_estaciones_v2 e
WHERE e.codigo_est(+) = d.codigo_est AND d.sigla_sus IN ('TEMP','HUMR','PRECIP')
AND d.fecha_dep BETWEEN $DIA AND SYSDATE AND d.prom_dep > -900 AND d.porcentaje_dep > 0
GROUP BY d.codigo_est, e.nombre_est, e.tipo_est, d.sigla_sus ORDER BY d.codigo_est, d.sigla_sus;
SELECT 'NIVEL SIN ESTACION|'||d.codigo_lim||'|'||COUNT(*)||'|'||TO_CHAR(MIN(d.fecha_lim),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(d.fecha_lim),'YYYY-MM-DD')
FROM $ESQ.rhc_limnimet d WHERE d.media_lim IS NOT NULL AND NOT EXISTS (SELECT 1 FROM $ESQ.rhc_estacion e WHERE e.codigo_est = d.codigo_lim)
GROUP BY d.codigo_lim ORDER BY d.codigo_lim;
SELECT 'LLUVIA ANTIGUA|sin lectura: '||SUM(CASE WHEN lectur_pre IS NULL THEN 1 ELSE 0 END)||'|en cero: '||SUM(CASE WHEN lectur_pre = 0 THEN 1 ELSE 0 END)||'|mayor que cero: '||SUM(CASE WHEN lectur_pre > 0 THEN 1 ELSE 0 END)
FROM $ESQ.rhc_precipit WHERE fecha_pre BETWEEN $DIA AND SYSDATE;
SELECT 'AFOROS|'||TO_CHAR(fecha_afo,'YYYY')||'|'||COUNT(*)||'|estaciones: '||COUNT(DISTINCT codigo_afo)
FROM $ESQ.rhc_aforo WHERE caudal_afo IS NOT NULL AND fecha_afo BETWEEN DATE '2008-01-01' AND SYSDATE
GROUP BY TO_CHAR(fecha_afo,'YYYY') ORDER BY TO_CHAR(fecha_afo,'YYYY');
SELECT 'OTRA TABLA|'||owner||'|'||table_name||'|'||num_rows||'|'||TO_CHAR(last_analyzed,'YYYY-MM-DD') FROM all_tables
WHERE owner NOT IN ('SYS','SYSTEM','MDSYS','SYSMAN','XDB','ORDSYS','ORDDATA','WMSYS','CTXSYS','EXFSYS','OLAPSYS')
AND SUBSTR(table_name,1,4) NOT IN ('CAI_','MDC_','RHC_')
AND (table_name LIKE '%PLUV%' OR table_name LIKE '%PRECIP%' OR table_name LIKE '%LLUV%' OR table_name LIKE '%HIDRO%' OR table_name LIKE '%METEO%'
OR table_name LIKE '%CLIMA%' OR table_name LIKE '%NIVEL%' OR table_name LIKE '%CAUDAL%' OR table_name LIKE '%LIMN%' OR table_name LIKE '%SENSOR%'
OR table_name LIKE '%TELEM%' OR table_name LIKE '%ESTACION%' OR table_name LIKE '%RADAR%' OR table_name LIKE '%ALERTA%')
ORDER BY owner, table_name;
SQL
}

# La clave va por la entrada estándar (CONNECT), no en la línea de comandos: así no se ve con ps.
{
  echo 'whenever sqlerror exit failure'
  printf 'connect %s/"%s"@(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=%s)(PORT=%s))(CONNECT_DATA=(SID=%s)))\n' \
    "$RED_ORACLE_USER" "$RED_ORACLE_PASSWORD" "${RED_ORACLE_HOST:-192.168.7.40}" "${RED_ORACLE_PORT:-1521}" "${RED_ORACLE_SID:-P}"
  cat <<SQL
whenever sqlerror continue
set pagesize 0 linesize 1000 trimspool on trimout on feedback off heading off verify off echo off tab off define off
set serveroutput on size 1000000
alter session set nls_numeric_characters='.,';
set transaction read only;
SQL
  if [ "${RED_EXPLORAR:-0}" = 1 ]; then explorar; else conteos; fi
  echo exit
} | "$SQLPLUS" -s -L /nolog
