import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeGestionarExpedienteDeDependencia } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { agregarDocumentoFisico, guardarUbicacionExpediente, retirarDocumentoFisico } from "@/lib/documentos-fisicos";

export const runtime = "nodejs";

/** Parte física de un expediente híbrido: dónde está, qué documentos físicos referencia y su copia digitalizada. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const volver = new URL(`/correspondencia/expedientes/${id}`, req.url);
  volver.hash = "fisicos";
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    volver.searchParams.set("pestana", "fisicos");
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const expediente = await db.expedienteDocumental.findUnique({ where: { id }, select: { numero: true, dependenciaId: true } });
  if (!expediente) return salir("error", "El expediente no existe.");
  if (!puedeGestionarExpedienteDeDependencia(await obtenerPermisosUsuario(session.userId), expediente.dependenciaId)) {
    await registrarAccesoDenegadoAccion("modificar la parte física del expediente", id, session, req.headers);
    return salir("error", "No tiene permiso para modificar este expediente.");
  }
  const { ip, userAgent } = datosPeticion(req.headers);
  const form = await req.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();
  const accion = texto("accion");
  const auditar = (detalle: string) =>
    registrarAuditoriaDoc({ entidad: "ExpedienteDocumental", entidadId: id, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});

  try {
    if (accion === "ubicacion") {
      const ruta = await guardarUbicacionExpediente(id, texto("ubicacionId") || null, texto("ubicacionDetalle") || null);
      await auditar(ruta ? `Ubicó la parte física de ${expediente.numero} en «${ruta}»` : `Quitó la ubicación física de ${expediente.numero}`);
      return salir("ok", ruta ? `Ubicación guardada: ${ruta}.` : "Se quitó la ubicación física.");
    }
    if (accion === "agregar") {
      const d = await agregarDocumentoFisico(
        id,
        {
          titulo: texto("titulo"),
          descripcion: texto("descripcion"),
          soporte: texto("soporte"),
          numeroFolios: Number(texto("numeroFolios")),
          fechaDocumento: texto("fechaDocumento") || null,
          ubicacionId: texto("ubicacionId") || null,
          ubicacionDetalle: texto("ubicacionDetalle") || null,
          digitalizadoId: texto("digitalizadoId") || null,
        },
        session.userId
      );
      await auditar(`Referenció el documento físico «${d.titulo}» (${d.numeroFolios} folio(s)) en ${expediente.numero}`);
      return salir("ok", `Documento físico «${d.titulo}» agregado al índice.`);
    }
    if (accion === "retirar") {
      const titulo = await retirarDocumentoFisico(id, texto("documentoId"), texto("motivo"), session.userId);
      await auditar(`Retiró del índice el documento físico «${titulo}» de ${expediente.numero}: ${texto("motivo")}`);
      return salir("ok", `Documento físico «${titulo}» retirado del índice.`);
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
