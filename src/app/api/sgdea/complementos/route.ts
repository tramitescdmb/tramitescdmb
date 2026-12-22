import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const COMPLEMENTOS: Record<string, { nombre: string; entidad: string }> = {
  ocr: { nombre: "Reconocimiento de texto (OCR)", entidad: "ConfiguracionOcr" },
  preservacion: { nombre: "Conversión a PDF/A", entidad: "ConfiguracionPreservacion" },
  escaneres: { nombre: "Digitalización desde escáneres", entidad: "CarpetaDigitalizacion" },
  interoperabilidad: { nombre: "Interoperabilidad (OAI-PMH y CMIS)", entidad: "ConfiguracionSitio" },
  correo: { nombre: "Radicación por correo electrónico", entidad: "CuentaCorreoCaptura" },
};

/** Activa o desactiva un complemento del SGDEA. Solo el administrador del sistema; queda en la bitácora. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/complementos", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 400));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!permisos.esAdmin) {
    await registrarAccesoDenegadoAccion("activar o desactivar complementos", "complementos", session, req.headers);
    return salir("error", "Solo el administrador del sistema activa o desactiva complementos.");
  }
  const form = await req.formData();
  const clave = String(form.get("clave") ?? "");
  const activo = form.get("activo") === "1";
  const c = COMPLEMENTOS[clave];
  if (!c) return salir("error", "Complemento no reconocido.");
  if (clave === "ocr") await db.configuracionOcr.upsert({ where: { id: "singleton" }, create: { id: "singleton", activo }, update: { activo } });
  else if (clave === "preservacion") await db.configuracionPreservacion.upsert({ where: { id: "singleton" }, create: { id: "singleton", activo }, update: { activo } });
  else if (clave === "interoperabilidad") await db.configuracionSitio.upsert({ where: { id: "singleton" }, create: { id: "singleton", interoperabilidadActiva: activo }, update: { interoperabilidadActiva: activo } });
  else if (clave === "escaneres") await db.carpetaDigitalizacion.updateMany({ data: { activo } });
  else await db.cuentaCorreoCaptura.updateMany({ data: { activa: activo } });
  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({ entidad: c.entidad, entidadId: clave, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle: `${activo ? "Activó" : "Desactivó"} el complemento «${c.nombre}»` }).catch(() => {});
  return salir("ok", `${c.nombre}: ${activo ? "activado" : "desactivado"}.`);
}
