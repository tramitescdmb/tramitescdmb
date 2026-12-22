# Reconocimiento de texto (OCR) de documentos escaneados

Los PDF que nacen digitales traen su texto y se indexan al cargarlos (`src/lib/texto-pdf.ts`). Los PDF escaneados
y las imágenes (JPG, PNG, TIFF) no: el reconocimiento óptico de caracteres los procesa en el propio servidor, sin
servicios externos, y guarda el texto en `contenidoTexto` del documento para que la búsqueda por contenido los
encuentre. El archivo original no se modifica (conserva su huella SHA-256 y sus firmas).

- Alcance: adjuntos de radicados (`ComunicacionDocumento`) y documentos de expedientes del SGDEA (`DocumentoArchivo`, sin los retirados).
- Cuándo corre: unos segundos después de cargar un documento y, para los pendientes, cada 10 minutos con el
  temporizador `tramites-captura-correo` (no hace falta otro temporizador). También con «Procesar ahora».
- Cómo: `pdftoppm` pasa cada página a imagen a 300 ppp y `tesseract` reconoce el texto (idioma configurado,
  por defecto español). Usa un núcleo, con prioridad baja (`nice 15`, `OMP_THREAD_LIMIT=1`).
- Primero se intenta el texto digital del PDF: los cargados antes de la indexación automática lo reciben sin OCR.
- Un documento con error se reintenta hasta 3 veces. Los resultados quedan en `ReconocimientoTexto`.
- Se gestiona en SGDEA → Administración → Reconocimiento de texto (OCR): estado del motor, pendientes, resultados,
  procesar ahora, reintentar, activar o desactivar, idiomas y máximo de páginas por documento (`ConfiguracionOcr`).
- Código: `src/lib/ocr-documentos.ts`, `src/app/api/sgdea/ocr/route.ts`, `src/app/correspondencia/reconocimiento-texto/page.tsx`.

## Instalación en el servidor (una vez, como root)

```bash
apt-get install -y tesseract-ocr tesseract-ocr-spa poppler-utils
```

Comprobar: `tesseract --list-langs` debe listar `spa`. Si se quiere también inglés: `tesseract-ocr-eng` y en la
pantalla idiomas `spa+eng`. La pantalla muestra «En servicio» cuando el motor y el idioma están instalados.
