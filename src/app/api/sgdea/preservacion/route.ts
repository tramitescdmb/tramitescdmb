import { after, NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { descargarDocumento } from "@/lib/storage";
import { preservacionEnCurso, procesarPendientesPreservacion, validarConfiguracionPreservacion } from "@/lib/preservacion-pdfa";

export const runtime = "nodejs";

/** Descarga de la copia de preservación (PDF/A) de un documento. Solo la administración del archivo. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoAccion("descargar una copia de preservación", "formatos-preservacion", session, req.headers);
    return NextResponse.json({ error: "Sin permiso." }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("copia") ?? "";
  const copia = id ? await db.copiaPreservacion.findUnique({ where: { id } }) : null;
  if (!copia?.storagePath) return NextResponse.json({ error: "No existe la copia." }, { status: 404 });
  let bytes: Buffer;
  try {
    bytes = await descargarDocumento(copia.storagePath);
  } catch {
    return NextResponse.json({ error: "No se encontró el archivo de la copia." }, { status: 404 });
  }
  const original =
    copia.origen === "RADICADO"
      ? await db.comunicacionDocumento.findUnique({ where: { id: copia.documentoId }, select: { nombre: true } })
      : await db.documentoArchivo.findUnique({ where: { id: copia.documentoId }, select: { nombre: true } });
  const base = (original?.nombre ?? "documento").replace(/\.[A-Za-z0-9]{2,5}$/, "").replace(/[^\w.\- ]+/g, "_").slice(0, 100);
  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "CopiaPreservacion",
    entidadId: copia.id,
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Descargó la copia de preservación ${copia.formato ?? ""} del documento ${copia.documentoId} (${copia.origen === "RADICADO" ? "radicado" : "expediente"})`,
  }).catch(() => {});
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${base}-preservacion.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** Acciones de la pantalla «Formatos de preservación»: convertir ahora, configurar y reintentar los errores. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/formatos-preservacion", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoAccion("administrar los formatos de preservación", "formatos-preservacion", session, req.headers);
    return salir("error", "Solo el administrador gestiona los formatos de preservación.");
  }
  const form = await req.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();
  const accion = texto("accion");

  try {
    if (accion === "procesar") {
      if (preservacionEnCurso()) return salir("ok", "Ya hay una conversión en curso; los resultados aparecen al recargar la página.");
      after(() =>
        procesarPendientesPreservacion({ origen: "manual", usuarioId: session.userId, plazoMs: 600_000, limite: 200 }).catch((e) => console.error("Conversión a PDF/A:", e))
      );
      return salir("ok", "Conversión iniciada en segundo plano. Recargue la página para ver el avance.");
    }
    if (!permisos.esAdmin) {
      await registrarAccesoDenegadoAccion("configurar los formatos de preservación", "formatos-preservacion", session, req.headers);
      return salir("error", "Solo el administrador del sistema cambia esta configuración.");
    }
    const { ip, userAgent } = datosPeticion(req.headers);
    const auditar = (detalle: string) =>
      registrarAuditoriaDoc({ entidad: "ConfiguracionPreservacion", entidadId: "singleton", accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});

    if (accion === "configurar") {
      const d = validarConfiguracionPreservacion({
        activo: form.get("activo") === "on",
        formato: texto("formato") || "PDFA_2B",
        imagenes: form.get("imagenes") === "on",
        ofimatica: form.get("ofimatica") === "on",
        maxMb: texto("maxMb") || 25,
      });
      const antes = await db.configuracionPreservacion.findUnique({ where: { id: "singleton" } });
      await db.configuracionPreservacion.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...d }, update: d });
      await auditar(
        `Configuró los formatos de preservación: ${antes?.activo === false ? "inactivo" : "activo"} → ${d.activo ? "activo" : "inactivo"}, formato ${antes?.formato ?? "PDFA_2B"} → ${d.formato}, imágenes ${d.imagenes ? "sí" : "no"}, ofimática ${d.ofimatica ? "sí" : "no"}, máximo ${antes?.maxMb ?? 25} → ${d.maxMb} MB`
      );
      return salir("ok", "Configuración guardada.");
    }
    if (accion === "reintentar") {
      const estados = texto("incluirSinConversion") === "1" ? ["ERROR", "SIN_CONVERSION"] : ["ERROR"];
      const r = await db.copiaPreservacion.deleteMany({ where: { estado: { in: estados } } });
      await auditar(`Devolvió a la cola ${r.count} documento(s) (${estados.join(" y ")}) de la conversión a PDF/A`);
      return salir("ok", r.count ? `${r.count} documento(s) vuelven a la cola; se procesan en la siguiente revisión o con «Convertir ahora».` : "No hay documentos para reintentar.");
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
