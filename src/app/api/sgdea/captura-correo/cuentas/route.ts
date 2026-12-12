import { after, NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { db } from "@/lib/db";
import { registrarEjecucion } from "@/lib/procesos-programados";
import { PROCESO_CAPTURA_CORREO, prepararCuentaCaptura, revisarCuentasCaptura } from "@/lib/captura-correo-cuentas";

export const runtime = "nodejs";
export const maxDuration = 300;

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Acciones de la pantalla «Cuentas de correo gestionadas»: agregar, activar o desactivar, ajustar y revisar. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/cuentas-correo", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoAccion("administrar las cuentas de correo gestionadas", "cuentas-correo", session, req.headers);
    return salir("error", "Solo el administrador de archivo gestiona las cuentas de correo.");
  }
  const { ip, userAgent } = datosPeticion(req.headers);
  const form = await req.formData();
  const accion = String(form.get("accion") ?? "");
  const id = String(form.get("id") ?? "");
  const texto = (k: string) => String(form.get(k) ?? "").trim() || null;
  const marca = (k: string) => String(form.get(k) ?? "") === "on";
  const auditar = (entidadId: string, detalle: string) =>
    registrarAuditoriaDoc({ entidad: "CuentaCorreoCaptura", entidadId, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});

  try {
    if (accion === "crear") {
      const correo = (texto("correo") ?? "").toLowerCase();
      if (!CORREO.test(correo)) return salir("error", "Escriba una dirección de correo válida.");
      if (await db.cuentaCorreoCaptura.findUnique({ where: { correo } })) return salir("error", "Esa cuenta ya está en la lista.");
      const serieId = texto("serieId");
      const subserieId = texto("subserieId");
      if (serieId && !subserieId) return salir("error", "Elija también la subserie: una serie sin subserie deja la clasificación incompleta.");
      const entrada = marca("capturaEntrada");
      const salida = marca("capturaSalida");
      if (!entrada && !salida) return salir("error", "Marque al menos una dirección de captura: entrada o salida.");
      const c = await db.cuentaCorreoCaptura.create({
        data: { correo, nombre: texto("nombre"), capturaEntrada: entrada, capturaSalida: salida, carpetaEntrada: texto("carpetaEntrada") ?? "Radicar recibidos", carpetaSalida: texto("carpetaSalida") ?? "Radicar enviados", dependenciaId: texto("dependenciaId"), serieId, subserieId: serieId ? subserieId : null, creadaPorId: session.userId },
      });
      await auditar(c.id, `Agregó la cuenta de correo gestionada ${correo}`);
      const prep = await prepararCuentaCaptura(c).catch((e) => ({ ok: false, mensaje: e instanceof Error ? e.message : "No se pudo preparar el buzón.", carpetas: [] }));
      return salir(prep.ok ? "ok" : "error", prep.ok ? `Buzón ${correo} conectado. ${prep.mensaje} Los mensajes que se dejen allí se radican solos.` : `Buzón ${correo} agregado, pero no se pudo preparar: ${prep.mensaje}`);
    }
    const cuenta = id ? await db.cuentaCorreoCaptura.findUnique({ where: { id } }) : null;
    if (accion === "revisar-todas" || accion === "revisar") {
      if (accion === "revisar" && !cuenta) return salir("error", "La cuenta no existe.");
      after(() =>
        registrarEjecucion(PROCESO_CAPTURA_CORREO, "manual", session.userId, () => revisarCuentasCaptura(cuenta?.id)).catch((e) => console.error("Captura de correo:", e))
      );
      return salir("ok", "Revisión iniciada. En unos segundos aparece el resultado en la lista.");
    }
    if (!cuenta) return salir("error", "La cuenta no existe.");
    if (accion === "preparar") {
      const prep = await prepararCuentaCaptura(cuenta).catch((e) => ({ ok: false, mensaje: e instanceof Error ? e.message : "No se pudo preparar el buzón.", carpetas: [] }));
      await auditar(id, `Preparó las carpetas de radicación de ${cuenta.correo}`);
      return salir(prep.ok ? "ok" : "error", prep.mensaje);
    }
    if (accion === "alternar") {
      await db.cuentaCorreoCaptura.update({ where: { id }, data: { activa: !cuenta.activa } });
      await auditar(id, `${cuenta.activa ? "Desactivó" : "Activó"} la cuenta de correo gestionada ${cuenta.correo}`);
      return salir("ok", `Cuenta ${cuenta.correo} ${cuenta.activa ? "desactivada" : "activada"}.`);
    }
    if (accion === "guardar") {
      const entrada = marca("capturaEntrada");
      const salida = marca("capturaSalida");
      if (!entrada && !salida) return salir("error", "Marque al menos una dirección de captura: entrada o salida.");
      const serieId = texto("serieId");
      const subserieId = texto("subserieId");
      if (serieId && !subserieId) return salir("error", "Elija también la subserie: una serie sin subserie deja la clasificación incompleta.");
      await db.cuentaCorreoCaptura.update({
        where: { id },
        data: { nombre: texto("nombre"), capturaEntrada: entrada, capturaSalida: salida, carpetaEntrada: texto("carpetaEntrada") ?? "Radicar recibidos", carpetaSalida: texto("carpetaSalida") ?? "Radicar enviados", dependenciaId: texto("dependenciaId"), serieId, subserieId: serieId ? subserieId : null },
      });
      await auditar(id, `Ajustó la cuenta de correo gestionada ${cuenta.correo}`);
      return salir("ok", `Cuenta ${cuenta.correo} actualizada.`);
    }
    if (accion === "eliminar") {
      await db.cuentaCorreoCaptura.delete({ where: { id } });
      await auditar(id, `Quitó la cuenta de correo gestionada ${cuenta.correo} (los radicados ya capturados se conservan)`);
      return salir("ok", `Cuenta ${cuenta.correo} quitada de la lista. Los radicados ya capturados se conservan.`);
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
