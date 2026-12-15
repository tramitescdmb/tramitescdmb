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

- Pantalla: SGDEA → Administración → Escáneres (el administrador del sistema agrega, cambia, activa o quita
  carpetas; la pantalla avisa si la carpeta no existe o no tiene permisos, y trae la guía de conexión por marca
  y tipo de equipo). Los operadores solo usan Ventanilla única → Bandeja de digitalización.
- Recomendado: una carpeta por equipo dentro del almacenamiento de documentos, por ejemplo
  `/mnt/nas/escaner/ventanilla`, compartida por SMB en el NAS para el usuario del escáner. La plataforma debe poder
  leer y borrar en ella.
- En el multifuncional: destino «carpeta» (SMB) `\\<NAS>\<recurso>\escaner\ventanilla`, formato PDF (de varias
  páginas), 300 ppp, blanco y negro o escala de grises.

Alternativa sin carpeta: «escanear a correo» hacia una cuenta de correo gestionada (Administración → Cuentas de
correo) radica cada envío como comunicación de entrada.

## Instalación en el servidor (una vez, como root)

```bash
apt-get install -y zbar-tools poppler-utils
```

Código: `src/lib/digitalizacion.ts`, `src/app/api/sgdea/digitalizacion/route.ts`,
`src/app/correspondencia/digitalizacion/`.
