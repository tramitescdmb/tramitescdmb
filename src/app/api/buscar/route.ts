import { NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { buscarGlobal } from "@/lib/busqueda-global";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 100);
  // Dentro del SGDEA el buscador de la barra superior solo consulta radicados y expedientes de archivo.
  const soloModulos = url.searchParams.get("modulo") === "SGDEA" ? new Set(["SGDEA"]) : undefined;
  const permisos = await obtenerPermisosUsuario(session.userId);
  const grupos = await buscarGlobal(q, permisos, session.userId, soloModulos);
  return NextResponse.json({ grupos });
}
