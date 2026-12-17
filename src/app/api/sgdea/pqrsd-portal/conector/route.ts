import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeAdministrarArchivo } from "@/lib/permisos";
import { datosPeticion, registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { registrarEjecucion } from "@/lib/procesos-programados";
import { cerrarSegunPortal, importarFilas, PROCESO_PQRSD_PORTAL, radicadosPorNumeroPortal, type FilaPortal } from "@/lib/pqrsd-portal";
import { diasConector, dominioEntidad, filaDesdePortal, MAX_SOLICITUDES_POR_ENVIO, origenConectorPermitido, programaConector } from "@/lib/pqrsd-portal-conector";

export const runtime = "nodejs";
export const maxDuration = 300;

function hostDe(req: NextRequest): string {
  return req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
}

function cors(req: NextRequest, res: NextResponse): NextResponse {
  const origen = req.headers.get("origin");
  if (origen && origenConectorPermitido(origen, hostDe(req))) {
    res.headers.set("Access-Control-Allow-Origin", origen);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type");
    res.headers.set("Access-Control-Max-Age", "600");
    res.headers.set("Vary", "Origin");
  }
  return res;
}

/** Programa del conector (lo carga el marcador desde la página del portal). No contiene datos ni claves. */
export async function GET(req: NextRequest) {
  const js = programaConector(`https://${hostDe(req)}`, diasConector(req.nextUrl.searchParams.get("dias")));
  return new NextResponse(js, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function OPTIONS(req: NextRequest) {
  return cors(req, new NextResponse(null, { status: 204 }));
}

/**
 * accion=pendientes: de los números del portal recibidos, cuáles no están radicados.
 * accion=radicar: radica las solicitudes recibidas (lista + ficha del portal) con su adjunto.
 * Exige la sesión del SGDEA de quien envía y que el envío venga del dominio de la entidad.
 */
export async function POST(req: NextRequest) {
  const responder = (cuerpo: unknown, status = 200) => cors(req, NextResponse.json(cuerpo, { status }));
  const origen = req.headers.get("origin");
  if (origen && !origenConectorPermitido(origen, hostDe(req)) && new URL(origen).host !== hostDe(req)) {
    return responder({ error: "Origen no permitido." }, 403);
  }
  const session = await getSession();
  if (!session) return responder({ error: "No autenticado." }, 401);
  if (!puedeAdministrarArchivo(await obtenerPermisosUsuario(session.userId))) {
    return responder({ error: "Su usuario del SGDEA no puede radicar PQRSD del portal." }, 403);
  }
  const body = (await req.json().catch(() => null)) as { accion?: string; numeros?: unknown; cerradas?: unknown; solicitudes?: unknown } | null;
  if (!body) return responder({ error: "Solicitud no válida." }, 400);

  if (body.accion === "pendientes") {
    const numeros = Array.isArray(body.numeros) ? body.numeros.filter((n): n is string => typeof n === "string" && n.length <= 60).slice(0, 5000) : [];
    const previos = await radicadosPorNumeroPortal(numeros);
    // Las que el portal ya cerró quedan respondidas también en el SGDEA.
    const cerradas = Array.isArray(body.cerradas) ? body.cerradas.filter((n): n is string => typeof n === "string" && previos.has(n)) : [];
    const cambiadas = cerradas.length ? await cerrarSegunPortal(cerradas) : [];
    if (cambiadas.length) {
      const { ip, userAgent } = datosPeticion(req.headers);
      for (const c of cambiadas) {
        await registrarAuditoriaDoc({
          entidad: "Comunicacion",
          entidadId: c.id,
          accion: "MODIFICA",
          usuarioId: session.userId,
          ip,
          userAgent,
          detalle: `Radicado ${c.radicado} marcado como respondido: la solicitud ${c.numero} figura cerrada en el portal web.`,
        }).catch((e) => console.error("auditoría de cierre falló:", e));
      }
    }
    return responder({ nuevas: numeros.filter((n) => !previos.has(n)), cerradas: cambiadas.length });
  }

  if (body.accion !== "radicar" || !Array.isArray(body.solicitudes)) return responder({ error: "Acción no reconocida." }, 400);
  const filas: FilaPortal[] = [];
  for (const s of body.solicitudes.slice(0, MAX_SOLICITUDES_POR_ENVIO)) {
    if (!s || typeof s !== "object") continue;
    const { lista, ficha } = s as { lista?: Record<string, unknown>; ficha?: Record<string, unknown> | null };
    const fila = filaDesdePortal({ ...(lista ?? {}), ...(ficha ?? {}) });
    if (fila) filas.push(fila);
  }
  if (filas.length === 0) return responder({ error: "No llegaron solicitudes con número del portal." }, 400);

  // El portal sirve los adjuntos también desde el dominio propio de la entidad (rutas /sites/…).
  const dominio = dominioEntidad(hostDe(req));
  const resultado = await registrarEjecucion(PROCESO_PQRSD_PORTAL, "manual", session.userId, () =>
    importarFilas(filas, {
      usuarioId: session.userId,
      // Todas las solicitudes del portal quedan radicadas, para que las cifras cuadren con el portal.
      incluirCerradas: true,
      incluirNoPqrsd: true,
      avisarPeticionario: true,
      dominiosAdjuntos: dominio ? [dominio] : [],
    })
  );
  const { ip, userAgent } = datosPeticion(req.headers);
  for (const f of resultado.filas) {
    if (f.estado !== "RADICADA" || !f.comunicacionId) continue;
    await registrarAuditoriaDoc({
      entidad: "Comunicacion",
      entidadId: f.comunicacionId,
      accion: "CREA",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `Radicó ${f.radicado} desde la solicitud ${f.numero} del portal web (envío desde el administrador del portal)`,
    });
  }
  return responder(resultado);
}
