import { NextRequest, NextResponse } from "next/server";
import { obtenerPermisosUsuario, puedeAccederContratacion, verificarSesion as getSession } from "@/lib/permisos";
import { buscarInstituciones, buscarProgramas } from "@/lib/catalogo-educacion";
import { NIVELES_FORMAL, type NivelFormal } from "@/lib/gecon-registros-hv";

/**
 * Buscador del catálogo de educación del MEN para la educación formal del oferente: colegios (bachiller) o instituciones
 * de educación superior por nivel, y los programas de una institución.
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeAccederContratacion(await obtenerPermisosUsuario(session.userId))) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  const p = req.nextUrl.searchParams;
  const nivel = String(p.get("nivel") ?? "") as NivelFormal;
  if (!NIVELES_FORMAL.includes(nivel)) return NextResponse.json({ opciones: [] });
  const q = String(p.get("q") ?? "").slice(0, 80);
  const opciones = p.get("tipo") === "programa" ? buscarProgramas(nivel, String(p.get("institucion") ?? "").slice(0, 20), q) : q.trim().length >= 3 ? buscarInstituciones(nivel, q) : [];
  return NextResponse.json({ opciones }, { headers: { "Cache-Control": "private, max-age=300" } });
}
