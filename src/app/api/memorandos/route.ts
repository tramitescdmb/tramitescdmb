import { NextRequest, NextResponse } from "next/server";
import { rutasDeCarpetaNueva } from "@/lib/rutas-adjuntos";
import { MENSAJE_RUTA_AJENA } from "@/lib/storage";
import { db } from "@/lib/db";
import { verificarSesion as getSession, obtenerPermisosUsuario } from "@/lib/permisos";
import { memorandoPendienteDe, contextoMemorandos, oficinaOrigenMemorando, puedeRecibirMemorando, idsConPermisoMemorandos, PERMISO_RECIBIR_MEMORANDOS, destinatariosMasivos, TEXTO_QUIEN_RECIBE, PLAZOS_RESPUESTA_MEMORANDO, TEXTO_QUIEN_ENVIA } from "@/lib/memorandos";
import { CIUDAD_MEMORANDO, GRUPOS_MASIVOS_MEMORANDO, esGrupoMasivo, siglaDependencia, type PersonaMemorando, type ResponsableMemorando } from "@/lib/memorandos-formato";
import { cargoDelFirmante } from "@/lib/jerarquia-firma";
import { sumarDiasHabiles } from "@/lib/dias-habiles";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { radicarInterna, type EntradaDocumento } from "@/lib/correspondencia";
import { validarLoteDocumentosSGDEA } from "@/lib/uploads-sgdea";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { asignarFirmantes } from "@/lib/solicitudes-firma";
import { liberarMemorandoSiFirmado } from "@/lib/memorandos-envio";
import { borradorParaRevisar, oficinaParaBorradores } from "@/lib/memorandos-borradores";

const SELECT_PERSONA = {
  id: true,
  nombre: true,
  activo: true,
  dependenciaId: true,
  denominacionEmpleo: true,
  denominacionComplemento: true,
  denominacionEncargo: true,
  sexo: true,
  rolesContratacion: true,
} as const;

type FilaPersona = { nombre: string; denominacionEmpleo: string | null; denominacionComplemento: string | null; denominacionEncargo: boolean; sexo: string | null; rolesContratacion: string[] };

function persona(u: FilaPersona): PersonaMemorando {
  return { nombre: u.nombre, cargo: cargoDelFirmante(u, "SGDEA") };
}

