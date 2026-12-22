# Aviso por correo cuando falla un proceso programado

Cuando una unidad falla, systemd llama a `tramites-falla@<unidad>.service`, que pide a la plataforma
enviar un correo al correo de alertas del sistema (`ALERTAS_SISTEMA_CORREO` en el `.env`, varias direcciones
separadas por coma; vacío = tecnologia@cdmb.gov.co) y a los administradores del sistema. El correo sale por la
cuenta institucional de la plataforma.

Las unidades de respaldo (`tramites-respaldo-diario`, `tramites-prueba-restauracion`) traen su `OnFailure=` en
el propio archivo; se instalan como dice `docs/RESPALDOS.md`.

Instalar en la VM (como administrador):

```bash
sudo cp deploy/systemd/tramites-falla@.service /etc/systemd/system/
# Verificar que el puerto de la plataforma es el 3000 (si no, ajustar la línea ExecStart).
for u in $(systemctl list-unit-files 'tramites-*.service' --no-legend | awk '{print $1}' | grep -v '^tramites-falla@'); do
  sudo mkdir -p /etc/systemd/system/$u.d
  printf '[Unit]\nOnFailure=tramites-falla@%%n.service\n' | sudo tee /etc/systemd/system/$u.d/onfailure.conf >/dev/null
done
sudo systemctl daemon-reload
# Prueba (envía un correo real):
sudo systemctl start 'tramites-falla@prueba.service'
```

Limitación: el aviso sale por la propia plataforma. Si la plataforma está caída o el correo no está
configurado, no llega ningún mensaje; en ese caso hace falta una vigilancia externa (otro equipo que
consulte `https://<dominio>/login` cada pocos minutos).

# Vigilancia del almacenamiento (cada 15 minutos)

Lee las unidades configuradas en SGDEA → Administración → Almacenamiento, mide cada hora lo que ocupan las carpetas
con capacidad asignada (`deploy/bin/medir-almacenamiento.sh`, como root, con `du`) y avisa por correo al pasar los
umbrales. En un NAS compartido con otras máquinas el uso se calcula sobre la carpeta de la plataforma frente a la
capacidad asignada si se define (en pantalla o con `ALMACEN_CUOTA_GB` en el `.env`); sin ella se muestra lo que ocupa la carpeta y lo libre real del disco compartido, y solo se avisa si quedan menos de 200 GB libres (crítico: 50 GB), sin importar el porcentaje de uso del disco completo. Instalar en la VM (como root, desde /home/administrador con el repositorio al día):

```bash
cp /opt/tramites/app/deploy/systemd/tramites-almacenamiento.* /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now tramites-almacenamiento.timer
```

# Reconocimiento de texto (OCR)

No necesita temporizador propio (lo lanza `tramites-captura-correo` cada 10 minutos y cada carga de documento).
Solo requiere el motor en la VM (como root). Ver `docs/OCR.md`.

```bash
apt-get install -y tesseract-ocr tesseract-ocr-spa poppler-utils zbar-tools
```

`zbar-tools` lee los códigos de barras y QR de lo que llega de los escáneres de red (ver `docs/DIGITALIZACION.md`).

# Escáneres de red (Administración › Escáneres)

El servicio crea, a partir de lo que el administrador registra en pantalla, la carpeta de cada escáner en el NAS,
su usuario de red y el recurso SMB. Se instala una vez (como root). Ver `docs/DIGITALIZACION.md`.

```bash
apt-get install -y samba
```

```bash
cp /opt/tramites/app/deploy/systemd/tramites-escaneres.* /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now tramites-escaneres.timer
```

# Conversión a PDF/A (Administración › Formatos de preservación)

No necesita temporizador propio (lo lanza `tramites-captura-correo` cada 10 minutos y cada carga de documento).
Requiere en la VM (como root) Ghostscript para PDF e imágenes y, solo si se quieren convertir documentos de Word y Excel, LibreOffice. Ver `docs/PRESERVACION-PDFA.md`.

```bash
apt-get install -y ghostscript
```

```bash
apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc
```

# Cargos y encargos (Usuarios › Cargos y encargos)

Aplica los nombramientos y encargos programados y, el día siguiente a la fecha de fin de un encargo, devuelve el cargo al
titular. Ya corre con la sincronización nocturna del directorio (3:30 a. m.). Este temporizador es opcional: lo adelanta a
las 12:10 a. m. para que el cambio rija desde el comienzo del día. Correrlo dos veces no duplica nada.

```bash
cp /opt/tramites/app/deploy/systemd/tramites-cargos.* /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now tramites-cargos.timer
```
