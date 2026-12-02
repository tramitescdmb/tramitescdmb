import { NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { buscarGlobal, type GrupoBusqueda } from "@/lib/busqueda-global";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { MODULOS_DATOS, enmascararDocumento, type ModuloDatos } from "@/lib/asistente/consulta";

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
 * Búsqueda de datos desde el asistente de ayuda. Usa la búsqueda general del SIC, que ya aplica los
 * permisos de cada módulo (solo devuelve lo que la persona puede abrir), oculta los números de
 * documento de los solicitantes salvo los últimos 4 dígitos y deja la consulta en la auditoría.
 */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  if (!permitido(session.userId)) return NextResponse.json({ error: "Demasiadas búsquedas seguidas. Espere un minuto." }, { status: 429 });

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  if (q.length < 3) return NextResponse.json({ grupos: [] });
  const pedidos = (url.searchParams.get("m") ?? "")
    .split(",")
    .filter((m): m is ModuloDatos => (MODULOS_DATOS as string[]).includes(m));

  const permisos = await obtenerPermisosUsuario(session.userId);
  let grupos: GrupoBusqueda[] = await buscarGlobal(q, permisos, session.userId);
  if (pedidos.length) grupos = grupos.filter((g) => (pedidos as string[]).includes(g.modulo));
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
      detalle: `Búsqueda de datos en el asistente de ayuda: «${q}»${pedidos.length ? ` en ${pedidos.join(", ")}` : ""}. ${total} resultado(s)${
        total ? ` en ${grupos.map((g) => g.titulo).join(", ")}` : ""
      }.`,
    });
  } catch (e) {
    console.warn("[asistente] No se pudo registrar la búsqueda en la auditoría:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ grupos });
}
