# Certificado https de Let's Encrypt para sic.cdmb.gov.co

## Situación de partida (15-dic-2026)

- `sic.cdmb.gov.co` ya existe en el DNS público y apunta a la IP pública `181.225.78.230`; en la red interna
  resuelve a `192.168.7.61`. `cdmb.gov.co` no publica registros CAA, de modo que cualquier autoridad
  certificadora, incluida Let's Encrypt, puede emitir para ese nombre.
- nginx usa hoy un certificado propio (`/etc/nginx/ssl/tramites.crt`), que los navegadores marcan como no seguro.

## Qué se instala

| Pieza | Archivo del repositorio | Destino en la VM |
|---|---|---|
| Sitio nginx (puerto 80 con retos ACME, https del dominio, https por IP) | `deploy/nginx/tramites` | `/etc/nginx/sites-available/tramites` |
| Paso a la aplicación (común) | `deploy/nginx/tramites-proxy.conf` | `/etc/nginx/snippets/tramites-proxy.conf` |
| Emisión, prueba y estado | `deploy/bin/certificado-letsencrypt.sh` | se ejecuta desde `/opt/tramites/app` |
| Revisión diaria del vencimiento | `deploy/systemd/tramites-certificado.*` | `/etc/systemd/system/` |

- Validación **HTTP-01** con `certbot certonly --webroot` sobre `/var/www/letsencrypt`. certbot no modifica
  la configuración de nginx; la configuración sigue versionada en el repositorio.
- nginx lee siempre `/etc/nginx/ssl/sic.crt` y `sic.key`. Son enlaces: antes de la emisión apuntan al certificado
  propio; después, a `/etc/letsencrypt/live/sic.cdmb.gov.co/`. Así la configuración nueva se puede cargar
  antes de tener el certificado.
- Renovación: `certbot.timer` (paquete de Ubuntu) corre dos veces al día y renueva cuando corresponde; el gancho
  `/etc/letsencrypt/renewal-hooks/deploy/recargar-nginx.sh` recarga nginx tras cada renovación.
- Vigilancia: Let's Encrypt dejó de enviar correos de vencimiento en junio de 2025. `tramites-certificado.timer`
  revisa cada día a las 7:30 y, si al certificado le quedan menos de 14 días, envía el aviso de falla por
  correo (`tramites-falla@`).
- Duración: hoy 90 días; desde el 10-feb-2027 serán 64 días y desde el 16-feb-2028, 45 días. La renovación
  automática lo absorbe sin cambios.
- Accesos por IP (`https://192.168.7.61/...`): las páginas pasan con la misma ruta a `https://sic.cdmb.gov.co`;
  las rutas `/api/` siguen respondiendo por la IP (vigilante de disponibilidad, escáneres, procesos internos).
  Por http (puerto 80) todo pasa a `https://sic.cdmb.gov.co`, incluido el sitio público de Negocios Verdes, que
  deja de servirse por http.

## Requisitos que dependen de TI

1. Puerto **80/tcp** abierto desde internet hacia `192.168.7.61` (NAT de `181.225.78.230`). Let's Encrypt valida
   por ese puerto en la emisión y en cada renovación; si se cierra después, la renovación falla.
2. Puerto **443/tcp** abierto desde internet hacia `192.168.7.61`, para que el público use la plataforma.
3. Salida de la VM a internet por 443 hacia `acme-v02.api.letsencrypt.org`.

## Pasos en la VM (como root, uno por vez)

Requieren que el cambio esté en `main` y desplegado (sin cambio de esquema: se despliega solo).

1. Revisión sin cambios: `/opt/tramites/app/deploy/bin/certificado-letsencrypt.sh revisar`
2. Instalación de certbot (paquete de Ubuntu; trae `certbot.timer`): `apt-get update && apt-get install -y certbot`
   (el paso 3 también lo instala si falta).
3. Prueba (instala certbot y la configuración nueva; emisión de prueba contra el entorno de pruebas):
   `/opt/tramites/app/deploy/bin/certificado-letsencrypt.sh prueba`
4. Emisión real: `CORREO=tecnologia@cdmb.gov.co /opt/tramites/app/deploy/bin/certificado-letsencrypt.sh emitir`
5. Vigilancia diaria:
   `cp /opt/tramites/app/deploy/systemd/tramites-certificado.* /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now tramites-certificado.timer`
6. Dirección pública en la aplicación:
   `sed -i -E 's|^URL_PLATAFORMA=.*|URL_PLATAFORMA="https://sic.cdmb.gov.co"|; s|^URL_PUBLICA_NV=.*|URL_PUBLICA_NV="https://sic.cdmb.gov.co"|' /opt/tramites/app/.env && systemctl restart tramites`
