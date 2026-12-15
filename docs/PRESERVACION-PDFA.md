# Conversión a formato de preservación (PDF/A)

De cada PDF, imagen (JPEG, PNG) y documento de ofimática (DOC, DOCX, XLS, XLSX) de los radicados
(`ComunicacionDocumento`) y de los expedientes del SGDEA (`DocumentoArchivo`, sin los retirados) se genera una copia
PDF/A en el propio servidor, sin servicios externos. El original no se modifica (conserva su huella SHA-256 y sus
firmas); la copia se guarda en `Preservacion/<origen>/<id>.pdf` del almacenamiento de documentos con su propia huella
y se registra en `CopiaPreservacion`.

- Cuándo corre: unos segundos después de cargar un documento y, para los pendientes, cada 10 minutos con el
  temporizador `tramites-captura-correo`. También con «Convertir ahora».
- Cómo: las imágenes pasan a un PDF de una página (pdf-lib, 150 ppp); Word y Excel a PDF con LibreOffice sin interfaz;
  y Ghostscript genera el PDF/A (`-dPDFA=1|2`, color RGB, fuentes incrustadas, metadatos XMP y perfil de color
  como intención de salida, `src/lib/preservacion-pdfa.ts`). Usa baja prioridad (`nice 15`).
- Verificación: la copia debe declarar la parte de PDF/A pedida (XMP `pdfaid:part`) y tener las mismas páginas que el
  documento de origen; si no, queda en error y se reintenta hasta 3 veces. Un PDF que ya declara PDF/A no se duplica.
  La declaración se comprueba por sus metadatos; no sustituye una validación completa con un validador externo.
- Estados: Copia generada, Ya era PDF/A, Sin conversión (tipo no admitido, tamaño máximo o tipo desactivado), Error.
- Se gestiona en SGDEA → Administración → Formatos de preservación: herramientas, pendientes, resultados, convertir
  ahora, reintentar, formato (PDF/A-1b o PDF/A-2b), tamaño máximo, imágenes y ofimática (`ConfiguracionPreservacion`)
  y descarga de cada copia (acción `EXPORTA` en la bitácora).
- Sin LibreOffice, los documentos de Word y Excel quedan pendientes; lo demás se convierte con normalidad.

## Instalación en el servidor (una vez, como root)

```bash
apt-get install -y ghostscript
```

```bash
apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc
```

Comprobar: `gs --version`. Si el perfil de color no está en la ruta habitual, indicar `PRESERVACION_PERFIL_ICC`.
