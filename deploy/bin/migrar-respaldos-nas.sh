#!/bin/bash
# Pasa las copias de seguridad que hoy quedan en el disco de la VM al NAS y deja en su lugar un enlace, para que
# ningún respaldo (ni documentos de usuarios) quede guardado en la VM. Los scripts y la plataforma siguen usando
# las mismas rutas (/var/backups/tramites y /var/backups/sgdea), que pasan a apuntar al NAS.
#
#   /var/backups/tramites  →  <NAS>/respaldos/tramites   (respaldo diario, copias antes de desplegar; dueño root)
#   /var/backups/sgdea     →  <NAS>/respaldos/sgdea      (copias propias del SGDEA; dueño tramites)
#
# Uso (como root), un paso a la vez:
#   migrar-respaldos-nas.sh revisar   tamaños, espacio del NAS y prueba de escritura; no cambia nada
#   migrar-respaldos-nas.sh copiar    copia al NAS y compara la huella SHA-256 de cada archivo; no borra nada
#   migrar-respaldos-nas.sh cambiar   vuelve a copiar lo nuevo, verifica otra vez, borra de la VM y deja el enlace
# El informe de cada paso queda en /root/migracion-respaldos-<paso>-AAAAMMDD-HHMMSS.txt
set -uo pipefail
umask 077

NAS="${NAS:-/mnt/nas}"
DESTINO_BASE="$NAS/respaldos"
ORIGEN_TRAMITES="${ORIGEN_TRAMITES:-/var/backups/tramites}"
ORIGEN_SGDEA="${ORIGEN_SGDEA:-/var/backups/sgdea}"
PARES=("$ORIGEN_TRAMITES|$DESTINO_BASE/tramites|root" "$ORIGEN_SGDEA|$DESTINO_BASE/sgdea|tramites")
PASO="${1:-}"
INFORME="/root/migracion-respaldos-${PASO:-sin-paso}-$(date +%Y%m%d-%H%M%S).txt"

[ "$(id -u)" = 0 ] || { echo "Ejecutar como root."; exit 1; }
command -v rsync >/dev/null || { echo "Falta rsync: apt install rsync"; exit 1; }
case "$PASO" in revisar|copiar|cambiar) ;; *) sed -n '2,15p' "$0"; exit 1 ;; esac
exec > >(tee "$INFORME") 2>&1

como() { local u="$1"; shift; if [ "$u" = root ]; then "$@"; else sudo -u "$u" "$@"; fi; }

nas_montado() {
  [ "${PRUEBA_SIN_MONTAJE:-0}" = 1 ] && return 0
  ls "$NAS" >/dev/null 2>&1   # dispara el montaje automático
  mountpoint -q "$NAS" || { echo "ERROR: el NAS no está montado en $NAS."; exit 1; }
  local a b; a=$(stat -c %d /); b=$(stat -c %d "$NAS")
  [ "$a" != "$b" ] || { echo "ERROR: $NAS está sobre el disco de la VM (NAS no montado)."; exit 1; }
}

sin_copias_en_curso() {
  exec 9>/run/tramites-respaldo.lock
  flock -n 9 || { echo "ERROR: hay un respaldo diario en curso. Intentar más tarde."; exit 1; }
  local c; for c in "$ORIGEN_SGDEA/.en-curso" "$DESTINO_BASE/sgdea/.en-curso"; do
    if [ -e "$c" ] && [ $(( $(date +%s) - $(stat -c %Y "$c") )) -lt 10800 ]; then echo "ERROR: hay una copia del SGDEA en curso."; exit 1; fi
  done
}

# Lista «huella  ruta-relativa» de todos los archivos (sigue el enlace de la carpeta, no los de adentro).
huellas() { bash -c 'cd "$1"/ && find . -type f ! -name .en-curso -print0 | sort -z | xargs -0 -r sha256sum' _ "$1"; }