7. En Administración › Correo, campo «Dirección de la plataforma para los enlaces de los correos»: `https://sic.cdmb.gov.co` (si está lleno, prevalece
   sobre el `.env`).

Los pasos 3 y 4 se corren en la misma sesión: entre ambos, el sitio de Negocios Verdes por http ya redirige a https.
Si el paso 3 o 4 falla, nginx sigue sirviendo con el certificado propio. Para volver a la configuración anterior:
`/opt/tramites/app/deploy/bin/certificado-letsencrypt.sh restaurar-nginx`.

Comprobación: abrir `https://sic.cdmb.gov.co` desde un celular con datos móviles (fuera de la red de la CDMB) y
`/opt/tramites/app/deploy/bin/certificado-letsencrypt.sh estado` en la VM.

## Certificado para la IP pública (181.225.78.230)

`certificado-letsencrypt.sh ip` emite un certificado de Let's Encrypt para la IP pública con el perfil `shortlived`
(6 días; obligatorio para IP). Requiere certbot 5.4 o superior (primera versión que valida IP por webroot); si el
de Ubuntu es menor, el script lo reemplaza por el paquete oficial de snap, cuyo temporizador `snap.certbot.renew`
renueva todos los certificados. Primero hace una prueba en el entorno de pruebas; si falla no cambia nada.

nginx sirve ese certificado en el bloque por IP (`/etc/nginx/ssl/ip.crt|key`), porque los navegadores no envían el
nombre (SNI) al entrar por IP. Por la IP interna 192.168.7.61 el navegador sigue avisando: ningún certificado
público cubre una IP privada. `tramites-certificado` avisa si al certificado de IP le quedan menos de 2 días
(revisión a las 7:30 y 19:30).

## Límites de emisión de Let's Encrypt

- 50 certificados por semana por dominio registrado (`cdmb.gov.co` y sus subdominios, sumando los que pidan otros
  servidores de la entidad): aquí se emite uno, para
  un solo nombre (`sic.cdmb.gov.co`), y se renueva unas seis veces al año.
- 5 certificados idénticos por semana: `emitir` usa `--keep-until-expiring`, de modo que repetirlo con un
  certificado vigente no emite otro. La renovación automática emite solo cuando corresponde.
- 5 validaciones fallidas por hora por nombre y cuenta: `prueba` comprueba primero, sin contactar a Let's Encrypt,
  que nginx sirve la carpeta de retos, y luego valida con `--dry-run` contra el entorno de pruebas (staging), que
  no cuenta para los límites de producción. `emitir` se corre solo después de una `prueba` correcta.
- Las renovaciones que siguen la información ARI de Let's Encrypt quedan exentas de los límites.

## HSTS

Se deja comentado en `deploy/nginx/tramites`. Se activa cuando el certificado lleve al menos dos semanas
renovándose sin fallas: primero `max-age=86400` y después `31536000`, sin `includeSubDomains`.

## Efecto sobre las firmas electrónicas y los PDF firmados

- La firma de un documento se registra con una huella calculada sobre el identificador del documento, su nombre,
  la huella SHA-256 del archivo original y la fecha de la firma (`hashContenidoFirmaDocumento`,
  `src/lib/solicitudes-firma.ts`). Ni la dirección de la plataforma ni el certificado https entran en ese cálculo:
  las firmas existentes y sus huellas no cambian.
- El sello, el QR y el enlace del validador se estampan cada vez que se descarga el PDF, a partir del archivo
  original guardado (rutas `.../rotulado`, `pdf-unico`, `consolidado`). La dirección sale de
  `basePublica()` (`src/lib/base-publica.ts`): campo «Dirección de la plataforma para los enlaces de los correos» de Administración › Correo o
  `URL_PLATAFORMA`. Después del paso 5/6, toda descarga nueva lleva `https://sic.cdmb.gov.co/validar-firma?csv=…`.
- Los PDF descargados o impresos antes conservan `https://192.168.7.61/validar-firma?csv=…`. Esa dirección sigue
  atendida por nginx y pasa a `https://sic.cdmb.gov.co/validar-firma?csv=…` con el mismo código; el validador
  busca solo por el código CSV, por lo que el resultado es el mismo. Como `192.168.7.61` es una dirección interna,
  esos QR solo abren desde la red de la CDMB (igual que hoy), y el navegador muestra primero el aviso del
  certificado propio de la IP. Desde fuera, el código CSV impreso se puede escribir en
  `https://sic.cdmb.gov.co/validar-firma`.
