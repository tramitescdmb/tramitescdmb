#!/usr/bin/env bash
# Certificado de Let's Encrypt para sic.cdmb.gov.co (ver docs/CERTIFICADO-SSL.md). Se ejecuta como root.
#
#   certificado-letsencrypt.sh revisar   Comprueba requisitos sin cambiar nada.
#   certificado-letsencrypt.sh prueba    Instala certbot y la configuración nueva de nginx, y hace una emisión
#                                        de prueba contra el entorno de pruebas de Let's Encrypt (no emite nada real).
#   certificado-letsencrypt.sh emitir    Emite el certificado real y lo pone en uso. Si falla, deja nginx como estaba.
#   certificado-letsencrypt.sh ip        Certificado para la IP pública (perfil de 6 días). Instala certbot por
#                                        snap si el de Ubuntu es menor que 5.4 (el primero que valida IP por webroot).
#   certificado-letsencrypt.sh estado    Muestra emisor, vencimiento y la próxima renovación programada.
#
# Variables opcionales: DOMINIO (sic.cdmb.gov.co), CORREO (correo de cuenta ACME; vacío = sin correo),
# REPO (/opt/tramites/app).
set -euo pipefail

DOMINIO="${DOMINIO:-sic.cdmb.gov.co}"
CORREO="${CORREO:-}"
REPO="${REPO:-/opt/tramites/app}"
WEBROOT=/var/www/letsencrypt
SSL=/etc/nginx/ssl
SITIO=/etc/nginx/sites-available/tramites
HOOK=/etc/letsencrypt/renewal-hooks/deploy/recargar-nginx.sh
IP_PUBLICA_ESPERADA="${IP_PUBLICA_ESPERADA:-181.225.78.230}"

