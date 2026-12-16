import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { registrarAuditoria } from "@/lib/auditoria";
import { errorCargoUnico } from "@/lib/cargos-asignacion";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") {
    return NextResponse.json({ error: "Solo un administrador puede hacer esto." }, { status: 403 });
  }

  const usuario = await db.usuario.findUnique({ where: { id } });
  if (!usuario) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });

  const nuevoEstado = !usuario.activo;
  if (nuevoEstado) {
    const errorDirector = await errorCargoUnico(usuario.denominacionEmpleo, usuario.dependenciaId, usuario.id);
    if (errorDirector) {
      const volver = new URL("/usuarios", req.url);
      volver.searchParams.set("error", errorDirector);
      return NextResponse.redirect(volver, { status: 303 });
    }
  }
  await db.usuario.update({
    where: { id },
    data: { activo: nuevoEstado, estadoCuenta: nuevoEstado ? "HABILITADA" : "DESHABILITADA" },
  });

  await registrarAuditoria({
    tipo: nuevoEstado ? "USUARIO_ACTIVADO" : "USUARIO_DESACTIVADO",
    descripcion: `${session.nombre} ${nuevoEstado ? "activó" : "desactivó"} a "${usuario.nombre}" (${usuario.email}).`,
    usuarioId: session.userId,
  });

  return NextResponse.redirect(new URL("/usuarios", req.url), { status: 303 });
}
