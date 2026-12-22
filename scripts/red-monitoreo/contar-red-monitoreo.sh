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
#
# RED_REPETIDOS=1 explica los registros de cai_depurar que se consultan y no se guardan: fuera de rango o repetidos (misma
# estación, parámetro y día), con ejemplos, y describe las columnas y llaves de las tablas usadas.
#
# RED_HORAS=1 revisa las horas de cai_depurar (hora00_dep a hora23_dep) de los contaminantes del SVCA: cómo vienen marcadas,
# las cifras de abril a junio de 2026 para compararlas con el informe publicado y los máximos por ventana desde septiembre de 2022.
#
# RED_AGUA=1 revisa si las tablas de corrientes (MDC_) guardan el ICA de siete variables del IDEAM (ICA7) o los resultados
# con que se calcula: oxígeno, sólidos suspendidos, DQO, conductividad, nitrógeno y fósforo totales, pH y coliformes fecales.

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

repetidos() {
  local par="CASE REPLACE(d.sigla_sus,'SVCA','') WHEN 'OZONO' THEN 'O3' ELSE REPLACE(d.sigla_sus,'SVCA','') END"
  local val="ROUND(CASE WHEN d.sigla_sus = 'PRECIP' THEN d.prom_dep * d.porcentaje_dep ELSE d.prom_dep END,3)"
  local siglas="(d.sigla_sus IN ('TEMP','HUMR','PRECIP') OR REPLACE(d.sigla_sus,'SVCA','') IN ('PM2.5','PM10','O3','OZONO','NO2','SO2','CO'))"
  local datos="SELECT d.codigo_est c, $par p, d.sigla_sus s, TRUNC(d.fecha_dep) dia, d.fecha_dep f, d.prom_dep m, d.porcentaje_dep h, $val v
FROM $ESQ.cai_depurar d WHERE d.fecha_dep BETWEEN $DIA AND SYSDATE AND d.prom_dep > -900 AND d.porcentaje_dep > 0 AND $siglas"
  local maximo="CASE p WHEN 'PM2.5' THEN 1000 WHEN 'PM10' THEN 1500 WHEN 'O3' THEN 1000 WHEN 'NO2' THEN 5000 WHEN 'SO2' THEN 5000 WHEN 'CO' THEN 100000 WHEN 'TEMP' THEN 50 WHEN 'HUMR' THEN 100 ELSE 500 END"
  local minimo="CASE p WHEN 'TEMP' THEN -10 ELSE 0 END"
  local validos="SELECT * FROM ($datos) x WHERE v BETWEEN $minimo AND $maximo AND h = TRUNC(h)"
  local grupos="SELECT c, p, dia, COUNT(*) n, COUNT(DISTINCT s) ns, COUNT(DISTINCT f) nf, COUNT(DISTINCT v) nv, COUNT(DISTINCT h) nh, MAX(v) - MIN(v) dif
FROM ($validos) y GROUP BY c, p, dia HAVING COUNT(*) > 1"
  cat <<SQL
SELECT 'UNIVERSO|sigla|filas en la tabla|sin fecha o fuera de periodo|prom_dep nulo|prom_dep <= -900|porcentaje_dep nulo o 0|consultadas' FROM dual;
SELECT 'UNIVERSO|'||d.sigla_sus||'|'||COUNT(*)||'|'||
SUM(CASE WHEN d.fecha_dep IS NULL OR d.fecha_dep NOT BETWEEN $DIA AND SYSDATE THEN 1 ELSE 0 END)||'|'||
SUM(CASE WHEN d.prom_dep IS NULL THEN 1 ELSE 0 END)||'|'||
SUM(CASE WHEN d.prom_dep <= -900 THEN 1 ELSE 0 END)||'|'||
SUM(CASE WHEN d.porcentaje_dep IS NULL OR d.porcentaje_dep <= 0 THEN 1 ELSE 0 END)||'|'||
SUM(CASE WHEN d.fecha_dep BETWEEN $DIA AND SYSDATE AND d.prom_dep > -900 AND d.porcentaje_dep > 0 THEN 1 ELSE 0 END)
FROM $ESQ.cai_depurar d WHERE $siglas GROUP BY d.sigla_sus ORDER BY d.sigla_sus;
SELECT 'FUERA DE RANGO|parametro|estacion|filas|menor valor|mayor valor|primera fecha|ultima fecha' FROM dual;
SELECT 'FUERA DE RANGO|'||p||'|'||c||'|'||COUNT(*)||'|'||MIN(v)||'|'||MAX(v)||'|'||TO_CHAR(MIN(dia),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(dia),'YYYY-MM-DD')
FROM ($datos) x WHERE NOT (v BETWEEN $minimo AND $maximo AND h = TRUNC(h)) GROUP BY p, c ORDER BY p, COUNT(*) DESC;
SELECT 'REPETIDOS|parametro|llaves con mas de una fila|filas no guardadas|de ellas con siglas distintas|con hora distinta|con el mismo valor|con valor distinto|mayor diferencia|estaciones|primera fecha|ultima fecha' FROM dual;
SELECT 'REPETIDOS|'||p||'|'||COUNT(*)||'|'||SUM(n-1)||'|'||SUM(CASE WHEN ns > 1 THEN n-1 ELSE 0 END)||'|'||SUM(CASE WHEN nf > 1 THEN n-1 ELSE 0 END)||'|'||
SUM(CASE WHEN nv = 1 THEN n-1 ELSE 0 END)||'|'||SUM(CASE WHEN nv > 1 THEN n-1 ELSE 0 END)||'|'||MAX(dif)||'|'||COUNT(DISTINCT c)||'|'||
TO_CHAR(MIN(dia),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(dia),'YYYY-MM-DD')
FROM ($grupos) g GROUP BY p ORDER BY p;
SELECT 'REPETIDOS POR MES|mes|filas no guardadas|estaciones|parametros (los 15 meses con mas)' FROM dual;
SELECT 'REPETIDOS POR MES|'||mes||'|'||filas||'|'||est||'|'||par
FROM (SELECT TO_CHAR(dia,'YYYY-MM') mes, SUM(n-1) filas, COUNT(DISTINCT c) est, COUNT(DISTINCT p) par, ROW_NUMBER() OVER (ORDER BY SUM(n-1) DESC) o
FROM ($grupos) g GROUP BY TO_CHAR(dia,'YYYY-MM')) q WHERE o <= 15 ORDER BY o;
SELECT 'EJEMPLO|codigo_est|sigla_sus|fecha_dep|prom_dep|porcentaje_dep|valor' FROM dual;
SELECT 'EJEMPLO|'||y.c||'|'||y.s||'|'||TO_CHAR(y.f,'YYYY-MM-DD HH24:MI:SS')||'|'||y.m||'|'||y.h||'|'||y.v
FROM ($validos) y, (SELECT c, p, dia, ROW_NUMBER() OVER (PARTITION BY p, CASE WHEN nv > 1 THEN 1 ELSE 0 END ORDER BY dia DESC, c) o FROM ($grupos) g) k
WHERE k.o = 1 AND y.c = k.c AND y.p = k.p AND y.dia = k.dia ORDER BY y.p, y.dia, y.c, y.s;
SELECT 'COLUMNA|'||table_name||'|'||column_id||'|'||column_name||'|'||data_type||'|'||data_length||'|'||data_precision||'|'||data_scale||'|'||nullable
FROM all_tab_columns WHERE owner = UPPER('$ESQ') AND table_name IN ('CAI_ESTACIONES_V2','CAI_DEPURAR','MDC_PUNTOS','MDC_TIPOPUNTO','MDC_MUESTRAS','MDC_RESULTMUE',
'RHC_ESTACION','RHC_TIPOEST','RHC_PRECIPIT','RHC_COBERTIZO','RHC_HRELATIV','RHC_LIMNIMET','RHC_AFORO') ORDER BY table_name, column_id;
SELECT 'LLAVE|'||k.table_name||'|'||k.constraint_name||'|'||k.constraint_type||'|'||k.status||'|'||l.position||'|'||l.column_name
FROM all_constraints k, all_cons_columns l WHERE k.owner = UPPER('$ESQ') AND l.owner = k.owner AND l.constraint_name = k.constraint_name AND k.constraint_type IN ('P','U')
AND k.table_name IN ('CAI_ESTACIONES_V2','CAI_DEPURAR','MDC_PUNTOS','MDC_TIPOPUNTO','MDC_MUESTRAS','MDC_RESULTMUE',
'RHC_ESTACION','RHC_TIPOEST','RHC_PRECIPIT','RHC_COBERTIZO','RHC_HRELATIV','RHC_LIMNIMET','RHC_AFORO') ORDER BY k.table_name, k.constraint_name, l.position;
SELECT 'INDICE CAI_DEPURAR|'||i.index_name||'|'||i.uniqueness||'|'||l.column_position||'|'||l.column_name
FROM all_indexes i, all_ind_columns l WHERE i.table_owner = UPPER('$ESQ') AND i.table_name = 'CAI_DEPURAR' AND l.index_owner = i.owner AND l.index_name = i.index_name
ORDER BY i.index_name, l.column_position;
SELECT 'VERSION|'||banner FROM v\$version;
SQL
}

