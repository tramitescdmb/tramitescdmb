import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo, puedeRadicar } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { asignarDigitalizado, descartarDigitalizado, revisarCarpetasDigitalizacion } from "@/lib/digitalizacion";
import { generarClave, prepararEquipo, validarEquipo } from "@/lib/escaneres-red";
import { cifrarSecreto } from "@/lib/cifrado-config";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Acciones de la «Bandeja de digitalización»: asignar, descartar, revisar las carpetas y configurarlas. */
export async function POST(req: NextRequest) {
  let volver = new URL("/correspondencia/digitalizacion", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const administra = puedeAdministrarArchivo(permisos);
  if (!puedeRadicar(permisos) && !administra) {
    await registrarAccesoDenegadoAccion("usar la bandeja de digitalización", "digitalizacion", session, req.headers);
    return salir("error", "No tiene permiso para la bandeja de digitalización.");
  }
  const form = await req.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();
  const accion = texto("accion");
  // La configuración de carpetas vive en Administración › Escáneres.
  if (texto("volver") === "escaneres" || ["crear", "editar", "clave", "alternar", "eliminar"].includes(accion)) volver = new URL("/correspondencia/escaneres", req.url);
  const id = texto("id");
  const { ip, userAgent } = datosPeticion(req.headers);

  try {
    if (accion === "asignar") {
      const r = await asignarDigitalizado(id, texto("numero"), session.userId, { ip, userAgent });
      return r.ok ? salir("ok", `Documento asignado al ${r.tipo === "RADICADO" ? "radicado" : "expediente"} ${r.numero}.`) : salir("error", r.motivo);
    }
    if (accion === "descartar") {
      await descartarDigitalizado(id, session.userId, texto("motivo"), { ip, userAgent });
      return salir("ok", "Documento descartado.");
    }
    if (accion === "revisar") {
      const r = await revisarCarpetasDigitalizacion();
      if (r.archivos === 0 && r.errores === 0) return salir("ok", "Revisión hecha: no hay archivos nuevos en las carpetas.");
      const resumen = `${r.archivos} archivo(s): ${r.asignados} asignado(s) por código, ${r.enBandeja} en la bandeja${r.repetidos ? `, ${r.repetidos} repetido(s)` : ""}${r.errores ? `, ${r.errores} con error` : ""}.`;
      return r.errores ? salir("error", `${resumen} ${r.mensajes.slice(0, 2).join(" · ")}`) : salir("ok", resumen);
    }

    // Configurar las carpetas vigiladas es del administrador del sistema.
    if (!permisos.esAdmin) {
      await registrarAccesoDenegadoAccion("configurar las carpetas de digitalización", "digitalizacion", session, req.headers);
      return salir("error", "Solo el administrador del sistema configura los escáneres.");
    }
    const auditar = (entidadId: string, detalle: string) =>
      registrarAuditoriaDoc({ entidad: "CarpetaDigitalizacion", entidadId, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});
    const datos = async () => {
      const d = validarEquipo({ nombre: texto("nombre"), responsableId: texto("responsableId"), ipEscaner: texto("ipEscaner") });
      const u = await db.usuario.findUnique({ where: { id: d.responsableId }, select: { activo: true } });
      if (!u?.activo) throw new Error("El responsable elegido no está activo.");
      return d;
    };
    if (accion === "crear") {
      const d = await datos();
      const c = await db.carpetaDigitalizacion.create({ data: { ...d, ...(await prepararEquipo(d.nombre)) } });
      await auditar(c.id, `Agregó el escáner «${c.nombre}»: carpeta ${c.ruta}, recurso de red ${c.recurso}, equipos ${c.ipEscaner ?? "de la red local"}`);
      return salir("ok", `Escáner «${c.nombre}» agregado. El servidor crea la carpeta y el acceso de red en menos de un minuto.`);
    }
    if (accion === "editar") {
      const antes = await db.carpetaDigitalizacion.findUnique({ where: { id } });
      if (!antes) return salir("error", "El escáner no existe.");
      const d = await datos();
      // Una carpeta creada antes sin acceso de red lo recibe al editarla.
      const red = antes.recurso ? {} : await prepararEquipo(d.nombre);
      await db.carpetaDigitalizacion.update({ where: { id }, data: { ...d, ...red, estadoRed: "PENDIENTE", ultimoError: null } });
      await auditar(id, `Ajustó el escáner «${d.nombre}»: equipos ${antes.ipEscaner ?? "de la red local"} → ${d.ipEscaner ?? "de la red local"}`);
      return salir("ok", `Escáner «${d.nombre}» actualizado.`);
    }
    if (accion === "clave") {
      const c = await db.carpetaDigitalizacion.findUnique({ where: { id } });
      if (!c?.recurso) return salir("error", "El escáner no tiene acceso de red.");
      await db.carpetaDigitalizacion.update({ where: { id }, data: { claveRedCifrada: cifrarSecreto(generarClave()), estadoRed: "PENDIENTE" } });
      await auditar(id, `Generó una contraseña nueva para el escáner «${c.nombre}» (usuario ${c.usuarioRed})`);
      return salir("ok", `Contraseña nueva para «${c.nombre}». Escríbala también en el escáner.`);
    }
    if (accion === "alternar") {
      const c = await db.carpetaDigitalizacion.findUnique({ where: { id } });
      if (!c) return salir("error", "El escáner no existe.");
      await db.carpetaDigitalizacion.update({ where: { id }, data: { activo: !c.activo, estadoRed: "PENDIENTE" } });
      await auditar(id, `${c.activo ? "Desactivó" : "Activó"} el escáner «${c.nombre}»${c.activo ? " (se retira su acceso de red)" : ""}`);
      return salir("ok", `Escáner «${c.nombre}» ${c.activo ? "desactivado: se retira su acceso de red" : "activado"}.`);
    }
    if (accion === "eliminar") {
      const c = await db.carpetaDigitalizacion.delete({ where: { id } });
      await auditar(id, `Quitó el escáner «${c.nombre}» (${c.ruta}); se retira su acceso de red y los archivos de la carpeta no se tocan`);
      return salir("ok", `Se quitó «${c.nombre}». Los archivos que hubiera en su carpeta se conservan.`);
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
