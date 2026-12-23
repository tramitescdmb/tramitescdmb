import { db } from "@/lib/db";
import { catalogoRed } from "@/lib/red-monitoreo-datos";
import type { Rango, Red } from "@/lib/red-monitoreo";

/** Las parejas «estación|parámetro» de una red con al menos un dato entre las dos fechas. */
export async function coberturaRed(red: Red, { desde, hasta }: Rango): Promise<string[]> {
  const { series } = await catalogoRed();
  const tocan = series.filter((s) => s.estacionId.startsWith(`${red}:`) && s.desde <= hasta && s.hasta >= desde);
  // Si la serie empieza o termina dentro del periodo, tiene dato. Si lo cubre de lado a lado, puede tener un vacío.
  const seguras = tocan.filter((s) => s.desde >= desde || s.hasta <= hasta);
  const porVer = tocan.filter((s) => s.desde < desde && s.hasta > hasta);
  const halladas = porVer.length
    ? await db.$queryRaw<{ estacionId: string; parametro: string }[]>`
        SELECT x."estacionId", x."parametro"
        FROM unnest(${porVer.map((s) => s.estacionId)}::text[], ${porVer.map((s) => s.parametro)}::text[]) AS x("estacionId", "parametro")
        WHERE EXISTS (SELECT 1 FROM "MonitoreoDato" d WHERE d."estacionId" = x."estacionId" AND d."parametro" = x."parametro" AND d."fecha" BETWEEN ${desde}::date AND ${hasta}::date)`
    : [];
  return [...seguras, ...halladas].map((s) => `${s.estacionId}|${s.parametro}`);
}
