import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { conformarTomos } from "@/lib/tomos";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { construirWhereExpedienteDocumentalRapido } from "@/lib/expedientes-documentales";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { ETIQUETA_ORIGEN_EXPEDIENTE } from "@/lib/archivo-central";

const LIMITE_MAXIMO = 5000;

function celda(valor: string | number | null | undefined): string {
  const texto = valor == null ? "" : String(valor);
  return `"${texto.replace(/"/g, '""')}"`;
}

const fecha = (d: Date) => d.toISOString().slice(0, 10);

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) {
    return NextResponse.json({ error: "No tiene acceso a correspondencia." }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() || undefined;
  const estadoRaw = sp.get("estado");
  const estado = estadoRaw === "ABIERTO" || estadoRaw === "CERRADO" ? estadoRaw : undefined;
  const dependenciaId = sp.get("dependenciaId") || undefined;
  const serieId = sp.get("serieId") || undefined;
  const origen = sp.get("origen") || undefined;
  const prestamo = sp.get("prestamo") === "activo" ? "activo" : undefined;

  const where = await construirWhereExpedienteDocumentalRapido({ q, estado, dependenciaId, serieId, origen, prestamo }, permisos);

  const expedientes = await db.expedienteDocumental.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: LIMITE_MAXIMO,
    include: {
      dependencia: { select: { nombre: true } },
      serie: { select: { codigo: true, nombre: true, maxFoliosPorTomo: true } },
      subserie: { select: { codigo: true, nombre: true } },
      _count: { select: { documentos: { where: { retiradoEn: null } } } },
      documentos: { where: { retiradoEn: null }, orderBy: { ordenIndice: "asc" }, select: { id: true, numeroFolios: true } },
    },
  });

  const consultas = await db.auditoriaDoc.groupBy({
    by: ["entidadId"],
    where: { entidad: "ExpedienteDocumental", accion: "LEE", entidadId: { in: expedientes.map((e) => e.id) } },
    _count: { _all: true },
  });
  const consultasPorId = new Map(consultas.map((c) => [c.entidadId, c._count._all]));

  const encabezados = [
    "No.",
    "Dependencia",
    "Serie",
    "Subserie",
    "Expediente",
    "Asunto",
    "Fecha de apertura",
    "Fecha de cierre",
    "Estado",
    "Documentos",
    "Folios",
    "Tomos",
    "Soporte",
    "Frecuencia de consulta",
    "Nivel de acceso",
    "Origen",
  ];

  const filasCsv = expedientes.map((e, i) => {
    const deModulo = e.origen !== "SGDEA";
    const documentos = deModulo ? e.origenDocumentos : e._count.documentos;
    const folios = deModulo ? e.origenDocumentos : e.documentos.reduce((acc, d) => acc + d.numeroFolios, 0);
    const max = e.serie?.maxFoliosPorTomo ?? 0;
    return [
      i + 1,
      e.dependencia.nombre,
      e.serie ? `${e.serie.codigo} — ${e.serie.nombre}` : "Sin clasificar",
      e.subserie ? `${e.subserie.codigo} — ${e.subserie.nombre}` : "",
      e.numero,
      e.asunto,
      fecha(e.fechaApertura),
      e.fechaCierre ? fecha(e.fechaCierre) : "En trámite",
      e.estado === "ABIERTO" ? "Abierto" : "Cerrado",
      documentos,
      folios,
      deModulo ? (max > 0 && folios > max ? Math.ceil(folios / max) : 1) : Math.max(1, conformarTomos(e.documentos, max).tomos.length),
      "Electrónico",
      consultasPorId.get(e.id) ?? 0,
      e.nivelAcceso,
      ETIQUETA_ORIGEN_EXPEDIENTE[e.origen],
    ]
      .map(celda)
      .join(";");
  });

  const { ip, userAgent } = datosPeticion(req.headers);
  await registrarAuditoriaDoc({
    entidad: "ExpedienteDocumental",
    entidadId: "listado",
    accion: "EXPORTA",
    usuarioId: session.userId,
    ip,
    userAgent,
    detalle: `Exportó el FUID de ${expedientes.length} expediente(s) a CSV`,
  });

  const BOM = String.fromCharCode(0xfeff);
  const csv = BOM + [encabezados.map(celda).join(";"), ...filasCsv].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fuid-expedientes-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
