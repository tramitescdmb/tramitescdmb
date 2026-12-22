import { after, NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { ocrEnCurso, procesarPendientesOcr, validarConfiguracionOcr } from "@/lib/ocr-documentos";

export const runtime = "nodejs";

/** Acciones de la pantalla «Reconocimiento de texto»: procesar ahora, configurar y reintentar los errores. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/reconocimiento-texto", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoAccion("administrar el reconocimiento de texto", "reconocimiento-texto", session, req.headers);
    return salir("error", "Solo el administrador gestiona el reconocimiento de texto.");
  }
  const form = await req.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();
  const accion = texto("accion");

  try {
    if (accion === "procesar") {
      if (ocrEnCurso()) return salir("ok", "Ya hay un procesamiento en curso; los resultados aparecen al recargar la página.");
      after(() =>
        procesarPendientesOcr({ origen: "manual", usuarioId: session.userId, plazoMs: 600_000, limite: 200 }).catch((e) => console.error("Reconocimiento de texto:", e))
      );
      return salir("ok", "Procesamiento iniciado en segundo plano. Recargue la página para ver el avance.");
    }
    if (!permisos.esAdmin) {
      await registrarAccesoDenegadoAccion("configurar el reconocimiento de texto", "reconocimiento-texto", session, req.headers);
      return salir("error", "Solo el administrador del sistema cambia esta configuración.");
    }
    const { ip, userAgent } = datosPeticion(req.headers);
    const auditar = (detalle: string) =>
      registrarAuditoriaDoc({ entidad: "ConfiguracionOcr", entidadId: "singleton", accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});

    if (accion === "configurar") {
      const d = validarConfiguracionOcr({ activo: form.get("activo") === "on", idiomas: texto("idiomas") || "spa", maxPaginas: texto("maxPaginas") || 50 });
      const antes = await db.configuracionOcr.findUnique({ where: { id: "singleton" } });
      await db.configuracionOcr.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...d }, update: d });
      await auditar(
        `Configuró el reconocimiento de texto: ${antes?.activo === false ? "inactivo" : "activo"} → ${d.activo ? "activo" : "inactivo"}, idiomas ${antes?.idiomas ?? "spa"} → ${d.idiomas}, máximo de páginas ${antes?.maxPaginas ?? 50} → ${d.maxPaginas}`
      );
      return salir("ok", "Configuración guardada.");
    }
    if (accion === "reintentar") {
      const estados = texto("incluirSinTexto") === "1" ? ["ERROR", "SIN_TEXTO"] : ["ERROR"];
      const r = await db.reconocimientoTexto.deleteMany({ where: { estado: { in: estados } } });
      await auditar(`Devolvió a la cola ${r.count} documento(s) (${estados.join(" y ")}) del reconocimiento de texto`);
      return salir("ok", r.count ? `${r.count} documento(s) vuelven a la cola; se procesan en la siguiente revisión o con «Procesar ahora».` : "No hay documentos para reintentar.");
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