horas() {
  local v="" k="" i
  for i in 00 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23; do
    v="$v WHEN $((10#$i)) THEN d.hora${i}_dep"
    k="$k WHEN $((10#$i)) THEN d.validar${i}_dep"
  done
  # Una fila por hora; si el día está repetido, la de más horas válidas y mayor codigo_dep, como la plataforma.
  local dias="SELECT x.*, ROW_NUMBER() OVER (PARTITION BY codigo_est, sigla_sus, TRUNC(fecha_dep) ORDER BY porcentaje_dep DESC NULLS LAST, codigo_dep DESC, codigo_mud DESC) o
FROM $ESQ.cai_depurar x WHERE sigla_sus IN ('PM10SVCA','PM2.5SVCA','O3SVCA','NO2SVCA','SO2SVCA','COSVCA','TRSSVCA') AND fecha_dep BETWEEN DATE '2022-09-01' AND SYSDATE"
  local base="SELECT d.codigo_est e, REPLACE(d.sigla_sus,'SVCA','') s, TRUNC(d.fecha_dep) + h.n * INTERVAL '1' HOUR t,
CASE h.n$v END v,
CASE h.n$k END k
FROM ($dias) d, (SELECT LEVEL - 1 n FROM dual CONNECT BY LEVEL <= 24) h WHERE d.o = 1"
  local ventanas="SELECT e, s, t, v,
CASE WHEN COUNT(v) OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '7' HOUR PRECEDING AND CURRENT ROW) >= 6
THEN AVG(v) OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '7' HOUR PRECEDING AND CURRENT ROW) END m8,
CASE WHEN COUNT(v) OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '23' HOUR PRECEDING AND CURRENT ROW) >= 18
THEN AVG(v) OVER (PARTITION BY e, s ORDER BY t RANGE BETWEEN INTERVAL '23' HOUR PRECEDING AND CURRENT ROW) END m24
FROM (SELECT e, s, t, CASE WHEN v > -900 THEN v END v FROM ($base) b) c"
  local trimestre="t >= DATE '2026-04-01' AND t < DATE '2026-07-01'"
  local nivel="CASE s WHEN 'PM10' THEN 155 WHEN 'PM2.5' THEN 38 WHEN 'O3' THEN 139 WHEN 'CO' THEN 10820 WHEN 'SO2' THEN 198 WHEN 'NO2' THEN 190 END"
  cat <<SQL
