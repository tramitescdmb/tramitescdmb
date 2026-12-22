import { db } from "@/lib/db";
import { getPendientesArchivisticos } from "@/lib/disposicion-final-data";
import { ejecutarDisposicionFinalLote } from "@/lib/correspondencia";
import { registrarAuditoriaDoc } from "@/lib/auditoria-doc";

export const PROCESO_DISPOSICION_AUTOMATICA = "disposicion-automatica";

/**
 * Ejecuta la disposición final vencida de las series que tienen activada la disposición automática (MoReq 2.4).
 * Respeta los mismos impedimentos que la ejecución manual: aplazamientos, transferencia sin confirmar,
 * documentos archivados en un expediente y subseries sin disposición definida. Las eliminaciones y
 * selecciones quedan en un acta cuyo responsable es el definido en la serie.
 */
export async function ejecutarDisposicionAutomatica() {
  const series = await db.serieDocumental.findMany({
    where: { disposicionAutomatica: true, responsableDisposicionAutomatica: { not: null } },
    select: { id: true, codigo: true, responsableDisposicionAutomatica: true },
  });
  if (series.length === 0) return { series: 0, dispuestas: 0, omitidas: 0 };
  const { pendientesDisposicion } = await getPendientesArchivisticos();
  let dispuestas = 0;
  let omitidas = 0;
  for (const serie of series) {
    const ids = pendientesDisposicion.filter((c) => c.serieId === serie.id).map((c) => c.id);
    if (ids.length === 0) continue;
    const r = await ejecutarDisposicionFinalLote({
      comunicacionIds: ids,
      responsable: serie.responsableDisposicionAutomatica ?? "",
      motivacion: `Disposición final automática de la serie ${serie.codigo}, según la TRD.`,
      aprobadaPorId: null,
    });
    dispuestas += r.dispuestas.length;
    omitidas += r.omitidas.length;
    await Promise.all(
      r.dispuestas.map((c) =>
        registrarAuditoriaDoc({
          entidad: "Comunicacion",
          entidadId: c.id,
          accion: "DISPONE",
          usuarioId: null,
          ip: null,
          userAgent: "disposicion-automatica",
          detalle: `Disposición final automática de ${c.radicado} (serie ${serie.codigo})${c.requirioActa ? ` — responsable: ${serie.responsableDisposicionAutomatica}` : ""}`,
        }).catch(() => {})
      )
    );
  }
  return { series: series.length, dispuestas, omitidas };
}
