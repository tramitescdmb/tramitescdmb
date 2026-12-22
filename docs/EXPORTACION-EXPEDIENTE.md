# Exportación del expediente completo y reglas de migración

`GET /api/sgdea/exportar-expediente?id=|numero=` arma un ZIP del expediente documental (`src/lib/exportar-expediente.ts`).
Requiere ver el expediente (nivel de acceso) y administrar o gestionar el archivo, o gestionar la dependencia del
expediente. Cada exportación queda en la bitácora (`PaqueteExpediente`, acción `EXPORTA`, con el resumen en JSON).

Contenido: `documentos/` (vigentes), `comunicaciones/<radicado>/`, `referencias/<radicado>/` (comunicaciones
relacionadas por `respondeAId` en ambos sentidos, hasta 5 niveles y 200, aunque estén en otro expediente),
`preservacion/` (copias PDF/A cuando existen), `indice.json`, `indice.csv` e `informe-reglas.txt`.

Reglas R01–R09 en `REGLAS_MIGRACION`: documentos vigentes, referencias cruzadas, memorandos excluidos, nombres de archivo,
verificación de la huella SHA-256, metadatos sin transformar, fechas ISO 8601 UTC, copias de preservación y contenido
sin modificar. Topes: 600 archivos y 500 MB por paquete.

Pantalla: SGDEA → Administración → Exportación y migración (exportar por número, catálogo de reglas e historial).
