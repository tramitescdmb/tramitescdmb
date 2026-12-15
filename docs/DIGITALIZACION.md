# Digitalización desde escáneres de red

El SGDEA recibe lo escaneado en los multifuncionales de red de cualquier marca (Ricoh, Kyocera, Canon, HP, Xerox,
Konica Minolta, Brother…) por la función estándar **escanear a carpeta** (SMB/CIFS o FTP). No requiere software del
fabricante, controladores ni servicios externos.

## Cómo funciona

1. El multifuncional deja el PDF (o JPG, PNG, TIFF) en una carpeta compartida del almacenamiento de documentos.
2. Cada 10 minutos (temporizador `tramites-captura-correo`) y con «Revisar carpetas ahora», el SGDEA toma los
   archivos que llevan más de un minuto sin cambiar, los guarda en el almacenamiento con su huella SHA-256 y los
   borra de la carpeta del escáner (si fallan, quedan en la subcarpeta `con-error`). Un archivo repetido (misma
   huella) no se vuelve a cargar.
3. Lee los códigos de barras y QR de cada página (`zbarimg`):
   - **Rótulo del radicado** (código de barras Code 128 o QR de verificación, el que se imprime en «Rótulo con
     código de barras») adherido al documento: el documento completo se agrega al radicado.
   - **Hoja de digitalización** (QR `SGDEA-DIGITALIZAR:<número>`, se imprime desde el radicado, el expediente o la
     bandeja): separa documentos dentro de un mismo escaneo. Las páginas que siguen a cada hoja van a ese radicado o
     expediente y la hoja se retira. Así se escanea un lote completo de una vez.
   - Sin código, o con un número que no existe o está anulado/cerrado: queda en **Ventanilla única → Bandeja de
     digitalización**, donde se asigna escribiendo el número o se descarta con motivo.
4. Ya asignado, el reconocimiento de texto (OCR, `docs/OCR.md`) lo indexa para la búsqueda por contenido.

Todo queda en la auditoría (recepción, asignación automática o manual, descarte) y en el registro de procesos.
Los documentos asignados solos quedan a nombre del responsable de la carpeta.

## Configuración

Todo se hace en SGDEA → Administración → Escáneres; TI no crea carpetas, usuarios ni recursos compartidos.

1. El administrador agrega el equipo: nombre, IP del escáner y responsable.
2. En menos de un minuto el servicio del servidor (`tramites-escaneres.timer`, root) crea:
   - la carpeta del equipo dentro del almacenamiento de documentos (`<punto de montaje del NAS>/escaner/<nombre>`;
     los archivos quedan solo en el NAS);
   - un usuario de red propio del equipo (sin acceso al sistema, solo SMB) con contraseña generada por la plataforma;
   - el recurso SMB `\\<IP del servidor>\escaner-<nombre>`, que solo acepta conexiones desde la IP del escáner
     (sin IP: la red local) y escribe como el usuario de la plataforma;
   - la regla del firewall para el puerto 445 desde esa IP.
3. La pantalla muestra la ruta de red, el usuario y la contraseña para escribirlos una vez en el escáner
   (destino «carpeta» / SMB, PDF de varias páginas, 300 ppp). «Nueva contraseña» la cambia en ambos lados;
   «Desactivar» o «Quitar» retiran el acceso de red. Quitar un equipo nunca borra archivos.

Los operadores solo usan Ventanilla única → Bandeja de digitalización.

Alternativa sin carpeta: «escanear a correo» hacia una cuenta de correo gestionada (Administración → Cuentas de
correo) radica cada envío como comunicación de entrada.

Variables opcionales (`.env`): `ESCANER_DIR` (raíz de las carpetas), `ESCANER_IP_SERVIDOR` (IP que se muestra en la
ruta de red), `ESCANER_USUARIO_PLATAFORMA` (usuario del sistema que corre la plataforma, por defecto `tramites`).

## Instalación en el servidor (una vez, como root)

```bash
apt-get install -y zbar-tools poppler-utils samba
```

```bash
cp /opt/tramites/app/deploy/systemd/tramites-escaneres.* /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now tramites-escaneres.timer
```

Programa del servicio: `deploy/bin/escaneres-red.mjs` (valida de nuevo todo lo que recibe de la plataforma;
estado en `/var/lib/sic-escaneres/`, configuración en `/etc/samba/sic-escaneres.conf`).

Código: `src/lib/digitalizacion.ts`, `src/app/api/sgdea/digitalizacion/route.ts`,
`src/app/correspondencia/digitalizacion/`.
