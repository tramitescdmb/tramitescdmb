#!/usr/bin/env bash
# Vigilante de disponibilidad (MoReq 8.1 y 8.2). Lo ejecuta tramites-disponibilidad.timer cada minuto.
#
# Consulta dos veces el estado de la plataforma —directo a la aplicación y a través de nginx (lo que ve el
# usuario)— y agrega una línea a /var/log/tramites/disponibilidad-AAAAMM.log:
#   fecha_utc  codigo_app  segundos_app  codigo_web  segundos_web  ok(1/0)
# Cada consulta es una petición pequeña (SELECT 1 y comprobar el NAS): consume prácticamente nada.
# Si hay 3 minutos seguidos sin respuesta sale con error UNA vez, y systemd avisa por correo (tramites-falla@).
# Parámetros opcionales en /etc/default/tramites-disponibilidad: URL_APP, URL_WEB, DISPONIBILIDAD_DIR.
set -u
[ -r /etc/default/tramites-disponibilidad ] && . /etc/default/tramites-disponibilidad
URL_APP="${URL_APP:-http://127.0.0.1:3000/api/salud}"
URL_WEB="${URL_WEB:-https://127.0.0.1/api/salud}"
DIR="${DISPONIBILIDAD_DIR:-/var/log/tramites}"
mkdir -p "$DIR"

probar() {
  local r
  r=$(curl -sk -o /dev/null -m 5 -w '%{http_code} %{time_total}' "$1" 2>/dev/null) || true
  echo "${r:-000 5.000}"
}

app=$(probar "$URL_APP")
web=$(probar "$URL_WEB")
ok=0
[ "${app%% *}" = "200" ] && [ "${web%% *}" = "200" ] && ok=1
printf '%s %s %s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$app" "$web" "$ok" >> "$DIR/disponibilidad-$(date -u +%Y%m).log"

estado="$DIR/.fallas-seguidas"
if [ "$ok" = 1 ]; then
  echo 0 > "$estado"
  exit 0
fi
n=$(cat "$estado" 2>/dev/null || echo 0)
n=$((n + 1))
echo "$n" > "$estado"
[ "$n" -eq 3 ] && { echo "La plataforma no responde desde hace 3 minutos (app: $app, web: $web)." >&2; exit 1; }
exit 0
