# Respaldos y recuperación

Soporte de los requisitos MoReq 6.15, 6.16, 6.38, 6.39 y 8.3.

## Qué se respalda y cuándo

| Proceso | Cuándo | Qué hace | Dónde se ve |
|---|---|---|---|
| `tramites-respaldo-diario.timer` → `respaldo-diario.sh` | Todos los días, 1:00 a. m. (Bogotá) | Copia completa de la base (`pg_dump -Fc`, verificada con `pg_restore --list`), configuración del servidor, inventario de documentos del NAS, manifiesto y huellas SHA-256. Copia externa si está configurada. | Administración → Procesos programados, «Respaldo diario» |
| `tramites-prueba-restauracion.timer` → `probar-restauracion.sh` | Día 1 de cada mes, 4:30 a. m. | Restaura el último respaldo en una base temporal, compara tablas y filas con producción, mide el tiempo y la borra. | «Prueba de restauración» |
| `desplegar.sh` | En cada despliegue | Copia de la base antes de desplegar (`antes-desplegar-*.dump`, 60 días). | — |

Si cualquiera de los dos procesos falla, systemd envía un correo (`OnFailure=tramites-falla@`) al correo de alertas
del sistema y a los administradores. El resultado de cada ejecución queda registrado con su resumen.

## Contenido de cada copia

`/var/backups/tramites/diario/AAAAMMDD-HHMMSS/` (carpeta y archivos con permiso 700/600, dueño root):

| Archivo | Contenido |
|---|---|
| `base.dump` | Base de datos completa (formato personalizado de PostgreSQL): datos, metadatos de todos los documentos, bitácora, firmas. |
| `configuracion.tar.gz` | nginx, unidades systemd `tramites-*`, `/opt/tramites/bin`, `fstab` y los parámetros del respaldo. El `.env` solo si `RESPALDO_INCLUIR_ENV=1`. |
| `inventario-nas.tsv.gz` | Ruta, tamaño y fecha de cada archivo del NAS (metadatos, no el contenido). |
| `manifiesto.txt` | Fecha, servidor, commit desplegado, versión de PostgreSQL, tablas, filas, tamaños, documentos del NAS y errores. |
| `SHA256SUMS` | Huella de cada archivo. Verificar con `cd <carpeta> && sha256sum -c SHA256SUMS`. |

Con `RESPALDO_DOCUMENTOS=1`, los documentos del NAS se copian además en `/var/backups/tramites/diario/documentos/AAAAMMDD-HHMMSS/`
(con enlaces duros: cada día solo ocupa lo que cambió). Se excluyen `derivados/` (se regenera) y `_subidas/` (temporales).

## Parámetros

En `/etc/default/tramites-respaldo` (plantilla en `deploy/systemd/tramites-respaldo.ejemplo`): carpeta, retención en días,
copias mínimas, inventario del NAS, copia de documentos, inclusión del `.env` y copia externa (`RESPALDO_NUBE_MODO` =
`rsync` o `rclone`, `RESPALDO_NUBE_DESTINO`, `RESPALDO_NUBE_LLAVE`, `RESPALDO_NUBE_DOCUMENTOS`). Sin el archivo se usan
los valores predeterminados (10 días, mínimo 3 copias, sin copia externa).

Antes de escribir, el respaldo comprueba que haya al menos el doble del tamaño de la última copia (o 1 GB) libre. Si la
copia de la base falla, no se borra ninguna copia anterior.

## Instalación (como root en la VM)

```bash
cp /opt/tramites/app/deploy/bin/respaldo-diario.sh /opt/tramites/app/deploy/bin/probar-restauracion.sh /opt/tramites/bin/
chmod +x /opt/tramites/bin/respaldo-diario.sh /opt/tramites/bin/probar-restauracion.sh
cp /opt/tramites/app/deploy/systemd/tramites-respaldo-diario.* /opt/tramites/app/deploy/systemd/tramites-prueba-restauracion.* /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now tramites-respaldo-diario.timer tramites-prueba-restauracion.timer
systemctl start tramites-respaldo-diario.service && journalctl -u tramites-respaldo-diario -n 20 --no-pager
```

