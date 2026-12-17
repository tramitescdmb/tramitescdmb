import { NextRequest, NextResponse } from "next/server";
import { filtroNivelAccesoComunicacion } from "@/lib/correspondencia-acceso";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { construirWhereCorrespondenciaRapido, type FiltrosCorrespondencia } from "@/lib/correspondencia-data";
import { resolverPeriodo, type FiltrosPeriodo } from "@/lib/periodo-dashboard";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";

const LIMITE_MAXIMO = 5000;

function celda(valor: string | number | null | undefined): string {
  const texto = valor == null ? "" : String(valor);
  return `"${texto.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) {
    return NextResponse.json({ error: "No tiene acceso a correspondencia." }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const filtros: FiltrosCorrespondencia = {
    q: sp.get("q") ?? undefined,
    tipo: sp.get("tipo") ?? undefined,
    estado: sp.get("estado") ?? undefined,
    dependencia: sp.get("dependencia") ?? undefined,
    serieId: sp.get("serieId") ?? undefined,
    vencimiento: sp.get("vencimiento") ?? undefined,
    despacho: sp.get("despacho") ?? undefined,
    pqrsd: sp.get("pqrsd") ?? undefined,
    asignadas: sp.get("asignadas") ?? undefined,
    pendiente: sp.get("pendiente") ?? undefined,
    usuarioId: sp.get("asignadas") === "mi" ? session.userId : undefined,
  };
  const filtrosPeriodo: FiltrosPeriodo = { desde: sp.get("desde") ?? undefined, hasta: sp.get("hasta") ?? undefined };
  const { rango } = resolverPeriodo(filtrosPeriodo);
  const limiteParam = sp.get("limite");
  const take = limiteParam === "todos" || !limiteParam ? LIMITE_MAXIMO : Math.min(Number(limiteParam) || 50, LIMITE_MAXIMO);

  const where = await construirWhereCorrespondenciaRapido(filtros, rango, filtroNivelAccesoComunicacion(permisos, session.userId));
  const filas = await db.comunicacion.findMany({
    where,
    orderBy: [{ fechaRadicacion: "desc" }, { radicado: "desc" }],
    take,
    include: { dependenciaDestino: { select: { nombre: true } }, dependenciaOrigen: { select: { nombre: true } }, _count: { select: { documentos: true } } },
  });

  const encabezados = [
    "Tipo",
    "Radicado",
    "Año",
    "Fecha de radicación",
    "Fecha de presentación",
    "Estado",
    "Medio",
    "Tercero (remitente/destinatario)",
    "Tipo de ID",
    "Identificación",
    "Asunto",
    "Folios",
    "Dependencia origen",
    "Dependencia destino",
    "Tipo PQRSD",
    "Vencimiento",
    "Documentos",
    "Nivel de acceso",
    "Enlace en la app",
  ];

  const filasCsv = filas.map((c) =>
    [
      c.tipo,
      c.radicado,
      c.anio,
      c.fechaRadicacion.toISOString().slice(0, 10),
      c.fechaPresentacion.toISOString().slice(0, 10),
      c.estado,
      c.medio ?? "",
      c.terceroNombre,
      c.terceroTipoIdentificacion,
      c.terceroIdentificacion,
      c.asunto,
      c.folios,
      c.dependenciaOrigen?.nombre,
      c.dependenciaDestino?.nombre,
      c.tipoPqrsd ?? "",
      c.fechaVencimiento ? c.fechaVencimiento.toISOString().slice(0, 10) : "",
      c._count.documentos,
      c.nivelAcceso,
      `/correspondencia/${c.id}`,
    ]
      .map(celda)
      .join(";")
  );

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "Comunicacion",
    entidadId: "listado",
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Exportó ${filas.length} comunicaciones a CSV`,
  });

  const BOM = String.fromCharCode(0xfeff);
  const csv = BOM + [encabezados.map(celda).join(";"), ...filasCsv].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="correspondencia-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