/** Firma y envía un memorando (radicado + firma electrónica + número de la oficina, en una sola transacción). */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  const propio = await contextoMemorandos(session.userId, permisos);
  if (!propio.firmante) return NextResponse.json({ error: TEXTO_QUIEN_ENVIA }, { status: 403 });
  const respondeAId = body.respondeAId ? String(body.respondeAId) : null;
  if (respondeAId && !(await memorandoPendienteDe(respondeAId, propio))) {
    return NextResponse.json({ error: "El memorando que intenta responder ya fue respondido o no está dirigido a su oficina." }, { status: 400 });
  }

  // Firmar y enviar el borrador que proyectó otra persona de la oficina: sale desde la oficina del borrador.
  const borradorId = body.borradorId ? String(body.borradorId) : null;
  const borrador = borradorId ? await borradorParaRevisar(borradorId, propio) : null;
  if (borradorId && !borrador) return NextResponse.json({ error: "El borrador ya no está en revisión o no es de su oficina." }, { status: 409 });
  if (borrador) body.dependenciaOrigenId = borrador.dependenciaOrigenId;

  const asunto = String(body.asunto ?? "").trim();
  const contenido = String(body.contenido ?? "").trim();
  const folios = Math.max(1, Math.floor(Number(body.folios) || 1));
  const oficina = oficinaOrigenMemorando(propio, body.dependenciaOrigenId ? String(body.dependenciaOrigenId) : null);
  if ("error" in oficina) return NextResponse.json({ error: oficina.error }, { status: 403 });
  const dependenciaOrigenId = oficina.id;
  // Destino: una persona (PARA) o un grupo masivo (planta, contratistas o todos). El masivo llega como
  // notificación en la plataforma, sin correo, y no admite plazo de respuesta.
  const grupo = body.destinoMasivo ? String(body.destinoMasivo) : "";
  if (grupo && !esGrupoMasivo(grupo)) return NextResponse.json({ error: "Destino masivo no válido." }, { status: 400 });
  const masivo = esGrupoMasivo(grupo) ? grupo : null;
  const dependenciaDestinoId = masivo ? null : String(body.dependenciaDestinoId ?? "");
  const usuarioDestinoId = masivo ? "" : body.usuarioDestinoId ? String(body.usuarioDestinoId) : "";

  if (!asunto) return NextResponse.json({ error: "El asunto es obligatorio." }, { status: 400 });
  if (!contenido) return NextResponse.json({ error: "El cuerpo del memorando es obligatorio (se firma junto con el radicado)." }, { status: 400 });
  if (masivo && respondeAId) return NextResponse.json({ error: "La respuesta a un memorando no puede enviarse en masivo." }, { status: 400 });
  if (masivo && Number(body.plazoRespuestaDias) > 0) {
    return NextResponse.json({ error: "Un memorando masivo es informativo: no puede pedir respuesta con plazo." }, { status: 400 });
  }
  if (!masivo) {
    if (!dependenciaDestinoId) return NextResponse.json({ error: "Indique la dependencia de destino." }, { status: 400 });
    if (dependenciaOrigenId === dependenciaDestinoId) return NextResponse.json({ error: "La dependencia de destino no puede ser la suya." }, { status: 400 });
    if (!usuarioDestinoId) return NextResponse.json({ error: "Indique la persona a quien va dirigido el memorando (PARA)." }, { status: 400 });
  }

  const [origen, remitente, destinatario, grupoDestino] = await Promise.all([
    db.dependencia.findFirst({ where: { id: dependenciaOrigenId, activo: true }, select: { nombre: true, codigo: true, sigla: true } }),
    db.usuario.findUnique({ where: { id: session.userId }, select: SELECT_PERSONA }),
    usuarioDestinoId ? db.usuario.findUnique({ where: { id: usuarioDestinoId }, select: SELECT_PERSONA }) : Promise.resolve(null),
    masivo ? destinatariosMasivos(masivo, session.userId) : Promise.resolve(null),
  ]);
  if (!origen || !remitente) return NextResponse.json({ error: "No se encontró la oficina de origen." }, { status: 400 });
  if (masivo) {
    if (!grupoDestino?.length) return NextResponse.json({ error: "No hay personas activas en el grupo elegido." }, { status: 400 });
  } else {
    if (!destinatario || !destinatario.activo) return NextResponse.json({ error: "El destinatario elegido no existe o está inactivo." }, { status: 400 });
    if (!puedeRecibirMemorando(destinatario, puedeRecibirMemorando(destinatario) ? null : await idsConPermisoMemorandos(PERMISO_RECIBIR_MEMORANDOS))) return NextResponse.json({ error: TEXTO_QUIEN_RECIBE }, { status: 400 });
    if (destinatario.dependenciaId !== dependenciaDestinoId) {
      return NextResponse.json({ error: "El destinatario debe pertenecer a la dependencia de destino." }, { status: 400 });
    }
  }
  const para: PersonaMemorando = masivo ? { nombre: GRUPOS_MASIVOS_MEMORANDO[masivo].para, cargo: "" } : persona(destinatario!);

  // Proyectó y revisó: varias personas en cada uno (se aceptan también los campos viejos de una sola).
  // Valen las personas activas de la oficina que envía; en un borrador, también las de la oficina de quien lo proyectó.
  const MAX_RESPONSABLES = 10;
  const idsDe = (lista: unknown, unico: unknown): string[] => {
    const crudos = Array.isArray(lista) ? lista : unico ? [unico] : [];
    return [...new Set(crudos.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim()))].filter((id) => id !== session!.userId);
  };
  const proyectoIds = idsDe(body.proyectoIds, body.proyectoId);
  const revisoIds = idsDe(body.revisoIds, body.revisoId);
  if (proyectoIds.length > MAX_RESPONSABLES || revisoIds.length > MAX_RESPONSABLES) {
    return NextResponse.json({ error: `Indique como máximo ${MAX_RESPONSABLES} personas en «Proyectó» y ${MAX_RESPONSABLES} en «Revisó».` }, { status: 400 });
  }
  if (proyectoIds.some((id) => revisoIds.includes(id))) {
    return NextResponse.json({ error: "Una misma persona no puede estar en «Proyectó» y en «Revisó»." }, { status: 400 });
  }
  const oficinasValidas = new Set([dependenciaOrigenId, borrador ? await oficinaParaBorradores(borrador.autorId) : null].filter((x): x is string => Boolean(x)));
  async function colaborador(id: string): Promise<{ id: string; persona: ResponsableMemorando } | null> {
    const u = await db.usuario.findUnique({ where: { id }, select: SELECT_PERSONA });
    if (!u || !u.activo || !u.dependenciaId || !oficinasValidas.has(u.dependenciaId)) return null;
    return { id, persona: { ...persona(u), id } };
  }
  const [proyectos, revisores] = await Promise.all([Promise.all(proyectoIds.map(colaborador)), Promise.all(revisoIds.map(colaborador))]);
  if ([...proyectos, ...revisores].some((x) => !x)) {
    return NextResponse.json({ error: "Quienes proyectaron o revisaron deben ser personas activas de su dependencia." }, { status: 400 });
  }
  const proyectosOk = proyectos as { id: string; persona: ResponsableMemorando }[];
  const revisoresOk = revisores as { id: string; persona: ResponsableMemorando }[];

  // La clasificación sale de la TRD de la oficina que envía: no se permite usar la serie de otra dependencia.
  const serieId = body.serieId ? String(body.serieId) : null;
  const subserieId = body.subserieId ? String(body.subserieId) : null;
  if (serieId || subserieId) {
    const sub = subserieId
      ? await db.subserieDocumental.findFirst({ where: { id: subserieId, activo: true }, select: { serieId: true, serie: { select: { dependenciaId: true, activo: true } } } })
      : null;
    if (!serieId || !sub || sub.serieId !== serieId || !sub.serie.activo) {
      return NextResponse.json({ error: "Elija la serie y la subserie de la TRD (las dos)." }, { status: 400 });
    }
    if (sub.serie.dependenciaId !== dependenciaOrigenId) {
      return NextResponse.json({ error: "La serie elegida no pertenece a la TRD de la oficina que envía el memorando." }, { status: 400 });
    }
  }

  const documentos: EntradaDocumento[] = Array.isArray(body.documentos)
    ? (body.documentos as unknown[])
        .map((d) => {
          const doc = d as Record<string, unknown>;
          return {
            path: String(doc.path ?? ""),
            nombre: String(doc.nombre ?? "archivo"),
            descripcion: doc.descripcion ? String(doc.descripcion) : null,
            mimeType: String(doc.mimeType ?? "application/octet-stream"),
            tamanoBytes: Math.max(0, Math.floor(Number(doc.tamanoBytes) || 0)),
            hashSha256: doc.hashSha256 ? String(doc.hashSha256) : null,
          };
        })
        .filter((d) => d.path)
    : [];

  const errLote = validarLoteDocumentosSGDEA(documentos);
  if (errLote) return NextResponse.json({ error: errLote }, { status: 400 });
  if (!(await rutasDeCarpetaNueva(documentos))) return NextResponse.json({ error: MENSAJE_RUTA_AJENA }, { status: 400 });

  const plazo = Number(body.plazoRespuestaDias) || 0;
  const requiereRespuesta = plazo > 0;
  if (requiereRespuesta && !(PLAZOS_RESPUESTA_MEMORANDO as readonly number[]).includes(plazo)) {
    return NextResponse.json({ error: "Plazo de respuesta no válido." }, { status: 400 });
  }
  // Con firmas de proyectó / revisó el memorando queda retenido: solo llega a «Por firmar» de esas
  // personas y se entrega a los destinatarios con la última firma. El plazo cuenta desde la entrega.
  const retenido = proyectosOk.length + revisoresOk.length > 0;
  const fechaLimiteRespuesta = requiereRespuesta && !retenido ? sumarDiasHabiles(new Date(), plazo, await getCalendarioLaboral()) : null;

  // Se toma el borrador antes de radicar, para que dos personas que lo revisan no lo envíen dos veces.
  if (borrador) {
    const tomado = await db.borradorMemorando.updateMany({ where: { id: borrador.id, estado: "EN_REVISION" }, data: { estado: "ENVIADO", revisadoPorId: session.userId } });
    if (tomado.count === 0) return NextResponse.json({ error: "Otra persona ya firmó o devolvió este borrador." }, { status: 409 });
  }

  try {
    const comunicacion = await radicarInterna({
      fechaLimiteRespuesta,
      respondeAId,
      retenerEntrega: retenido,
      asunto,
      contenido,
      folios,
      dependenciaOrigenId,
      dependenciaDestinoId,
      usuarioDestinoId: usuarioDestinoId || null,
      destinatariosMasivos: grupoDestino?.map((u) => ({ usuarioId: u.id, dependenciaId: u.dependenciaId })) ?? null,
      serieId,
      subserieId,
      documentos,
      radicadoPorId: session.userId,
      memorando: {
        codigoDependencia: origen.codigo,
        sigla: siglaDependencia(origen.nombre, origen.codigo, origen.sigla),
        datos: {
          ciudad: CIUDAD_MEMORANDO,
          para,
          de: persona(remitente),
          proyectos: proyectosOk.map((x) => x.persona),
          revisores: revisoresOk.map((x) => x.persona),
          oficina: origen.nombre,
          masivo: masivo ? { grupo: masivo, total: grupoDestino!.length } : null,
          envio: { retenido, plazoRespuestaDias: requiereRespuesta ? plazo : null, liberadoEn: null },
        },
      },
    });

    if (borrador) {
      await db.borradorMemorando.update({ where: { id: borrador.id }, data: { comunicacionId: comunicacion.id, avisoAutor: true, nota: null } });
    }
    const { ip, userAgent } = datosPeticion(req.headers);
    // Quien proyectó y quien revisó firman también: les llega a su bandeja «Por firmar» con aviso (campana y correo).
    const cofirmantes = [
      ...proyectosOk.map((x) => ({ usuarioId: x.id, rol: "FIRMA" as const, calidad: "PROYECTO" as const })),
      ...revisoresOk.map((x) => ({ usuarioId: x.id, rol: "FIRMA" as const, calidad: "REVISO" as const })),
    ];
    let avisoFirmas: string | null = null;
    if (cofirmantes.length > 0) {
      await asignarFirmantes({ tipo: "comunicacion", id: comunicacion.id }, session.userId, cofirmantes, ip, userAgent).catch((e) => {
        console.error("asignarFirmantes (memorando) falló:", e);
        avisoFirmas = "El memorando se entregó sin la firma de quien proyectó o revisó, porque no se pudo pedir: informe al administrador del sistema.";
      });
      // Si no se pudo pedir ninguna firma, no hay nada que esperar: se entrega de una vez.
      if (avisoFirmas) await liberarMemorandoSiFirmado(comunicacion.id, session.userId).catch((e) => console.error("liberarMemorandoSiFirmado falló:", e));
    }
    await registrarAuditoriaDoc({
      entidad: "Comunicacion",
      entidadId: comunicacion.id,
      accion: "FIRMA",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `Firmó ${retenido ? "el memorando" : "y envió el memorando"} ${comunicacion.radicado}${retenido ? " (retenido hasta que firmen quien proyectó y quien revisó)" : ""}${respondeAId ? " (respuesta a otro memorando)" : ""}${borrador ? ` (borrador proyectado por ${borrador.autor.nombre})` : ""}${masivo ? `, en masivo a ${GRUPOS_MASIVOS_MEMORANDO[masivo].etiqueta.toLowerCase()} (${grupoDestino!.length} personas, aviso en la plataforma sin correo)` : ""}${requiereRespuesta ? `, requiere respuesta en ${plazo} días hábiles` : ""} — ${asunto.slice(0, 200)}`,
    });

    return NextResponse.json({ id: comunicacion.id, radicado: comunicacion.radicado, avisoFirmas, retenido: retenido && !avisoFirmas });
  } catch (err) {
    if (borrador) {
      await db.borradorMemorando
        .updateMany({ where: { id: borrador.id, comunicacionId: null }, data: { estado: "EN_REVISION", revisadoPorId: null } })
        .catch((e) => console.error("No se pudo devolver el borrador a revisión:", e));
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo enviar el memorando." }, { status: 500 });
  }
}