## Copia externa (nube), cuando haya servidor

1. Crear la llave: `ssh-keygen -t ed25519 -N '' -f /root/.ssh/respaldo_nube` y registrar `/root/.ssh/respaldo_nube.pub` en
   el servidor de destino.
2. En `/etc/default/tramites-respaldo`: `RESPALDO_NUBE_MODO=rsync` y `RESPALDO_NUBE_DESTINO=usuario@IP:/ruta/respaldos`.
3. Probar: `systemctl start tramites-respaldo-diario.service`.

## Recuperación

Tiempo objetivo: menos de 2 horas (MoReq 8.3). La prueba mensual mide el tiempo de restaurar la base.

1. **Base de datos** (VM existente):
   ```bash
   systemctl stop tramites
   sudo -u postgres dropdb tramites && sudo -u postgres createdb -O <usuario-de-DATABASE_URL> tramites
   sudo -u postgres pg_restore --no-owner --role=<usuario-de-DATABASE_URL> -d tramites < /var/backups/tramites/diario/<copia>/base.dump
   systemctl start tramites && curl -sk https://127.0.0.1/api/salud
   ```
   Antes de restaurar, verificar la copia: `cd /var/backups/tramites/diario/<copia> && sha256sum -c SHA256SUMS`.
2. **VM nueva**: instalar Ubuntu, PostgreSQL, Node y nginx; montar el NAS en la misma ruta; extraer
   `configuracion.tar.gz` en `/` (`tar xzf configuracion.tar.gz -C / --absolute-names`); clonar el repositorio en
   `/opt/tramites/app` en el commit del manifiesto; restaurar el `.env` desde su resguardo; restaurar la base (paso 1);
   `npm ci && npm run build`; `systemctl daemon-reload && systemctl enable --now tramites` y los temporizadores.
3. **Documentos**: viven en el NAS. Si se perdieran, se copian de `documentos/<copia>/` (o de la copia externa) a la ruta
   de `ALMACEN_LOCAL_DIR`, y se cotejan con `inventario-nas.tsv.gz`.

## Copias del SGDEA (función propia del módulo)

Pantalla: SGDEA → Administración → **Copias de seguridad** (solo administradores de archivo). Copia **solo** lo del SGDEA
(`src/lib/sgdea-respaldo.ts`): sus tablas (TRD, comunicaciones, expedientes documentales, documentos, firmas y solicitudes de
firma del SGDEA, bitácora, matriz MoReq, borradores de memorando) en NDJSON comprimido y sus documentos del almacenamiento
(`Correspondencia/` y `SGDEA/`), con manifiesto y huella SHA-256 de cada archivo. Los documentos sin cambios se enlazan a la
copia anterior. Botones: **Hacer copia ahora**, **Verificar**, **Revisar documentos** y **Reponer los que faltan** (nunca
sobrescribe un archivo existente). Todo queda en la bitácora del SGDEA y en Procesos programados.

Parámetros (`.env`): `SGDEA_RESPALDO_DIR` (predeterminado `/var/backups/sgdea`) y `SGDEA_RESPALDO_RETENCION_DIAS`
(10; siempre quedan 3 copias). La copia es incremental: los documentos sin cambios se enlazan a la copia anterior y no ocupan espacio de nuevo. La pantalla muestra en vivo el avance de la copia en curso.

Instalación (como root):

```bash
install -d -o tramites -g tramites -m 700 /var/backups/sgdea
cp /opt/tramites/app/deploy/systemd/tramites-cron-sgdea-respaldo.* /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now tramites-cron-sgdea-respaldo.timer
```

## Disponibilidad (MoReq 8.1 y 8.2)

