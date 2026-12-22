# Interoperabilidad: OAI-PMH 2.0 y CMIS 1.1

Dos servicios de solo lectura que publican los expedientes de acceso público (`nivelAcceso = PUBLICA`). No se publican
expedientes clasificados o reservados ni documentos retirados. Ambos son públicos en el proxy (`/api/oai`, `/api/cmis`);
el contenido de los documentos en CMIS exige sesión con permiso sobre el archivo.

## OAI-PMH (`/api/oai`)

- Verbos: Identify, ListMetadataFormats, ListSets, ListIdentifiers, ListRecords, GetRecord. Formato `oai_dc` (Dublin Core
  sin calificar). Conjuntos = dependencias con expedientes públicos. Páginas de 50 con `resumptionToken`.
- Fecha de cada registro = última modificación del expediente (granularidad de segundos); no hay registros borrados.
- Identificador: `oai:<repositorio>:<número del expediente>`; el repositorio es el nombre del servidor o `OAI_REPOSITORIO`.
  Variables opcionales: `OAI_NOMBRE` (nombre del repositorio) y `OAI_CORREO_ADMIN`.
- Código: `src/lib/oai-pmh.ts`, `src/app/api/oai/route.ts`.

## CMIS (`/api/cmis/browser`)

- Enlace Browser (JSON), solo lectura: información del repositorio, `object`, `children`, `parent` y `content`.
  Cada expediente es una carpeta de la raíz y sus documentos vigentes son documentos de la carpeta, con tipo, tamaño,
  nombre y huella SHA-256 (`cmis:contentStreamHash`). Las operaciones de escritura responden «solo lectura».
- Código: `src/lib/cmis.ts`, `src/app/api/cmis/browser/[[...ruta]]/route.ts`.

Se ve en SGDEA → Administración → Interoperabilidad (direcciones, cifras y enlaces de prueba).