verificar() {
  local origen="$1" destino="$2" a b faltan extra n
  a=$(mktemp); b=$(mktemp)
  huellas "$origen" | LC_ALL=C sort > "$a"; huellas "$destino" | LC_ALL=C sort > "$b"
  n=$(wc -l < "$a")
  # Cada archivo de la VM debe estar en el NAS con la misma huella. En el NAS pueden quedar además copias que la VM
  # ya rotó (copias anteriores): se conservan y no cuentan como diferencia.
  faltan=$(LC_ALL=C comm -23 "$a" "$b")
  extra=$(LC_ALL=C comm -13 "$a" "$b" | wc -l)
  rm -f "$a" "$b"
  if [ -z "$faltan" ]; then
    echo "  Verificado: $n archivo(s) de la VM están en el NAS con la misma huella SHA-256."
    [ "$extra" -gt 0 ] && echo "  En el NAS hay además $extra copia(s) anterior(es) que la VM ya había rotado; se conservan."
    return 0
  fi
  echo "  DIFERENCIAS: estos archivos de la VM no están iguales en el NAS (primeros 20):"; echo "$faltan" | head -20
  return 1
}

preparar_destino() {
  local destino="$1"
  mkdir -p "$destino" 2>/dev/null || { echo "ERROR: no se pudo crear $destino en el NAS."; return 1; }
  chmod 755 "$DESTINO_BASE" 2>/dev/null || true   # solo paso; cada carpeta de copias queda en 700
}

# La plataforma (usuario tramites) tiene que poder seguir escribiendo sus copias en el NAS. El NAS puede asignar
# todos los archivos a un mismo usuario (UID del export); lo que cuenta es que el NAS le permita escribir.
puede_escribir() {
  local destino="$1" dueno="$2" prueba
  [ "$dueno" = root ] && return 0
  # La plataforma borra las copias vencidas y enlaza las nuevas con las anteriores: todo debe quedar a su nombre.
  chown -R "$dueno:$dueno" "$destino" 2>/dev/null || true
  prueba="$destino/.prueba-$dueno-$$"
  if sudo -u "$dueno" touch "$prueba" 2>/dev/null; then sudo -u "$dueno" rm -f "$prueba"; return 0; fi
  chmod 777 "$destino" 2>/dev/null && sudo -u "$dueno" touch "$prueba" 2>/dev/null && { rm -f "$prueba"; chmod 700 "$destino"; sudo -u "$dueno" touch "$prueba" 2>/dev/null && { rm -f "$prueba"; return 0; }; chmod 777 "$destino"; echo "  Aviso: $destino queda con permiso 777 para que $dueno pueda escribir."; return 0; }
  echo "ERROR: el usuario $dueno no puede escribir en $destino."; return 1
}

copiar_par() {
  local origen="$1" destino="$2" dueno="$3"
  preparar_destino "$destino" || return 1
  # -H conserva los enlaces duros entre copias (las del SGDEA son incrementales). Sin dueño ni grupo: el NAS asigna
  # el usuario de su export; los permisos 600/700 sí se conservan.
  rsync -rlptH --delay-updates --exclude=.en-curso "$origen"/ "$destino"/ || { echo "ERROR: falló la copia de $origen."; return 1; }
  verificar "$origen" "$destino" "$dueno" || return 1
  puede_escribir "$destino" "$dueno"
}

echo "Migración de respaldos de la VM al NAS · paso «$PASO» · $(date '+%Y-%m-%d %H:%M:%S %Z')"
nas_montado
espacio_sic() {
  local origen; origen=$(findmnt -no SOURCE --target "$NAS" 2>/dev/null)
  echo "Carpeta del SIC en el NAS ${origen:-$NAS}: $(du -sh "$NAS" 2>/dev/null | cut -f1) ocupados (libres para escribir en el volumen compartido: $(df -h --output=avail "$NAS" | tail -1 | tr -d ' '))."
}
espacio_sic

