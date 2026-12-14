import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeGestionarArchivo, puedeGestionarExpedienteDeDependencia } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { armarArmario, buscarExpedientesParaUbicar, crearExpedienteFisico, crearLugaresEnLote, darDeBajaFisico, darDeBajaUnidad, quitarDeLugar, ubicarExpedientes } from "@/lib/archivo-fisico";
import { crearUbicacion, ETIQUETA_UBICACION } from "@/lib/ubicaciones-archivo";

export const runtime = "nodejs";

const BASE = "/correspondencia/archivo-fisico";

/** Solo se vuelve a pantallas del archivo físico: nunca a una dirección que llegue en el formulario sin revisar. */
function destino(valor: string): string {
  const permitido = valor.startsWith(BASE) || /^\/correspondencia\/expedientes\/[A-Za-z0-9_-]+(\?|#|$)/.test(valor);
  return permitido && !valor.includes("//") && !valor.includes("\\") ? valor : BASE;
}

/** Búsqueda de expedientes para ponerlos en una caja. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) return NextResponse.json({ error: "Sin acceso." }, { status: 403 });
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const sinLugar = req.nextUrl.searchParams.get("sinLugar") === "1";
  const filas = await buscarExpedientesParaUbicar(q, sinLugar);
  return NextResponse.json({
    expedientes: filas.map((e) => ({ id: e.id, numero: e.numero, asunto: e.asunto.slice(0, 120), estado: e.estado, fisico: e.origenFisico, serie: e.serie?.codigo ?? null, lugar: e.ubicacion?.ruta ?? null })),
  });
}

/** Acciones del archivo físico: crear lugares, ubicar expedientes, abrir expedientes físicos, digitalizar y dar de baja. */
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const texto = (k: string) => String(form.get(k) ?? "").trim();
  const volver = new URL(destino(texto("volver")), req.url);
  const salir = (tipo: "ok" | "error", mensaje: string, hacia?: string) => {
    const url = hacia ? new URL(hacia, req.url) : volver;
    url.searchParams.delete("ok");
    url.searchParams.delete("error");
    url.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(url, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const { ip, userAgent } = datosPeticion(req.headers);
  const accion = texto("accion");
  const auditar = (entidad: string, entidadId: string, detalle: string) =>
    registrarAuditoriaDoc({ entidad, entidadId, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle }).catch(() => {});

  try {
    if (accion === "crear-expediente") {
      const dependenciaId = texto("dependenciaId");
      if (!dependenciaId) return salir("error", "Indique la dependencia dueña del expediente.");
      if (!puedeGestionarExpedienteDeDependencia(permisos, dependenciaId)) {
        await registrarAccesoDenegadoAccion("abrir un expediente físico", dependenciaId, session, req.headers);
        return salir("error", "No tiene permiso para abrir un expediente de esa dependencia.");
      }
      const e = await crearExpedienteFisico({
        asunto: texto("asunto"),
        descripcion: texto("descripcion"),
        dependenciaId,
        serieId: texto("serieId"),
        subserieId: texto("subserieId"),
        numeroPropio: texto("numeroPropio"),
        fechaApertura: texto("fechaApertura"),
        ubicacionId: texto("ubicacionId"),
        ubicacionDetalle: texto("ubicacionDetalle"),
        folios: Number(texto("folios")) || null,
        soporte: texto("soporte"),
        creadoPorId: session.userId,
      });
      await auditar("ExpedienteDocumental", e.id, `Abrió el expediente físico ${e.numero}`);
      const hacia = texto("ubicacionId") ? `${BASE}/lugar/${texto("ubicacionId")}` : `${BASE}/expedientes`;
      return salir("ok", `Expediente físico ${e.numero} abierto${texto("ubicacionId") ? " y guardado en la caja" : ""}.`, hacia);
    }

    // El resto es trabajo del archivo: ubicar, crear lugares, digitalizar.
    if (!puedeGestionarArchivo(permisos)) {
      await registrarAccesoDenegadoAccion("gestionar el archivo físico", accion || "archivo-fisico", session, req.headers);
      return salir("error", "Solo quien gestiona el archivo puede hacer esto.");
    }

    if (accion === "agregar-lugares") {
      const nombre = texto("nombre");
      const cantidad = Number(texto("cantidad")) || 1;
      if (nombre && cantidad <= 1) {
        const u = await crearUbicacion({ tipo: texto("tipo"), nombre, codigo: texto("prefijo"), parentId: texto("parentId") || null });
        await auditar("UbicacionArchivo", u.id, `Creó el lugar de archivo «${u.ruta}»`);
        return salir("ok", `Se creó ${u.ruta}.`);
      }
      const creados = await crearLugaresEnLote(texto("parentId") || null, texto("tipo"), cantidad, texto("prefijo"));
      await auditar("UbicacionArchivo", creados[0]!.id, `Creó ${creados.length} lugar(es) de archivo: ${creados.map((c) => c.ruta).slice(0, 5).join(", ")}${creados.length > 5 ? "…" : ""}`);
      return salir("ok", creados.length === 1 ? `Se creó ${creados[0]!.ruta}.` : `Se crearon ${creados.length} lugares (${creados[0]!.nombre} a ${creados[creados.length - 1]!.nombre}).`);
    }
    if (accion === "lote") {
      const creados = await crearLugaresEnLote(texto("parentId") || null, texto("tipo"), Number(texto("cantidad")) || 1, texto("prefijo"));
      await auditar("UbicacionArchivo", creados[0]!.id, `Creó ${creados.length} lugar(es) de archivo: ${creados.map((c) => c.ruta).slice(0, 5).join(", ")}${creados.length > 5 ? "…" : ""}`);
      const etiqueta = ETIQUETA_UBICACION[creados[0]!.tipo].toLowerCase();
      return salir("ok", creados.length === 1 ? `Se creó ${creados[0]!.ruta}.` : `Se crearon ${creados.length} ${etiqueta}s (${creados[0]!.nombre} a ${creados[creados.length - 1]!.nombre}).`);
    }
    if (accion === "armar-armario") {
      const r = await armarArmario(texto("parentId"), Number(texto("estantes")), Number(texto("cajas")));
      await auditar("UbicacionArchivo", texto("parentId"), `Armó el armario con ${r.estantes} estante(s) y ${r.cajas} caja(s)`);
      return salir("ok", `Armario armado: ${r.estantes} estante(s)${r.cajas ? ` y ${r.cajas} caja(s)` : ""}.`);
    }
    if (accion === "ubicar") {
      const ids = form.getAll("expedienteId").map(String);
      const r = await ubicarExpedientes(texto("ubicacionId"), ids, texto("detalle") || null);
      for (const numero of r.ubicados) await auditar("UbicacionArchivo", texto("ubicacionId"), `Ubicó el expediente ${numero} en «${r.lugar}»`);
      const aviso = r.omitidos.length ? ` No se ubicaron: ${r.omitidos.map((o) => `${o.numero} (${o.motivo})`).join("; ")}.` : "";
      if (r.ubicados.length === 0) return salir("error", `No se ubicó ningún expediente.${aviso}`);
      return salir("ok", `${r.ubicados.length === 1 ? `Expediente ${r.ubicados[0]} guardado` : `${r.ubicados.length} expedientes guardados`} en ${r.lugar}.${aviso}`);
    }
    if (accion === "quitar") {
      const numero = await quitarDeLugar(texto("expedienteId"));
      await auditar("ExpedienteDocumental", texto("expedienteId"), `Sacó el expediente ${numero} de su lugar en el armario`);
      return salir("ok", `El expediente ${numero} salió de la caja.`);
    }
    if (accion === "baja-fisico") {
      if (texto("confirmo") !== "1") return salir("error", "Marque la casilla para confirmar que el expediente quedó digitalizado.");
      const r = await darDeBajaFisico(texto("expedienteId"), session.userId);
      await auditar("ExpedienteDocumental", texto("expedienteId"), `Dio de baja la parte física de ${r.numero} tras su digitalización (estaba en: ${r.lugar})`);
      return salir("ok", `Expediente ${r.numero} digitalizado: su parte física quedó dada de baja.`);
    }
    if (accion === "baja-unidad") {
      const ruta = await darDeBajaUnidad(texto("id"));
      await auditar("UbicacionArchivo", texto("id"), `Dio de baja la unidad de archivo «${ruta}»`);
      const padre = texto("padreId");
      return salir("ok", `«${ruta}» se dio de baja: ya no se ve en el armario.`, padre ? `${BASE}/lugar/${padre}` : BASE);
    }
    return salir("error", "Acción no reconocida.");
  } catch (e) {
    return salir("error", e instanceof Error ? e.message : "No se pudo completar la acción.");
  }
}
