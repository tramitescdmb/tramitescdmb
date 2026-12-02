import { NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { guardarEntrada, prepararEntrada } from "@/lib/asistente/registro";
import { NOMBRE_MODULO } from "@/lib/asistente/guias";

// Tope por persona para que nadie llene el registro: se lleva en memoria y no se guarda.
const VENTANA_MS = 60_000;
const MAX_POR_VENTANA = 20;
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

/** Registra, sin datos de quien pregunta, una pregunta que el asistente de ayuda no supo responder. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!permitido(session.userId)) return NextResponse.json({ ok: true });

  const datos = await req.json().catch(() => null);
  const entrada = datos && prepararEntrada(datos, Object.keys(NOMBRE_MODULO));
  if (!entrada) return NextResponse.json({ ok: true });
  try {
    await guardarEntrada(entrada);
  } catch (e) {
    console.warn("[asistente] No se pudo guardar la pregunta sin respuesta:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ ok: true });
}
