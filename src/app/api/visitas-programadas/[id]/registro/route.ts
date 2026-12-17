import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario, puedeEditarExpediente, puedePlanearVisitas } from "@/lib/permisos";
import { desdeLatLon, esLatLonValido } from "@/lib/coordenadas";
import { puntoEnJurisdiccionCdmb } from "@/lib/jurisdiccion-cdmb-servidor";
import { expedienteEnEjecucion, fechaHoraColombia } from "@/lib/planeador";
import { rangoTexto } from "@/lib/planeador-db";
import { codigoProcedimiento, normalizarNombreTema, pasoDeRegistroVisita } from "@/lib/temas-visita";
import { resolverNotificaciones, sincronizarAvisoVisita } from "@/lib/notificaciones";
import { Prisma } from "@/generated/prisma/client";
import { errorRespuestas, sanearRespuestas, type Respuestas } from "@/lib/formato-visita";
import { estructuraDesdeJson, precargaDeVisita } from "@/lib/formatos-visita-db";
import { accesoCorreccionConcepto } from "@/lib/concepto-visita-db";

const RESULTADOS = ["VIABLE", "REQUIERE_INFORMACION", "NO_VIABLE", "EN_ANALISIS"] as const;

function texto(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });

  const visita = await db.visitaProgramada.findUnique({
    where: { id },
    include: {
      profesional: { select: { nombre: true } },
      expediente: {
        select: {
          id: true,
          estado: true,
          archivado: true,
          pasoActualNumero: true,
          tramiteTipo: { select: { codigo: true } },
          flujo: { select: { pasos: { select: { numero: true, titulo: true, tipoActividad: true } } } },
        },
      },
    },
  });
  if (!visita) return NextResponse.json({ error: "Visita no encontrada." }, { status: 404 });

  const permisos = await obtenerPermisosUsuario(session.userId);
  const elabora =
    session.userId === visita.profesionalId ||
    (await db.participanteVisita.count({ where: { visitaId: id, usuarioId: session.userId, rol: "ELABORA" } })) > 0;
  if (!puedePlanearVisitas(permisos) && !elabora) {
    return NextResponse.json({ error: "Solo quien realiza la visita o quien planea las visitas puede registrarla." }, { status: 403 });
  }
  if (!elabora && !(await puedeEditarExpediente(session.userId, visita.expedienteId))) {
    return NextResponse.json({ error: "Su acceso a este trámite es de solo lectura." }, { status: 403 });
  }
  if (!expedienteEnEjecucion(visita.expediente)) {
    return NextResponse.json({ error: "El trámite ya no está en ejecución." }, { status: 409 });
  }
  if (visita.estado !== "PROGRAMADA") {
    return NextResponse.json({ error: "Esta visita ya fue cerrada." }, { status: 409 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  const lat = Number(body.lat);
  const lon = Number(body.lon);
  if (!esLatLonValido(lat, lon)) return NextResponse.json({ error: "Capture el punto de la visita." }, { status: 400 });
  const precisionM = body.precisionM != null && Number.isFinite(Number(body.precisionM)) ? Number(body.precisionM) : null;
  const capturadoEn = typeof body.capturadoEn === "string" ? new Date(body.capturadoEn) : new Date();

  const fechaReal = typeof body.fechaReal === "string" ? body.fechaReal : "";
  const inicioReal = fechaHoraColombia(fechaReal, typeof body.horaInicioReal === "string" ? body.horaInicioReal : "");
  const finReal = fechaHoraColombia(fechaReal, typeof body.horaFinReal === "string" ? body.horaFinReal : "");
  if (!inicioReal || !finReal) return NextResponse.json({ error: "Indique la fecha y las horas reales de la visita." }, { status: 400 });
  if (finReal <= inicioReal) return NextResponse.json({ error: "La hora de finalización debe ser posterior a la de inicio." }, { status: 400 });
  if (inicioReal.getTime() > Date.now() + 15 * 60 * 1000) {
    return NextResponse.json({ error: "No se puede registrar una visita que aún no ha ocurrido." }, { status: 400 });
  }

  const resultado = RESULTADOS.find((r) => r === body.resultado);
  if (!resultado) return NextResponse.json({ error: "Seleccione el resultado de la visita." }, { status: 400 });

  const codigo = codigoProcedimiento(visita.expediente.tramiteTipo.codigo);
  let formatoVersion: { id: string; numero: number; codigo: string } | null = null;
  let respuestas: Respuestas | null = null;
  if (typeof body.formatoVersionId === "string" && body.formatoVersionId) {
    const v = await db.formatoVisitaVersion.findUnique({
      where: { id: body.formatoVersionId },
      select: { id: true, numero: true, estado: true, estructura: true, formato: { select: { codigo: true, tramites: true, porDefecto: true } } },
    });
    if (!v || v.estado === "BORRADOR" || !(v.formato.tramites.includes(codigo) || v.formato.porDefecto)) {
      return NextResponse.json({ error: "El formato de visita ya no corresponde a este trámite. Recargue la página." }, { status: 409 });
    }
    const estructura = estructuraDesdeJson(v.estructura);
    const precarga = await precargaDeVisita(id);
    respuestas = sanearRespuestas(estructura, body.respuestas, precarga);
    const error = errorRespuestas(estructura, respuestas, precarga);
    if (error) return NextResponse.json({ error }, { status: 400 });
    formatoVersion = { id: v.id, numero: v.numero, codigo: v.formato.codigo };
  }

  const hallazgos = texto(body.hallazgos, 10_000);
  if (!hallazgos && !formatoVersion) return NextResponse.json({ error: "Describa lo observado en la visita." }, { status: 400 });

  const temaIds = Array.isArray(body.temaIds) ? body.temaIds.map(String) : [];
  const temasNuevos = Array.isArray(body.temasNuevos)
    ? [...new Set(body.temasNuevos.map((t) => normalizarNombreTema(String(t))).filter((t) => t.length >= 3 && t.length <= 150))]
    : [];
  if (temaIds.length + temasNuevos.length === 0 && !formatoVersion) {
    return NextResponse.json({ error: "Seleccione al menos un tema de la visita." }, { status: 400 });
  }

  const c = desdeLatLon(lat, lon);
  // Si el trámite aún no llega al paso de «realizar visita», la hoja queda en ese paso y no en el actual.
  const pasoNumero = pasoDeRegistroVisita(visita.expediente.flujo.pasos, visita.expediente.pasoActualNumero);

  const idsNuevos: string[] = [];
  for (const nombre of temasNuevos) {
    const existente = await db.temaVisita.findFirst({ where: { nombre: { equals: nombre, mode: "insensitive" } } });
    if (existente) {
      if (!existente.codigosTramite.includes(codigo) && existente.codigosTramite.length > 0) {
        await db.temaVisita.update({ where: { id: existente.id }, data: { codigosTramite: { push: codigo } } });
      }
      idsNuevos.push(existente.id);
    } else {
      const creado = await db.temaVisita.upsert({
        where: { nombre },
        update: {},
        create: { nombre, codigosTramite: [codigo], creadoPorId: session.userId },
      });
      idsNuevos.push(creado.id);
    }
  }
  const temasValidos = await db.temaVisita.findMany({ where: { id: { in: [...temaIds, ...idsNuevos] } }, select: { id: true, nombre: true } });
  if (temasValidos.length === 0 && !formatoVersion) return NextResponse.json({ error: "Seleccione al menos un tema de la visita." }, { status: 400 });
  const recibe = respuestas && typeof respuestas.recibe_visita === "string" ? respuestas.recibe_visita : null;
  const detalle = formatoVersion ? `formato ${formatoVersion.codigo} v${formatoVersion.numero}` : `temas: ${temasValidos.map((t) => t.nombre).join("; ")}`;

  const registro = await db.$transaction([
    db.visitaTecnica.create({
      data: {
        expedienteId: visita.expedienteId,
        pasoNumero,
        lat: c.lat,
        lon: c.lon,
        planaX: c.planaX,
        planaY: c.planaY,
        cartesianaX: c.cartesianaX,
        cartesianaY: c.cartesianaY,
        cartesianaZ: c.cartesianaZ,
        precisionM,
        capturaManual: body.capturaManual === true,
        fueraJurisdiccion: !puntoEnJurisdiccionCdmb(lat, lon),
        capturadoPorId: session.userId,
        capturadoEn: Number.isNaN(capturadoEn.getTime()) ? new Date() : capturadoEn,
        visitaProgramadaId: id,
        inicioReal,
        finReal,
        atendidoPor: texto(body.atendidoPor, 200) ?? texto(recibe, 200),
        hallazgos,
        recomendaciones: texto(body.recomendaciones, 10_000),
        resultado,
        formatoVersionId: formatoVersion?.id ?? null,
        ...(respuestas ? { respuestas: respuestas as unknown as Prisma.InputJsonValue } : {}),
        temas: { connect: temasValidos.map((t) => ({ id: t.id })) },
      },
    }),
    db.visitaProgramada.update({ where: { id }, data: { estado: "REALIZADA" } }),
    db.expedienteEvento.create({
      data: {
        expedienteId: visita.expedienteId,
        tipo: "VISITA_REGISTRADA",
        pasoNumero,
        descripcion: `${session.nombre} registró la hoja de la visita técnica del ${rangoTexto(inicioReal, finReal)} (${detalle}).`,
        usuarioId: session.userId,
      },
    }),
    db.expediente.update({ where: { id: visita.expedienteId }, data: { fechaUltimoMovimiento: new Date() } }),
  ]).catch((e: unknown) => {
    // Dos registros simultáneos de la misma visita (doble envío, o sin conexión + en línea): solo vale el primero.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return null;
    throw e;
  });
  if (!registro) return NextResponse.json({ error: "Esta visita ya se registró (otra persona o un envío anterior). Recargue la página." }, { status: 409 });
  const [visitaTecnica] = registro;

  await resolverNotificaciones({ clave: `visita:${id}` });
  await sincronizarAvisoVisita(visita.expedienteId);
  return NextResponse.json({ id: visitaTecnica.id, expedienteId: visita.expedienteId });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const acceso = await accesoCorreccionConcepto(id, session.userId, puedePlanearVisitas(permisos));
  if ("error" in acceso) return NextResponse.json({ error: acceso.error }, { status: acceso.status });
  if (!acceso.formatoVersionId) return NextResponse.json({ error: "La visita no se diligenció con un formato." }, { status: 409 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const version = await db.formatoVisitaVersion.findUnique({ where: { id: acceso.formatoVersionId }, select: { estructura: true } });
  const estructura = estructuraDesdeJson(version!.estructura);
  const precarga = await precargaDeVisita(id);
  const respuestas = sanearRespuestas(estructura, body?.respuestas, precarga);
  const error = errorRespuestas(estructura, respuestas, precarga);
  if (error) return NextResponse.json({ error }, { status: 400 });
  const resultado = RESULTADOS.find((r) => r === body?.resultado);
  const recibe = typeof respuestas.recibe_visita === "string" ? respuestas.recibe_visita : null;

  await db.$transaction([
    db.visitaTecnica.update({
      where: { id: acceso.visitaTecnicaId },
      data: {
        respuestas: respuestas as unknown as Prisma.InputJsonValue,
        ...(resultado ? { resultado } : {}),
        ...(recibe ? { atendidoPor: recibe.slice(0, 200) } : {}),
      },
    }),
    db.expedienteEvento.create({
      data: {
        expedienteId: acceso.expedienteId,
        tipo: "VISITA_REGISTRADA",
        pasoNumero: acceso.pasoNumero,
        descripcion: `${session.nombre} corrigió el formato diligenciado de la visita técnica.`,
        usuarioId: session.userId,
      },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
