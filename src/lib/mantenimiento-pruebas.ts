import { db } from "@/lib/db";
import { deleteDocumento } from "@/lib/storage";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";

export type ResultadoReinicioPruebas = {
  comunicaciones: number;
  firmas: number;
  expedientes: number;
  documentosExpediente: number;
  archivosStorage: number;
  archivosStorageConError: number;
  solicitantes: number;
  seriesConsecutivoReiniciadas: number;
};

/**
 * Series del SGDEA que vuelven a 0: radicados de entrada (R) y salida (E) y números de expediente (X).
 * La serie I y las MEMO-… son de los memorandos internos, que tienen módulo propio y no se tocan.
 */
const SERIES_SGDEA = ["R", "E", "X"] as const;

async function borrarArchivos(rutas: string[]) {
  let ok = 0;
  let conError = 0;
  const resultados = await Promise.allSettled(rutas.map((r) => deleteDocumento(r)));
  for (const r of resultados) {
    if (r.status === "fulfilled") ok++;
    else conError++;
  }
  return { ok, conError };
}

export async function reiniciarDatosPruebaSgdea(): Promise<ResultadoReinicioPruebas> {
  // Comunicaciones del SGDEA (los memorandos internos son de otro módulo y se conservan).
  const comunicaciones = await db.comunicacion.findMany({ where: SIN_MEMORANDOS, select: { id: true, terceroId: true } });
  const ids = comunicaciones.map((c) => c.id);
  const tercerosCandidatos = new Set(comunicaciones.map((c) => c.terceroId).filter((id): id is string => id != null));

  // Expedientes abiertos en el SGDEA. Las fichas que publican Trámites o GECON pertenecen a esos módulos y se conservan.
  const expedientes = await db.expedienteDocumental.findMany({ where: { origen: "SGDEA" }, select: { id: true } });
  const idsExpedientes = expedientes.map((e) => e.id);

  const rutas: string[] = [];
  if (ids.length > 0) {
    const docs = await db.comunicacionDocumento.findMany({ where: { comunicacionId: { in: ids } }, select: { storagePath: true } });
    rutas.push(...docs.map((d) => d.storagePath));
  }
  let documentosExpediente = 0;
  if (idsExpedientes.length > 0) {
    const docs = await db.documentoArchivo.findMany({ where: { expedienteDocumentalId: { in: idsExpedientes } }, select: { storagePath: true } });
    documentosExpediente = docs.length;
    rutas.push(...docs.map((d) => d.storagePath));
  }
  const { ok: archivosStorage, conError: archivosStorageConError } = await borrarArchivos(rutas);

  const { count: firmas } =
    ids.length > 0 ? await db.firma.deleteMany({ where: { comunicacionId: { in: ids } } }) : { count: 0 };

  const { count: comunicacionesBorradas } =
    ids.length > 0 ? await db.comunicacion.deleteMany({ where: { id: { in: ids } } }) : { count: 0 };

  let expedientesBorrados = 0;
  if (idsExpedientes.length > 0) {
    await db.$transaction([
      // Ninguna comunicación conservada puede quedar apuntando a un expediente que se borra.
      db.comunicacion.updateMany({ where: { expedienteDocumentalId: { in: idsExpedientes } }, data: { expedienteDocumentalId: null } }),
      db.prestamoExpediente.deleteMany({ where: { expedienteDocumentalId: { in: idsExpedientes } } }),
    ]);
    // Documentos, firmas sobre ellos, documentos físicos y flujos se borran en cascada con el expediente.
    ({ count: expedientesBorrados } = await db.expedienteDocumental.deleteMany({ where: { id: { in: idsExpedientes } } }));
  }

  let solicitantes = 0;
  if (tercerosCandidatos.size > 0) {
    ({ count: solicitantes } = await db.tercero.deleteMany({
      where: { id: { in: [...tercerosCandidatos] }, comunicaciones: { none: {} } },
    }));
  }

  const { count: seriesConsecutivoReiniciadas } = await db.consecutivoRadicado.updateMany({
    where: { serie: { in: [...SERIES_SGDEA] } },
    data: { ultimoNumero: 0 },
  });

  return {
    comunicaciones: comunicacionesBorradas,
    firmas,
    expedientes: expedientesBorrados,
    documentosExpediente,
    archivosStorage,
    archivosStorageConError,
    solicitantes,
    seriesConsecutivoReiniciadas,
  };
}
