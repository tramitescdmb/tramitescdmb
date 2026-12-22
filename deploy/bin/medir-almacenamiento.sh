#!/bin/bash
# Vigilancia del almacenamiento (cada 15 minutos, como root; ver deploy/systemd/INSTALAR.md):
#   1. Pide a la plataforma las carpetas que toca medir (cada hora) y mide lo que ocupan con du.
#   2. Envía el resultado y pide la revisión, que compara con los umbrales y avisa por correo.
# Lo corre root porque la plataforma no puede leer todas las carpetas (por ejemplo, las de respaldos).
set -uo pipefail
[ -r /opt/tramites/app/.env ] && CRON_SECRET="${CRON_SECRET:-$(grep -E '^CRON_SECRET=' /opt/tramites/app/.env | head -1 | cut -d= -f2- | tr -d '"')}"
URL="${URL_APP:-http://127.0.0.1:3000}/api/sgdea/almacenamiento"
AUT="Authorization: Bearer ${CRON_SECRET:?Falta CRON_SECRET}"

curl -fsS -m 30 -H "$AUT" "$URL/medicion" | while IFS=$'\t' read -r id ruta; do
  [ -n "$id" ] && [ -d "$ruta" ] || continue
  # -x: no cruza a otros discos montados dentro de la carpeta. Lo que no se pueda leer se omite.
  bytes=$(timeout 3000 nice -n 10 ionice -c3 du -sxB1 "$ruta" 2>/dev/null | cut -f1)
  if [[ "$bytes" =~ ^[0-9]+$ ]]; then
    curl -fsS -m 30 -H "$AUT" -H 'Content-Type: application/json' -d "{\"id\":\"$id\",\"bytes\":$bytes}" "$URL/medicion" >/dev/null && echo "$ruta: $bytes bytes"
  else
    echo "No se pudo medir $ruta"
  fi
done
curl -fsS -m 120 -H "$AUT" "$URL"; echo