case "$PASO" in
revisar)
  for par in "${PARES[@]}"; do
    IFS='|' read -r origen destino dueno <<< "$par"
    if [ -L "$origen" ]; then echo "- $origen ya es un enlace a $(readlink "$origen")."; continue; fi
    if [ ! -d "$origen" ]; then echo "- $origen no existe."; continue; fi
    echo "- $origen: $(du -sh "$origen" | cut -f1), $(find "$origen" -type f | wc -l) archivo(s), dueño $(stat -c %U "$origen") → $destino"
  done
  prueba="$DESTINO_BASE/.prueba-escritura-$$"
  if mkdir -p "$DESTINO_BASE" 2>/dev/null && touch "$prueba" 2>/dev/null; then
    echo "Escritura de root en el NAS: sí (los archivos quedan a nombre de $(stat -c %U "$prueba"))."; rm -f "$prueba"
  else echo "Escritura de root en el NAS: NO. Hay que permitirla en el NAS para la carpeta respaldos."; fi
  echo "Usuario de la plataforma: $(id tramites 2>/dev/null)"
  echo "Otros archivos de respaldo de más de 1 MB en el disco de la VM (no se tocan):"
  find / -xdev \( -path /var/backups/tramites -o -path /var/backups/sgdea -o -path /proc -o -path /usr \) -prune -o -type f \
    \( -name '*.dump' -o -name '*.sql' -o -name '*.sql.gz' -o -name '*.tar.gz' -o -name '*.tgz' -o -name '*.zip' -o -name '*.bundle' \) \
    -size +1M -printf '  %s bytes\t%TY-%Tm-%Td\t%p\n' 2>/dev/null | sort -rn | head -30
  echo "Disco de la VM: $(df -h --output=size,used,avail,pcent / | tail -1)"
  ;;
copiar)
  sin_copias_en_curso
  fallas=0
  for par in "${PARES[@]}"; do
    IFS='|' read -r origen destino dueno <<< "$par"
    if [ -L "$origen" ] || [ ! -d "$origen" ]; then echo "- $origen: nada que copiar."; continue; fi
    echo "- Copiando $origen ($(du -sh "$origen" | cut -f1)) → $destino"
    copiar_par "$origen" "$destino" "$dueno" || fallas=1
  done
  [ "$fallas" = 0 ] && echo "RESULTADO: copia completa y verificada. Nada se borró de la VM." || { echo "RESULTADO: hubo errores. Nada se borró de la VM."; exit 1; }
  ;;
cambiar)
  sin_copias_en_curso
  for par in "${PARES[@]}"; do
    IFS='|' read -r origen destino dueno <<< "$par"
    if [ -L "$origen" ]; then echo "- $origen ya apunta a $(readlink "$origen")."; continue; fi
    if [ ! -d "$origen" ]; then preparar_destino "$destino" && puede_escribir "$destino" "$dueno" && ln -s "$destino" "$origen" && echo "- $origen → $destino (enlace nuevo)."; continue; fi
    echo "- $origen: copia final y verificación"
    copiar_par "$origen" "$destino" "$dueno" || { echo "ERROR: no se borró $origen."; exit 1; }
    mv "$origen" "$origen.migrado" && ln -s "$destino" "$origen" || { echo "ERROR al dejar el enlace; se restaura."; rm -f "$origen"; mv "$origen.migrado" "$origen"; exit 1; }
    if verificar "$origen.migrado" "$origen" "$dueno"; then
      rm -rf "$origen.migrado"
      echo "  Borrado de la VM. $origen ahora apunta a $destino."
    else
      rm -f "$origen"; mv "$origen.migrado" "$origen"; echo "ERROR: la verificación final falló; se dejó todo como estaba."; exit 1
    fi
  done
  echo "Disco de la VM: $(df -h --output=size,used,avail,pcent / | tail -1)"
  echo "RESULTADO: los respaldos quedan solo en el NAS ($DESTINO_BASE)."
  ;;
esac
echo "Informe: $INFORME"
