import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { revisarEspacio, validarVolumen } from "@/lib/almacenamiento-espacio";

export const runtime = "nodejs";

/** Revisión programada (temporizador del servidor cada 15 minutos), protegida con CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const r = await revisarEspacio();
  // Corre cada 15 minutos: en el registro de procesos solo quedan las revisiones con avisos o con error.
  if (!r.ok || r.alertas > 0) {
    const inicio = new Date();
    await db.ejecucionProceso
      .create({
        data: {
          proceso: "almacenamiento",
          origen: "programado",
          inicio,
          fin: new Date(),
          ok: r.ok,
          resumen: r.ok ? `${r.alertas} novedad(es) enviadas por correo a ${r.correos} destinatario(s).` : r.motivo ?? "Error",
        },
      })
      .catch(() => {});
  }
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}

/** Acciones de la pantalla «Almacenamiento»: agregar, editar, activar o desactivar y quitar unidades; revisar ahora. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/almacenamiento", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAdministrarArchivo(permisos)) {
    await registrarAccesoDenegadoAccion("administrar el almacenamiento", "almacenamiento", session, req.headers);
    return salir("error", "Solo el administrador consulta el almacenamiento.");
  }
  const form = await req.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();
  const accion = texto("accion");
  const id = texto("id");

  try {
    if (accion === "revisar") {
      const r = await revisarEspacio();
      if (!r.ok) return salir("error", r.motivo ?? "No se pudo completar la revisión.");
      return salir("ok", r.alertas ? `Revisión hecha: ${r.alertas} novedad(es) enviadas por correo.` : "Revisión hecha: sin novedades.");
    }
    // Cambiar rutas y umbrales es del administrador del sistema.
    if (!permisos.esAdmin) {
      await registrarAccesoDenegadoAccion("configurar las unidades de almacenamiento", "almacenamiento", session, req.headers);
      return salir("error", "Solo el administrador del sistema cambia las unidades vigiladas.");
    }
    const { ip, userAgent } = datosPeticion(req.headers);
    const auditar = (entidadId: string, detalle: string) =>
      registrarAuditoriaDoc({ entidad: "VolumenAlmacenamiento", entidadId, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});
    const datos = () =>
      validarVolumen({
        nombre: texto("nombre"),
        ruta: texto("ruta"),
        discoAparte: form.get("discoAparte") === "on",
        umbralAvisoPct: texto("umbralAvisoPct") || 80,
        umbralCriticoPct: texto("umbralCriticoPct") || 90,
        cuotaGb: texto("cuotaGb"),
        medirCarpeta: form.get("medirCarpeta") === "on",
      });

    if (accion === "crear") {
      const d = datos();
      const max = await db.volumenAlmacenamiento.aggregate({ _max: { orden: true } });
      const v = await db.volumenAlmacenamiento.create({ data: { ...d, orden: (max._max.orden ?? 0) + 1 } });
      await auditar(v.id, `Agregó la unidad de almacenamiento «${v.nombre}» (${v.ruta})`);
      return salir("ok", `Agregada «${v.nombre}».`);
    }
    if (accion === "editar") {
      const antes = await db.volumenAlmacenamiento.findUnique({ where: { id } });
      if (!antes) return salir("error", "La unidad no existe.");
      const d = datos();
      // Si cambia la ruta o los umbrales, el aviso vuelve a empezar.
      const reinicia =
        d.ruta !== antes.ruta || d.umbralAvisoPct !== antes.umbralAvisoPct || d.umbralCriticoPct !== antes.umbralCriticoPct || d.cuotaBytes !== antes.cuotaBytes;
      await db.volumenAlmacenamiento.update({
        where: { id },
        data: {
          ...d,
          ...(reinicia ? { ultimoAvisoNivel: null, ultimoAvisoEn: null, ultimoNivel: null, ultimoUsoPct: null } : {}),
          // Otra carpeta: lo medido antes ya no sirve.
          ...(d.ruta !== antes.ruta ? { usoCarpetaBytes: null, usoCarpetaEn: null } : {}),
        },
      });
      const gb = (b: bigint | null) => (b == null ? "sin asignar" : `${(Number(b) / 1024 ** 3).toLocaleString("es-CO", { maximumFractionDigits: 1 })} GB`);
      await auditar(
        id,
        `Ajustó la unidad «${d.nombre}»: ruta ${antes.ruta} → ${d.ruta}, umbrales ${antes.umbralAvisoPct}/${antes.umbralCriticoPct} → ${d.umbralAvisoPct}/${d.umbralCriticoPct} %, capacidad asignada ${gb(antes.cuotaBytes)} → ${gb(d.cuotaBytes)}`
      );
      return salir("ok", `Actualizada «${d.nombre}».`);
    }
    if (accion === "alternar") {
      const v = await db.volumenAlmacenamiento.findUnique({ where: { id } });
      if (!v) return salir("error", "La unidad no existe.");
      await db.volumenAlmacenamiento.update({ where: { id }, data: { activo: !v.activo, ultimoAvisoNivel: null, ultimoAvisoEn: null } });
      await auditar(id, `${v.activo ? "Desactivó" : "Activó"} la vigilancia de «${v.nombre}»`);
      return salir("ok", `«${v.nombre}» ${v.activo ? "desactivada" : "activada"}.`);
    }
    if (accion === "eliminar") {
      const v = await db.volumenAlmacenamiento.delete({ where: { id } });
      await auditar(id, `Quitó la unidad de almacenamiento «${v.nombre}» (${v.ruta})`);
      return salir("ok", `Se quitó «${v.nombre}».`);
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
