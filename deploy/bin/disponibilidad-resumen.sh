#!/usr/bin/env bash
# Resumen de disponibilidad medida por vigilante-disponibilidad.sh.
# Uso: disponibilidad-resumen.sh [dias]    (por omisión 30)
set -u
[ -r /etc/default/tramites-disponibilidad ] && . /etc/default/tramites-disponibilidad
DIAS="${1:-30}"
DIR="${DISPONIBILIDAD_DIR:-/var/log/tramites}"
desde=$(date -u -d "-$DIAS days" +%Y-%m-%dT%H:%M:%SZ)
datos=$(cat "$DIR"/disponibilidad-*.log 2>/dev/null | awk -v desde="$desde" '$1 >= desde')
if [ -z "$datos" ]; then echo "Sin mediciones en los últimos $DIAS días."; exit 0; fi
echo "$datos" | awk '
  { n++; if ($6 == 1) { bien++; racha = 0 } else { mal++; racha++; if (racha > maxr) maxr = racha }
    if (!ini) ini = $1; fin = $1 }
  END {
    printf "Mediciones: %d (una por minuto), de %s a %s\n", n, ini, fin
    printf "Disponibilidad: %.3f %%\n", 100 * bien / n
    printf "Minutos sin respuesta: %d (racha más larga: %d min)\n", mal, maxr
    printf "Inactividad no prevista en el período: %.1f h (límite MoReq 8.1: 10 h por trimestre y 40 h al año)\n", mal / 60
  }'
echo "$datos" | awk '{print $5}' | sort -n | awk '{t[NR]=$1} END {i=int(NR*0.95); if (i<1) i=1; printf "Tiempo de respuesta por nginx: mediana %.3f s, p95 %.3f s\n", t[int((NR+1)/2)], t[i]}'
