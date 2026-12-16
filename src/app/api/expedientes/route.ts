import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeConvertirSolicitudVital, puedeEditarTramite } from "@/lib/permisos";
import { puedeVerComunicacion } from "@/lib/correspondencia-acceso";
import { puedeTrasladarATramite } from "@/lib/correspondencia-traslado";
import { datosPeticion } from "@/lib/auditoria-doc";
import { radicarExpediente, type EntradaRadicacion } from "@/lib/radicar-expediente";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as EntradaRadicacion | null;
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  // Trasladar una recibida exige, además del permiso sobre el trámite, poder ver esa comunicación.
  if (body.comunicacionId) {
    const permisos = await obtenerPermisosUsuario(session.userId);
    const id = String(body.comunicacionId);
    if (!puedeAccederCorrespondencia(permisos) || !(await puedeVerComunicacion(permisos, session.userId, id))) {
      return NextResponse.json({ error: "No tiene acceso a la comunicación que se traslada." }, { status: 403 });
    }
  }

  const resultado = await radicarExpediente(body, {
    usuario: { id: session.userId, nombre: session.nombre },
    verificarPermiso: async (tramiteId, origen) => {
      const permisos = await obtenerPermisosUsuario(session.userId);
      if (origen === "vital" && !puedeConvertirSolicitudVital(permisos)) {
        return { ok: false, status: 403, error: "Solo el administrador y el Subdirector(a) de Evaluación y Control Ambiental convierten solicitudes de VITAL en trámite." };
      }
      if (origen === "correspondencia" && !puedeTrasladarATramite(permisos)) {
        return { ok: false, status: 403, error: "Solo el administrador y quien gestiona la correspondencia o el archivo trasladan comunicaciones a un trámite." };
      }
      if (origen === null && !puedeEditarTramite(permisos, tramiteId)) {
        return { ok: false, status: 403, error: "No tiene permiso de edición sobre este trámite." };
      }
      return null;
    },
    peticion: datosPeticion(req.headers),
  });
  if (!resultado.ok) return NextResponse.json({ error: resultado.error }, { status: resultado.status });
  return NextResponse.json({ id: resultado.id, numero: resultado.numero });
}
