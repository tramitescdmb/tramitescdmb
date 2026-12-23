import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion } from "@/lib/permisos";
import { AGRUPACIONES, MAX_CONSULTA, MAX_INFORMES, MAX_NOMBRE, nombreCalculo } from "@/lib/red-monitoreo-constructor";
import { consultarDefinicion, leerDefinicion } from "@/lib/red-monitoreo-constructor-datos";
import { decimal, respuestaCsv, seguro } from "@/lib/red-monitoreo-csv";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { esPanel, leerPanel } from "@/lib/red-monitoreo-panel";
import { imagenesSinUso, rutaImagen } from "@/lib/red-monitoreo-panel-imagenes";
import { deleteDocumento } from "@/lib/storage";

export const runtime = "nodejs";

const consultaDe = (q: URLSearchParams) => Object.fromEntries([...new Set(q.keys())].map((k) => [k, q.getAll(k)]));
const error = (mensaje: string, status: number) => NextResponse.json({ error: mensaje }, { status });

async function autor() {
  const [sesion, { construye }] = await Promise.all([verificarSesion(), accesoRedMonitoreo()]);
  return sesion && construye ? sesion.userId : null;
}

/** Los datos de la gráfica en pantalla, en CSV. */
export async function GET(req: NextRequest) {
  if (!(await autor())) return error("No autorizado.", 403);
  const d = await leerDefinicion(consultaDe(req.nextUrl.searchParams));
  if (!d) return error("Sin datos registrados.", 404);
  const r = await consultarDefinicion(d);
  if (r.tipo === "sin-cruce") return error(r.motivo, 400);
  const unidad = (p: { nombre: string; unidad: string | null }) => `${p.nombre} (${p.unidad})`;
  const grupo = AGRUPACIONES[d.grafica === "calor" ? "mes" : d.agrupar];
  const archivo = `informe-${d.a.p.codigo.toLowerCase()}-${d.rango.desde}-a-${d.rango.hasta}`;
  if (r.tipo === "torta") return respuestaCsv(archivo, ["Categoría", "Datos"], r.porciones.map((p) => [p.etiqueta, p.valor]));
  if (r.tipo === "cruce") return respuestaCsv(archivo, [d.cruce?.nivel === "si" ? "Estación" : "Municipio", grupo, unidad(d.a.p), unidad(d.b!.p)], r.pares.map((p) => [seguro(p.sitio), p.clave, decimal(p.x), decimal(p.y)]));
  const nombres = new Map(d.a.elegidas.map((e) => [e.id, e]));
  return respuestaCsv(
    archivo,
    ["Estación", "Municipio", grupo, `${nombreCalculo(d.calculo, d.a.p)}, ${unidad(d.a.p)}`],
    r.valores.map((v) => [seguro(nombres.get(v.estacionId)!.nombre), nombres.get(v.estacionId)!.municipio ?? "", v.clave, decimal(v.valor)]),
  );
}

/** Guarda un informe nuevo o, con `id`, cambia uno propio. */
export async function POST(req: NextRequest) {
  const usuarioId = await autor();
  if (!usuarioId) return error("No autorizado.", 403);
  const cuerpo = (await req.json().catch(() => null)) as { id?: unknown; nombre?: unknown; consulta?: unknown } | null;
  const nombre = typeof cuerpo?.nombre === "string" ? cuerpo.nombre.replace(/\s+/g, " ").trim() : "";
  if (!nombre) return error("Escriba un nombre para el informe.", 400);
  if (nombre.length > MAX_NOMBRE) return error(`El nombre admite hasta ${MAX_NOMBRE} letras.`, 400);
  if (typeof cuerpo?.consulta !== "string" || cuerpo.consulta.length > MAX_CONSULTA) return error("El informe no se pudo leer. Recargue la página.", 400);
  // Se guarda la definición ya revisada, no lo que mande el navegador.
  let consulta: string;
  if (esPanel(cuerpo.consulta)) {
    const panel = leerPanel(cuerpo.consulta);
    if (!panel) return error("El informe no se pudo leer. Recargue la página.", 400);
    if (panel.piezas.length === 0) return error("Agregue una gráfica o un texto antes de guardar.", 400);
    consulta = JSON.stringify(panel);
  } else {
    const d = await leerDefinicion(consultaDe(new URLSearchParams(cuerpo.consulta)));
    if (!d) return error("Sin datos registrados.", 400);
    consulta = d.consulta;
  }

  if (typeof cuerpo.id === "string") {
    const { count } = await db.monitoreoInforme.updateMany({ where: { id: cuerpo.id, usuarioId }, data: { nombre, consulta } });
    return count ? NextResponse.json({ id: cuerpo.id }) : error("El informe ya no existe.", 404);
  }
  if ((await db.monitoreoInforme.count({ where: { usuarioId } })) >= MAX_INFORMES) return error(`Tiene ${MAX_INFORMES} informes guardados, que es el máximo. Elimine alguno.`, 400);
  const { id } = await db.monitoreoInforme.create({ data: { usuarioId, nombre, consulta }, select: { id: true } });
  return NextResponse.json({ id });
}

export async function DELETE(req: NextRequest) {
  const usuarioId = await autor();
  if (!usuarioId) return error("No autorizado.", 403);
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const informe = await db.monitoreoInforme.findFirst({ where: { id, usuarioId }, select: { consulta: true } });
  const { count } = await db.monitoreoInforme.deleteMany({ where: { id, usuarioId } });
  if (informe && count) {
    const quedan = await db.monitoreoInforme.findMany({ where: { usuarioId }, select: { consulta: true } });
    const sobran = imagenesSinUso(informe.consulta, quedan.map((x) => x.consulta)).flatMap((n) => rutaImagen(usuarioId, n) ?? []);
    // El informe ya se eliminó: si el almacenamiento falla, solo queda un archivo sin uso.
    await Promise.allSettled(sobran.map((r) => deleteDocumento(r)));
  }
  return count ? NextResponse.json({ ok: true }) : error("El informe ya no existe.", 404);
}