`tramites-disponibilidad.timer` ejecuta cada minuto `deploy/bin/vigilante-disponibilidad.sh`, que consulta dos veces
`/api/salud` (directo a la aplicación y a través de nginx; comprueba base de datos y almacenamiento) y agrega una
línea a `/var/log/tramites/disponibilidad-AAAAMM.log`. Cada consulta es una petición diminuta: no pesa en el servidor
ni en el disco (unos 60 KB por día). Si la plataforma no responde 3 minutos seguidos, el servicio falla una sola vez y
systemd avisa por correo (`tramites-falla@`; si la aplicación estuviera completamente caída, el aviso queda en el
registro de systemd y `Restart=always` la levanta).

**En pantalla:** SGDEA → Administración → **Indicadores de servicio** (solo administradores de archivo) muestra la disponibilidad de las últimas 24 horas, 30 días, el trimestre y el año con la inactividad frente a los límites, el estado de los respaldos y de la prueba de restauración (con su tiempo), los tiempos de búsqueda y de las funciones principales (botón «Medir tiempos ahora», con historial), el volumen de datos, el espacio del almacenamiento de documentos y el estado de los índices de búsqueda. La aplicación lee las mediciones de `DISPONIBILIDAD_DIR` (por omisión `/var/log/tramites`); el resumen por comando sigue disponible:

Resumen de los últimos N días (por omisión 30): `/opt/tramites/app/deploy/bin/disponibilidad-resumen.sh 90`. Muestra el
porcentaje de disponibilidad, los minutos sin respuesta, la racha más larga y las horas de inactividad frente al límite
(10 h por trimestre, 40 h al año). Los reinicios de un despliegue aparecen como unos segundos sin respuesta.

Parámetros opcionales en `/etc/default/tramites-disponibilidad`: `URL_APP`, `URL_WEB`, `DISPONIBILIDAD_DIR`.

Instalación (como root):

```
cp /opt/tramites/app/deploy/systemd/tramites-disponibilidad.* /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now tramites-disponibilidad.timer
```

## Búsqueda con grandes volúmenes (MoReq 8.4 y 8.6)

El esquema de la base declara la extensión `pg_trgm` y 12 índices de trigramas (más uno GIN de palabras clave) sobre los
campos que recorre la búsqueda por texto: radicado, asunto, tercero, contenido y respuesta de los radicados, nombre y texto
extraído de los adjuntos, y número y asunto de los expedientes. `prisma db push` los crea sin comandos adicionales durante
el despliegue (si el usuario de la base no pudiera crear la extensión, el despliegue se devuelve solo). Para que los índices
se usen, la búsqueda resuelve primero los radicados y expedientes que coinciden por adjuntos y dependencias
(`resolverBusquedaAdjuntos`, `resolverBusquedaExpedientes`) y, si hay pocas coincidencias, las fija antes de ordenar
(`acotarSiHayPocas`).

Prueba con 1 000 000 de radicados sintéticos (12-dic-2026): una búsqueda selectiva pasó de 2 s (recorriendo la tabla) a
menos de 0,5 s; con coincidencias muy numerosas el tiempo depende del número de filas devueltas, no del tamaño de la tabla.

## Respaldos solo en el NAS

Regla de la entidad: ninguna copia queda en el disco de la VM. `deploy/bin/migrar-respaldos-nas.sh` pasa
`/var/backups/tramites` y `/var/backups/sgdea` a `<NAS>/respaldos/` y deja en su lugar un enlace, de modo que el
respaldo diario, las copias antes de desplegar, la prueba de restauración y las copias del SGDEA siguen usando las
mismas rutas pero escriben en el NAS. Pasos (como root), uno a la vez: `revisar` (no cambia nada), `copiar` (copia y
compara la huella SHA-256 de cada archivo; no borra) y `cambiar` (copia lo nuevo, verifica otra vez, borra de la VM y
deja el enlace). Si el NAS no está montado, los respaldos fallan y avisan por correo en lugar de escribir en la VM.