SELECT 'TIPO|'||column_name||'|'||data_type FROM all_tab_columns WHERE owner = UPPER('$ESQ') AND table_name = 'CAI_DEPURAR' AND column_name LIKE '%00_DEP';
SELECT 'MARCA|parametro|marca|horas|sin valor|menor|mayor (abril a junio de 2026)' FROM dual;
SELECT 'MARCA|'||s||'|'||k||'|'||COUNT(*)||'|'||SUM(CASE WHEN v IS NULL OR v <= -900 THEN 1 ELSE 0 END)||'|'||MIN(v)||'|'||MAX(v)
FROM ($base) b WHERE $trimestre GROUP BY s, k ORDER BY s, k;
SELECT 'TRIMESTRE|estacion|parametro|horas con valor|media 1h|maxima 1h|media 8h|maxima 8h|media 24h|maxima 24h' FROM dual;
SELECT 'TRIMESTRE|'||e||'|'||s||'|'||COUNT(v)||'|'||ROUND(AVG(v),2)||'|'||ROUND(MAX(v),2)||'|'||ROUND(AVG(m8),2)||'|'||ROUND(MAX(m8),2)||'|'||ROUND(AVG(m24),2)||'|'||ROUND(MAX(m24),2)
FROM ($ventanas) w WHERE $trimestre GROUP BY e, s ORDER BY s, e;
SELECT 'NIVEL|estacion|parametro|mayor promedio de la ventana|horas en prevencion o mas|dias|primer dia|ultimo dia (desde septiembre de 2022)' FROM dual;
SELECT 'NIVEL|'||e||'|'||s||'|'||ROUND(MAX(x),2)||'|'||SUM(CASE WHEN x >= p THEN 1 ELSE 0 END)||'|'||COUNT(DISTINCT CASE WHEN x >= p THEN TRUNC(t) END)||'|'||
TO_CHAR(MIN(CASE WHEN x >= p THEN t END),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(CASE WHEN x >= p THEN t END),'YYYY-MM-DD')
FROM (SELECT e, s, t, CASE WHEN s IN ('PM10','PM2.5') THEN m24 WHEN s IN ('O3','CO') THEN m8 ELSE v END x, $nivel p FROM ($ventanas) w WHERE s <> 'TRS') y
GROUP BY e, s ORDER BY s, e;
SQL
}

