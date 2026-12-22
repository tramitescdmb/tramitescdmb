import { db } from "@/lib/db";
import type { DatoEntrada, RechazoEntrada } from "@/lib/red-monitoreo";

/** Guarda lo rechazado de un lote y retira lo que esta vez sí se cargó, para que la lista muestre solo lo vigente. */
export async function guardarRechazos(rechazos: RechazoEntrada[], cargados: DatoEntrada[]) {
  if (cargados.length > 0) {
    await db.$executeRaw`
      DELETE FROM "MonitoreoRechazo" r
      USING unnest(${cargados.map((d) => d.estacionId)}::text[], ${cargados.map((d) => d.parametro)}::text[], ${cargados.map((d) => d.fecha)}::text[]) AS d(e, p, f)
      WHERE r."estacionId" = d.e AND r."parametro" = d.p AND r."fecha" = d.f`;
  }
  // Un mismo INSERT no puede actualizar dos veces la misma fila.
  const unicos = [...new Map(rechazos.map((r) => [`${r.estacionId}|${r.parametro}|${r.fecha}`, r])).values()];
  if (unicos.length === 0) return;
  await db.$executeRaw`
    INSERT INTO "MonitoreoRechazo" ("estacionId", "parametro", "fecha", "valor", "motivo")
    SELECT * FROM unnest(
      ${unicos.map((r) => r.estacionId)}::text[], ${unicos.map((r) => r.parametro)}::text[], ${unicos.map((r) => r.fecha)}::text[],
      ${unicos.map((r) => r.valor)}::text[], ${unicos.map((r) => r.motivo)}::text[])
    ON CONFLICT ("estacionId", "parametro", "fecha")
    DO UPDATE SET "valor" = EXCLUDED."valor", "motivo" = EXCLUDED."motivo", "updatedAt" = now()`;
}

export type GrupoRechazos = { estacionId: string; estacion: string | null; parametro: string; motivo: string; cuantos: number; desde: string; hasta: string; ejemplo: string };

export async function resumenRechazos(): Promise<GrupoRechazos[]> {
  return db.$queryRaw<GrupoRechazos[]>`
    SELECT r."estacionId", max(e."nombre") AS estacion, r."parametro", r."motivo", count(*)::int AS cuantos,
      min(r."fecha") AS desde, max(r."fecha") AS hasta, (array_agg(r."valor" ORDER BY r."fecha" DESC))[1] AS ejemplo
    FROM "MonitoreoRechazo" r LEFT JOIN "MonitoreoEstacion" e ON e."id" = r."estacionId"
    GROUP BY r."estacionId", r."parametro", r."motivo"
    ORDER BY cuantos DESC, r."estacionId", r."parametro"`;
}

export const MAX_RECHAZOS_DESCARGA = 100_000;

export async function detalleRechazos() {
  const [filas, estaciones] = await Promise.all([
    db.monitoreoRechazo.findMany({ orderBy: [{ estacionId: "asc" }, { parametro: "asc" }, { fecha: "asc" }], take: MAX_RECHAZOS_DESCARGA }),
    db.monitoreoEstacion.findMany({ select: { id: true, nombre: true } }),
  ]);
  const nombres = new Map(estaciones.map((e) => [e.id, e.nombre]));
  return filas.map((f) => ({ ...f, estacion: nombres.get(f.estacionId) ?? "" }));
}
