import { NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { buscarGlobal, type GrupoBusqueda } from "@/lib/busqueda-global";
import { buscarEnGecon } from "@/lib/contratacion-busqueda";
import { buscarEstacionesRed } from "@/lib/red-monitoreo-busqueda";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { DATOS_DE_MODULO, MODULOS_DATOS, enmascararDocumento, type ModuloDatos } from "@/lib/asistente/consulta";
import { NOMBRE_MODULO, type ModuloAyuda } from "@/lib/asistente/guias";

// Tope por persona (en memoria, no se guarda): evita barridos masivos de datos desde el chat.
const VENTANA_MS = 60_000;
const MAX_POR_VENTANA = 30;
const recientes = new Map<string, number[]>();
function permitido(clave: string): boolean {
  const ahora = Date.now();
  const marcas = (recientes.get(clave) ?? []).filter((t) => ahora - t < VENTANA_MS);
  if (marcas.length >= MAX_POR_VENTANA) return false;
  marcas.push(ahora);
  recientes.set(clave, marcas);
  if (recientes.size > 5000) recientes.clear();
  return true;
}

/**
 * Búsqueda de datos desde el asistente de ayuda. Busca solo en el módulo donde está la persona
 * (parámetro ctx) y usa la búsqueda general del SIC, que ya aplica los permisos de cada módulo (solo
 * devuelve lo que la persona puede abrir). Oculta los números de documento de los solicitantes salvo
 * los últimos 4 dígitos y deja la consulta en la auditoría.
 */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  if (!permitido(session.userId)) return NextResponse.json({ error: "Demasiadas búsquedas seguidas. Espere un minuto." }, { status: 429 });

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  if (q.length < 3) return NextResponse.json({ grupos: [] });
  const ctxPedido = url.searchParams.get("ctx") ?? "";
  const ctx: ModuloAyuda = Object.hasOwn(NOMBRE_MODULO, ctxPedido) ? (ctxPedido as ModuloAyuda) : "GENERAL";
  const delModulo = DATOS_DE_MODULO[ctx];
  if (delModulo.length === 0) return NextResponse.json({ grupos: [] });
  // Dentro del módulo, la persona puede acotar más («contratistas» en GECON); nunca salir de él.
  const pedidos = (url.searchParams.get("m") ?? "")
    .split(",")
    .filter((m): m is ModuloDatos => (MODULOS_DATOS as string[]).includes(m) && delModulo.includes(m as ModuloDatos));
  const buscados = new Set<string>(pedidos.length ? pedidos : delModulo);

  const permisos = await obtenerPermisosUsuario(session.userId);
  // GECON y la Red de monitoreo son aparte: sus datos se buscan con su propia función y solo desde dentro del módulo.
  let grupos: GrupoBusqueda[] =
    ctx === "GECON" ? await buscarEnGecon(q, permisos, buscados) : ctx === "RED_MONITOREO" ? await buscarEstacionesRed(q, permisos) : await buscarGlobal(q, permisos, session.userId, buscados);
  grupos = grupos.filter((g) => buscados.has(g.modulo));
  grupos = grupos.map((g) =>
    g.modulo === "SOLICITANTES" || g.modulo === "CONTRATISTAS" ? { ...g, resultados: g.resultados.map((r) => ({ ...r, detalle: r.detalle ? enmascararDocumento(r.detalle) : r.detalle })) } : g
  );

  const total = grupos.reduce((s, g) => s + g.resultados.length, 0);
  try {
    await registrarAuditoriaDoc({
      entidad: "BusquedaAsistente",
      entidadId: "asistente",
      accion: "LEE",
      usuarioId: session.userId,
      ...datosPeticion(req.headers),
      detalle: `Búsqueda de datos en el asistente de ayuda (${NOMBRE_MODULO[ctx]}): «${q}» en ${[...buscados].join(", ")}. ${total} resultado(s)${
        total ? ` en ${grupos.map((g) => g.titulo).join(", ")}` : ""
      }.`,
    });
  } catch (e) {
    console.warn("[asistente] No se pudo registrar la búsqueda en la auditoría:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ grupos });
}