agua() {
  local muestras="$ESQ.mdc_muestras m, $ESQ.mdc_puntos p WHERE p.codigo_pun = m.codigo_pun AND p.codigo_tip IN ('CAL','ORD')"
  cat <<SQL
DECLARE
  l VARCHAR2(4000);
BEGIN
  FOR t IN (SELECT table_name, num_rows FROM all_tables WHERE owner = UPPER('$ESQ') AND SUBSTR(table_name,1,4) = 'MDC_' ORDER BY table_name) LOOP
    l := '';
    FOR c IN (SELECT column_name FROM all_tab_columns WHERE owner = UPPER('$ESQ') AND table_name = t.table_name ORDER BY column_id) LOOP
      IF LENGTH(l) IS NULL OR LENGTH(l) < 700 THEN l := l||' '||c.column_name; END IF;
    END LOOP;
    DBMS_OUTPUT.PUT_LINE('TABLA|'||t.table_name||'|'||t.num_rows||'|'||l);
  END LOOP;
END;
/
SELECT 'OBJETO ICA|'||owner||'|'||object_type||'|'||object_name FROM all_objects
WHERE owner NOT IN ('SYS','SYSTEM','PUBLIC') AND REGEXP_LIKE(object_name,'(^|_)ICA') ORDER BY owner, object_name;
SELECT 'PROGRAMA|'||owner||'|'||type||'|'||name||'|'||COUNT(*) FROM all_source
WHERE owner NOT IN ('SYS','SYSTEM') AND REGEXP_LIKE(UPPER(text),'ICA_?7|ICA_MUE') GROUP BY owner, type, name ORDER BY owner, name;
SELECT 'ICA_MUE|año|muestras|con ICA|menor|mediana|mayor' FROM dual;
SELECT 'ICA_MUE|'||TO_CHAR(m.fechatoma_mue,'YYYY')||'|'||COUNT(*)||'|'||COUNT(m.ica_mue)||'|'||MIN(m.ica_mue)||'|'||ROUND(MEDIAN(m.ica_mue),2)||'|'||MAX(m.ica_mue)
FROM $muestras AND m.fechatoma_mue BETWEEN DATE '2005-01-01' AND SYSDATE GROUP BY TO_CHAR(m.fechatoma_mue,'YYYY') ORDER BY TO_CHAR(m.fechatoma_mue,'YYYY');
SELECT 'SIGLA|sigla|resultados|desde 2018|menor|mediana|mayor|primera|última' FROM dual;
SELECT 'SIGLA|'||r.sigla_sus||'|'||COUNT(*)||'|'||SUM(CASE WHEN m.fechatoma_mue >= DATE '2018-01-01' THEN 1 ELSE 0 END)||'|'||
MIN(r.valor_rem)||'|'||ROUND(MEDIAN(r.valor_rem),3)||'|'||MAX(r.valor_rem)||'|'||TO_CHAR(MIN(m.fechatoma_mue),'YYYY-MM-DD')||'|'||TO_CHAR(MAX(m.fechatoma_mue),'YYYY-MM-DD')
FROM $ESQ.mdc_resultmue r, $muestras AND m.codigo_mue = r.codigo_mue AND r.valor_rem IS NOT NULL AND m.fechatoma_mue BETWEEN $DIA AND SYSDATE
GROUP BY r.sigla_sus HAVING COUNT(*) >= 50 ORDER BY r.sigla_sus;
SELECT 'EJEMPLO|'||m.codigo_pun||'|'||TO_CHAR(m.fechatoma_mue,'YYYY-MM-DD')||'|ICA '||m.ica_mue||'|'||r.sigla_sus||'|'||r.tipvalor_rem||'|'||r.valor_rem
FROM $ESQ.mdc_resultmue r, $ESQ.mdc_muestras m WHERE r.codigo_mue = m.codigo_mue AND m.codigo_mue IN
(SELECT MAX(codigo_mue) FROM $ESQ.mdc_muestras WHERE codigo_pun IN ('RO-01','RF-B') AND ica_mue IS NOT NULL AND fechatoma_mue <= SYSDATE GROUP BY codigo_pun)
ORDER BY m.codigo_pun, r.sigla_sus;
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
  if [ "${RED_AGUA:-0}" = 1 ]; then agua; elif [ "${RED_HORAS:-0}" = 1 ]; then horas; elif [ "${RED_REPETIDOS:-0}" = 1 ]; then repetidos; elif [ "${RED_EXPLORAR:-0}" = 1 ]; then explorar; else conteos; fi
  echo exit
} | "$SQLPLUS" -s -L /nolog
