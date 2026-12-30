import { after, NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { fechaValida, leerExtraccion, MOTIVO_SIN_ESTACION } from "@/lib/red-monitoreo";
import { retirarCeros } from "@/lib/red-monitoreo-calidad";
import { escribirCarpetaRed } from "@/lib/red-monitoreo-carpeta";
import { ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { revisarEstadoRed } from "@/lib/red-monitoreo-estado";
import { calcularIndicesRed } from "@/lib/red-monitoreo-indices-carga";
import { guardarRechazos } from "@/lib/red-monitoreo-rechazos";
import { tomarTurno } from "@/lib/red-monitoreo-sincronizacion";
import { extractorAutorizado } from "@/lib/red-monitoreo-token";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_CARACTERES = 4_000_000;

export async function POST(req: NextRequest) {
  if (!extractorAutorizado(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const accion = req.headers.get("x-accion");

  if (accion === "turno") return NextResponse.json({ sync: (await tomarTurno()) ?? "" });

  if (accion === "abrir") {
    const desde = fechaValida(req.headers.get("x-desde"));
    const sync = await db.monitoreoSincronizacion.create({ data: { iniciadoEn: new Date(), desde: desde ? new Date(desde) : null } });
    return NextResponse.json({ sync: sync.id });
  }

  const sync = await db.monitoreoSincronizacion.findUnique({ where: { id: req.headers.get("x-sync") ?? "" } });
  if (!sync || sync.terminadoEn) return NextResponse.json({ error: "Carga desconocida o ya cerrada." }, { status: 400 });

  if (accion === "fallar") {
    const mensaje = (await req.text()).replace(/\s+/g, " ").trim().slice(0, 300);
    await db.monitoreoSincronizacion.update({ where: { id: sync.id }, data: { terminadoEn: new Date(), error: mensaje || "Error sin detalle" } });
    return NextResponse.json({ ok: true });
  }
  if (accion === "cerrar") {
    await retirarCeros();
    await calcularIndicesRed();
    const cerrada = await db.monitoreoSincronizacion.update({ where: { id: sync.id }, data: { terminadoEn: new Date() } });
    revalidateTag(ETIQUETA_CACHE, { expire: 0 });
    after(() => revisarEstadoRed().catch((e) => console.error("[red-monitoreo] No se pudo revisar el estado de la red:", e)));
    after(() => escribirCarpetaRed().catch((e) => console.error("[red-monitoreo] No se pudo actualizar la carpeta del NAS:", e)));
    return NextResponse.json({ ok: true, estaciones: cerrada.estaciones, datos: cerrada.datos, rechazados: cerrada.rechazados });
  }
  if (accion !== "lote") return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });

  const texto = await req.text();
  if (texto.length > MAX_CARACTERES) return NextResponse.json({ error: "Lote demasiado grande." }, { status: 413 });
  const { estaciones, datos, rechazos, rechazados } = leerExtraccion(texto);

  for (const e of estaciones) {
    const { id, ...resto } = e;
    await db.monitoreoEstacion.upsert({ where: { id }, create: e, update: resto });
  }

  const ids = [...new Set(datos.map((d) => d.estacionId))];
  const conocidas = new Set((await db.monitoreoEstacion.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((e) => e.id));
  const validos = datos.filter((d) => conocidas.has(d.estacionId));
  if (validos.length > 0) {
    await db.$executeRaw`
      INSERT INTO "MonitoreoDato" ("estacionId", "parametro", "fecha", "valor", "horas", "menorQue")
      SELECT * FROM unnest(
        ${validos.map((d) => d.estacionId)}::text[], ${validos.map((d) => d.parametro)}::text[], ${validos.map((d) => d.fecha)}::date[],
        ${validos.map((d) => d.valor)}::float8[], ${validos.map((d) => d.horas)}::int[], ${validos.map((d) => d.menorQue)}::bool[])
      ON CONFLICT ("estacionId", "parametro", "fecha")
      DO UPDATE SET "valor" = EXCLUDED."valor", "horas" = EXCLUDED."horas", "menorQue" = EXCLUDED."menorQue"`;
  }
  const sinEstacion = datos.filter((d) => !conocidas.has(d.estacionId));
  await guardarRechazos([...rechazos, ...sinEstacion.map((d) => ({ ...d, valor: String(d.valor), motivo: MOTIVO_SIN_ESTACION }))], validos);
  const fuera = rechazados + sinEstacion.length;
  await db.monitoreoSincronizacion.update({
    where: { id: sync.id },
    data: { estaciones: { increment: estaciones.length }, datos: { increment: validos.length }, rechazados: { increment: fuera } },
  });
  return NextResponse.json({ recibidos: validos.length, estaciones: estaciones.length, rechazados: fuera });
}