ok()   { printf '  [OK]    %s\n' "$*"; }
mal()  { printf '  [FALTA] %s\n' "$*"; FALLAS=$((FALLAS+1)); }
info() { printf '  [INFO]  %s\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "Ejecutar como root."; exit 1; }

revisar() {
  FALLAS=0
  echo "Revisión para $DOMINIO"
  local ip
  ip=$(getent ahostsv4 "$DOMINIO" | awk 'NR==1{print $1}')
  info "Desde la VM, $DOMINIO resuelve a: ${ip:-(nada)} (en la red interna lo normal es 192.168.7.61)."
  if command -v dig >/dev/null; then
    local pub
    pub=$(dig +short @8.8.8.8 "$DOMINIO" A 2>/dev/null | tail -1)
    if [ "$pub" = "$IP_PUBLICA_ESPERADA" ]; then ok "DNS público: $DOMINIO -> $pub"; else mal "DNS público: $DOMINIO -> ${pub:-(sin respuesta)}; se esperaba $IP_PUBLICA_ESPERADA"; fi
  else
    info "Sin dig (paquete bind9-dnsutils); no se comprueba el DNS público desde aquí."
  fi
  if curl -fsS -m 15 -o /dev/null https://acme-v02.api.letsencrypt.org/directory; then ok "Salida a Let's Encrypt (acme-v02.api.letsencrypt.org:443)"; else mal "La VM no llega a https://acme-v02.api.letsencrypt.org (salida a internet por 443)"; fi
  if ss -ltn '( sport = :80 )' | grep -q LISTEN; then ok "nginx escucha en el puerto 80"; else mal "Nada escucha en el puerto 80"; fi
  if command -v certbot >/dev/null; then ok "certbot instalado: $(certbot --version 2>&1)"; else info "certbot aún no está instalado (lo instala «prueba»)"; fi
  if [ -f "$REPO/deploy/nginx/tramites" ] && grep -q acme-challenge "$REPO/deploy/nginx/tramites"; then ok "El repositorio trae la configuración nueva de nginx"; else mal "$REPO/deploy/nginx/tramites no trae la configuración nueva (falta desplegar el cambio)"; fi
  info "El puerto 80 debe estar abierto DESDE INTERNET hacia esta VM (lo confirma «prueba»)."
  echo "Resultado: $FALLAS falta(s)."
  [ "$FALLAS" = 0 ]
}

# Instala certbot, la carpeta de retos, los enlaces del certificado y la configuración nueva de nginx.
preparar() {
  command -v certbot >/dev/null || { apt-get update -qq && apt-get install -y certbot; }
  mkdir -p "$WEBROOT/.well-known/acme-challenge" "$SSL"
  # Mientras no haya certificado, sic.crt/.key apuntan al certificado propio actual.
  if [ ! -e "$SSL/sic.crt" ]; then ln -s "$SSL/tramites.crt" "$SSL/sic.crt"; ln -s "$SSL/tramites.key" "$SSL/sic.key"; fi
  if [ ! -e "$SSL/ip.crt" ]; then ln -s "$SSL/tramites.crt" "$SSL/ip.crt"; ln -s "$SSL/tramites.key" "$SSL/ip.key"; fi
  mkdir -p "$(dirname "$HOOK")"
  printf '#!/bin/sh\n# Recarga nginx cuando certbot renueva un certificado.\nnginx -t -q && systemctl reload nginx\n' > "$HOOK"
  chmod 755 "$HOOK"
  cp "$REPO/deploy/nginx/tramites-proxy.conf" /etc/nginx/snippets/tramites-proxy.conf
  if ! cmp -s "$REPO/deploy/nginx/tramites" "$SITIO"; then
    cp -a "$SITIO" "$SITIO.antes-letsencrypt.$(date +%Y%m%d%H%M)"
    cp "$REPO/deploy/nginx/tramites" "$SITIO"
  fi
  nginx -t
  systemctl reload nginx
  ok "nginx con la configuración nueva (todavía con el certificado propio)"
}

restaurar_nginx() {
  local previo
  previo=$(ls -1t "$SITIO".antes-letsencrypt.* 2>/dev/null | head -1 || true)
  if [ -n "$previo" ]; then cp "$previo" "$SITIO"; nginx -t && systemctl reload nginx; echo "nginx restaurado desde $previo"; fi
}

argumentos_certbot() {
  local a=(certonly --webroot -w "$WEBROOT" -d "$DOMINIO" --agree-tos --non-interactive --keep-until-expiring)
  if [ -n "$CORREO" ]; then a+=(--email "$CORREO" --no-eff-email); else a+=(--register-unsafely-without-email); fi
  printf '%s\n' "${a[@]}"
}

prueba() {
  preparar
  # Archivo de prueba propio: si nginx no lo sirve desde fuera, Let's Encrypt tampoco podrá validar.
  echo ok > "$WEBROOT/.well-known/acme-challenge/prueba-sic"
  if curl -fsS -m 10 -H "Host: $DOMINIO" http://127.0.0.1/.well-known/acme-challenge/prueba-sic >/dev/null; then ok "nginx sirve la carpeta de retos en el puerto 80"; else echo "nginx no sirve la carpeta de retos"; exit 1; fi
  mapfile -t A < <(argumentos_certbot)
  if certbot "${A[@]}" --dry-run; then
    ok "Emisión de prueba correcta: el puerto 80 se alcanza desde internet. Ya se puede correr «emitir»."
  else
    echo "La emisión de prueba falló. Lo más común: el puerto 80 de $IP_PUBLICA_ESPERADA no llega a esta VM (cortafuegos / NAT de TI)."
    echo "nginx queda con la configuración nueva y el certificado propio (el sitio sigue funcionando igual que antes)."
    exit 1
  fi
}

emitir() {
  preparar
  mapfile -t A < <(argumentos_certbot)
  if ! certbot "${A[@]}"; then
    echo "certbot no emitió el certificado; nginx sigue con el certificado propio."
    exit 1
  fi
  local live="/etc/letsencrypt/live/$DOMINIO"
  ln -sfn "$live/fullchain.pem" "$SSL/sic.crt"
  ln -sfn "$live/privkey.pem" "$SSL/sic.key"
  if nginx -t; then
    systemctl reload nginx
  else
    ln -sfn "$SSL/tramites.crt" "$SSL/sic.crt"; ln -sfn "$SSL/tramites.key" "$SSL/sic.key"
    nginx -t && systemctl reload nginx
    echo "nginx no aceptó el certificado nuevo; se volvió al propio."
    exit 1
  fi
  systemctl enable --now certbot.timer >/dev/null 2>&1 || true
  ok "Certificado en uso para https://$DOMINIO"
  estado
}

version_certbot() { certbot --version 2>&1 | awk '{print $2}'; }

ip_publica() {
  local v
  v=$(version_certbot || true)
  if [ -z "$v" ] || [ "$(printf '%s\n5.4\n' "$v" | sort -V | head -1)" != "5.4" ]; then
    echo "certbot ${v:-ausente}: se instala la versión oficial por snap (5.4 o superior)."
    command -v snap >/dev/null || apt-get install -y snapd
    apt-get remove -y certbot >/dev/null 2>&1 || true
    snap install --classic certbot
    ln -sf /snap/bin/certbot /usr/bin/certbot
    hash -r
    v=$(version_certbot)
    ok "certbot $v (snap; su temporizador snap.certbot.renew renueva todos los certificados)"
  fi
  preparar
  local a=(certonly --webroot -w "$WEBROOT" --ip-address "$IP_PUBLICA_ESPERADA" --preferred-profile shortlived
           --cert-name ip-publica --agree-tos --non-interactive --keep-until-expiring)
  if [ -n "$CORREO" ]; then a+=(--email "$CORREO" --no-eff-email); else a+=(--register-unsafely-without-email); fi
  if ! certbot "${a[@]}" --dry-run; then echo "La prueba del certificado de IP falló; no se cambió nada."; exit 1; fi
  if ! certbot "${a[@]}"; then echo "certbot no emitió el certificado de IP; nginx sigue igual."; exit 1; fi
  ln -sfn /etc/letsencrypt/live/ip-publica/fullchain.pem "$SSL/ip.crt"
  ln -sfn /etc/letsencrypt/live/ip-publica/privkey.pem "$SSL/ip.key"
  if nginx -t; then
    systemctl reload nginx
  else
    ln -sfn "$SSL/tramites.crt" "$SSL/ip.crt"; ln -sfn "$SSL/tramites.key" "$SSL/ip.key"
    nginx -t && systemctl reload nginx
    echo "nginx no aceptó el certificado de IP; se volvió al propio."
    exit 1
  fi
  ok "Certificado en uso para https://$IP_PUBLICA_ESPERADA"
  openssl x509 -in "$SSL/ip.crt" -noout -subject -issuer -enddate -ext subjectAltName
  systemctl list-timers 'snap.certbot.renew.timer' 'certbot.timer' --no-pager 2>/dev/null || true
}

estado() {
  local c="$SSL/sic.crt"
  [ -e "$c" ] || { echo "No hay $c"; return 1; }
  openssl x509 -in "$c" -noout -subject -issuer -enddate
  if openssl x509 -in "$c" -noout -checkend $((14*24*3600)) >/dev/null; then ok "Vigente por más de 14 días"; else echo "  [AVISO] Vence en menos de 14 días"; fi
  if [ -e "$SSL/ip.crt" ]; then echo "--- IP"; openssl x509 -in "$SSL/ip.crt" -noout -subject -enddate; fi
  systemctl list-timers 'snap.certbot.renew.timer' 'certbot.timer' --no-pager 2>/dev/null || true
}

case "${1:-}" in
  revisar) revisar ;;
  prueba)  prueba ;;
  emitir)  emitir ;;
  ip)      ip_publica ;;
  estado)  estado ;;
  restaurar-nginx) restaurar_nginx ;;
  *) sed -n '2,10p' "$0"; exit 2 ;;
esac
