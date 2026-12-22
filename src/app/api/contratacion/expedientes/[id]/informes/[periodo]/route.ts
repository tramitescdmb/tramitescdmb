import { NextRequest, NextResponse } from "next/server";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import {
  aprobarInforme,
  consultarSecopDelMes,
  devolverInforme,
  enviarInforme,
  ErrorInforme,
  guardarPlanilla,
  marcarPagadaPorTesoreria,
  rechazarInforme,
  revisarInforme,
} from "@/lib/gecon-informe-mes-servidor";

// GECON · Informe del mes (CD-CPS): la planilla y el envío del contratista; la devolución o la revisión del supervisor; la
// aprobación (respaldo: normalmente queda aprobado con su firma del acta) o el rechazo del pago por el Subdirector; la
// consulta de SECOP II al momento (cuenta radicada y pago); y Tesorería marca pagada la cuenta de un contrato sin enlace
// con SECOP II.
// Cada acción verifica en el servidor quién es la persona en el contrato y el estado del informe.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.accion !== "string") return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  try {
    switch (body.accion) {
      case "PLANILLA":
        await guardarPlanilla(id, periodo, { numero: texto(body.numero), fechaPago: texto(body.fechaPago) }, permisos, session.userId);
        break;
      case "ENVIAR":
        await enviarInforme(id, periodo, permisos, session.userId);
        break;
      case "DEVOLVER":
        await devolverInforme(id, periodo, texto(body.motivo), permisos, session.userId);
        break;
      case "REVISAR":
        await revisarInforme(id, periodo, body.planillaVerificada === true, permisos, session.userId);
        break;
      case "APROBAR":
        await aprobarInforme(id, periodo, permisos, session.userId);
        break;
      case "RECHAZAR":
        await rechazarInforme(id, periodo, texto(body.motivo), permisos, session.userId);
        break;
      case "PAGADA":
        await marcarPagadaPorTesoreria(id, periodo, texto(body.referencia), permisos, session.userId);
        break;
      case "SECOP":
        await consultarSecopDelMes(id, periodo, permisos, session.userId);
        break;
      default:
        return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ErrorInforme) return NextResponse.json({ error: err.message }, { status: err.estado });
    console.error("Informe del mes:", err);
    return NextResponse.json({ error: "No se pudo completar la acción." }, { status: 500 });
  }
}
