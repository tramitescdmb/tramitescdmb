import { after, NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAccesoDenegadoAccion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { registrarEjecucion } from "@/lib/procesos-programados";
import { hacerCopiaSgdea, PROCESO_RESPALDO_SGDEA, reponerDocumentos, verificarCopia } from "@/lib/sgdea-respaldo";

export const maxDuration = 300;

async function copiar(origen: "programado" | "manual", usuarioId: string | null, ip: string | null, userAgent: string | null) {
  const r = await registrarEjecucion(PROCESO_RESPALDO_SGDEA, origen, usuarioId, () => hacerCopiaSgdea(origen));
  await registrarAuditoriaDoc({
    entidad: "CopiaSgdea",
    entidadId: r.nombre ?? "sin-copia",
    accion: r.ok ? "EXPORTA" : "ERROR_EJECUCION",
    usuarioId,
    ip,
    userAgent,
    detalle: `${origen === "manual" ? "Copia manual" : "Copia programada"} del SGDEA: ${r.mensaje}`.slice(0, 500),
  }).catch(() => {});
  return r;
}

/** Copia programada (temporizador del servidor con CRON_SECRET). */
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const r = await copiar("programado", null, null, null);
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}

/** Botones de la pantalla «Copias de seguridad» del SGDEA: copiar ahora, verificar y reponer documentos. */
export async function POST(req: NextRequest) {
  const volver = new URL("/correspondencia/copias-seguridad", req.url);
  const salir = (tipo: "ok" | "error", mensaje: string) => {
    volver.searchParams.set(tipo, mensaje.slice(0, 600));
    return NextResponse.redirect(volver, { status: 303 });
  };
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    await registrarAccesoDenegadoAccion("administrar las copias de seguridad del SGDEA", "copias", session, req.headers);
    return salir("error", "Solo el administrador de archivo gestiona las copias de seguridad.");
  }
  const { ip, userAgent } = datosPeticion(req.headers);
  const form = await req.formData();
  const accion = String(form.get("accion") ?? "");
  const nombre = String(form.get("copia") ?? "");

  try {
    if (accion === "copiar") {
      // La copia sigue en segundo plano: la pantalla la muestra «en curso» hasta que termina.
      after(() => copiar("manual", session.userId, ip, userAgent).catch((e) => console.error("Copia del SGDEA:", e)));
      return salir("ok", "La copia del SGDEA empezó. Actualice la página en unos momentos para ver el resultado.");
    }
    if (accion === "verificar") {
      const r = await verificarCopia(nombre);
      await registrarAuditoriaDoc({ entidad: "CopiaSgdea", entidadId: nombre, accion: "LEE", usuarioId: session.userId, ip, userAgent, detalle: `Verificación de la copia ${nombre}: ${r.revisados} archivos, ${r.danados.length} alterados, ${r.faltantes.length} faltantes` });
      return r.ok
        ? salir("ok", `Copia ${nombre} verificada: los ${r.revisados} archivos coinciden con su huella SHA-256.`)
        : salir("error", `Copia ${nombre} con problemas: ${r.danados.length} alterado(s) y ${r.faltantes.length} faltante(s). ${[...r.danados, ...r.faltantes].slice(0, 5).join(", ")}`);
    }
    if (accion === "revisar" || accion === "reponer") {
      const aplicar = accion === "reponer";
      const r = await reponerDocumentos(nombre, aplicar);
      if (aplicar && r.repuestos.length) {
        await registrarAuditoriaDoc({ entidad: "CopiaSgdea", entidadId: nombre, accion: "MODIFICA", usuarioId: session.userId, ip, userAgent, detalle: `Repuestos desde la copia ${nombre} ${r.repuestos.length} documento(s) que faltaban en el almacenamiento: ${r.repuestos.slice(0, 10).join(", ")}`.slice(0, 500) });
      }
      const distintos = r.distintos.length ? ` ${r.distintos.length} documento(s) existen con contenido distinto al de la copia (no se tocan): ${r.distintos.slice(0, 5).join(", ")}.` : "";
      if (!r.repuestos.length) return salir("ok", `Revisados ${r.revisados} documentos del SGDEA contra la copia ${nombre}: no falta ninguno.${distintos}`);
      return salir(
        aplicar ? "ok" : "error",
        aplicar
          ? `Repuestos ${r.repuestos.length} documento(s) desde la copia ${nombre}.${distintos}`
          : `Faltan ${r.repuestos.length} documento(s) que sí están en la copia ${nombre}: ${r.repuestos.slice(0, 5).join(", ")}. Use «Reponer los que faltan».${distintos}`
      );
    }
    return salir("error", "Acción no válida.");
  } catch (err) {
    return salir("error", err instanceof Error ? err.message : "No se pudo completar la acción.");
  }
}
