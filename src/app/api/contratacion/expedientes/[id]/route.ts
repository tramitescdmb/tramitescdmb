import { errorCombinacionContrato, esCausalContratacionDirecta } from "@/lib/compatibilidad-modalidad";
import { whereDesignacionGecon } from "@/lib/gecon-designaciones";
import { NextRequest, NextResponse } from "next/server";
import { esTipoContrato } from "@/lib/tipo-contrato";
import type { CausalContratacionDirecta, ModalidadSeleccion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import {
  obtenerPermisosUsuario,
  puedeGestionarContratistas,
  puedeAsignarPersonalContrato,
  puedeEliminarExpedienteContractual,
  puedeEditarDatosContrato,
  esSuPropioContrato,
  MENSAJE_PROPIO_CONTRATO,
} from "@/lib/permisos";
import {
  asegurarContratistaDeUsuario,
  eliminarExpedienteContractualCompleto,
  registrarEventoContratacion,
  resolverCodigoProceso,
  validarCuantiaContrato,
  ETIQUETA_MODALIDAD,
  validarFormatoSecop,
  verificarUnicidadSecopPorVigencia,
  vigenciaDeExpediente,
  validarOrdenFechasContrato,
} from "@/lib/contratacion";
import { registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";
import { anioColombia } from "@/lib/fecha";
import { subserieDeModalidad } from "@/lib/trd-clasificacion";
import { MENSAJE_EXPEDIENTE_CERRADO } from "@/lib/archivo-central";
import { contratoCerrado } from "@/lib/contratacion-cierre";

const MODALIDADES_VALIDAS = new Set(Object.keys(ETIQUETA_MODALIDAD));

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (esSuPropioContrato(permisos, { id })) {
    await registrarAccesoDenegadoAccion("modificar su propio contrato", id, session, req.headers);
    return NextResponse.json({ error: MENSAJE_PROPIO_CONTRATO }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  const CAMPOS_CONTENIDO = [
    "contratistaId",
    "contratistaUsuarioId",
    "numeroContrato",
    "numeroProcesoSecop",
    "fechaSuscripcion",
    "fechaInicio",
    "fechaFinEstimada",
    "modalidadSeleccion",
    "tipoContrato",
    "causalContratacionDirecta",
    "codigoProceso",
    "valor",
    "dependenciaSolicitanteId",
    "expedienteRelacionadoId",
    "supervisorUsuarioIds",
    "personalAsignadoIds",
  ];
  if (CAMPOS_CONTENIDO.some((c) => c in body) && (await contratoCerrado(id))) {
    return NextResponse.json({ error: MENSAJE_EXPEDIENTE_CERRADO }, { status: 409 });
  }

  if ("contratistaId" in body || "contratistaUsuarioId" in body) {
    if (!puedeEditarDatosContrato(permisos, { id })) {
      await registrarAccesoDenegadoAccion("vincular el contratista de un expediente", id, session, req.headers);
      return NextResponse.json({ error: "No tiene permiso para vincular el contratista de este expediente." }, { status: 403 });
    }
    const enlace = await db.expedienteContractual.findUnique({ where: { id }, select: { idContratoSecop: true } });
    if (enlace?.idContratoSecop) {
      return NextResponse.json({ error: "Este expediente está enlazado con SECOP II: el contratista se toma de allí." }, { status: 400 });
    }
    let contratistaId = String(body.contratistaId || "").trim();
    const contratistaUsuarioId = String(body.contratistaUsuarioId || "").trim();
    if (contratistaUsuarioId) {
      try {
        contratistaId = (await asegurarContratistaDeUsuario(contratistaUsuarioId)).id;
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo vincular el contratista." }, { status: 400 });
      }
    }
    if (!contratistaId) return NextResponse.json({ error: "Falta el contratista." }, { status: 400 });
    const [contratista, actual] = await Promise.all([
      db.contratista.findUnique({ where: { id: contratistaId }, select: { nombreORazonSocial: true } }),
      db.expedienteContractual.findUnique({ where: { id }, select: { contratista: { select: { id: true, nombreORazonSocial: true, usuarioId: true } } } }),
    ]);
    if (!contratista) return NextResponse.json({ error: "El contratista no existe." }, { status: 404 });
    if (!actual) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
    if (actual.contratista && actual.contratista.id === contratistaId) {
      return NextResponse.json({ error: "Ese ya es el contratista vinculado a este expediente." }, { status: 409 });
    }

    const { count } = await db.expedienteContractual.updateMany({
      where: { id, contratistaId: actual.contratista?.id ?? null },
      data: { contratistaId },
    });
    if (count === 0) return NextResponse.json({ error: "El contratista de este expediente acaba de cambiar; no se modificó." }, { status: 409 });
    // El contratista anterior deja de firmar en este contrato: sus solicitudes pendientes se cierran (y con ellas
    // el acceso que le daban a los documentos del expediente). Quien gestiona asigna de nuevo al contratista nuevo.
    let anuladas = 0;
    if (actual.contratista?.usuarioId) {
      // Se borran (no se marcan rechazadas): un rechazo dejaría el documento como "devuelto por el firmante".
      const r = await db.solicitudFirma.deleteMany({
        where: { usuarioAsignadoId: actual.contratista.usuarioId, estado: "PENDIENTE", documentoContrato: { expedienteId: id } },
      });
      anuladas = r.count;
    }
    await registrarEventoContratacion(
      id,
      "CONTRATISTA_VINCULADO",
      actual.contratista
        ? `Se cambió el contratista de ${actual.contratista.nombreORazonSocial} a ${contratista.nombreORazonSocial}.`
        : `Se vinculó a ${contratista.nombreORazonSocial} como contratista.`,
      session.userId
    );
    if (anuladas > 0) {
      await registrarEventoContratacion(
        id,
        "FIRMAS_ANULADAS",
        `Se cerraron ${anuladas} solicitud(es) de firma pendientes del contratista anterior (${actual.contratista!.nombreORazonSocial}); asigne las firmas al contratista nuevo.`,
        session.userId
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (
    "numeroContrato" in body ||
    "numeroProcesoSecop" in body ||
    "fechaSuscripcion" in body ||
    "fechaInicio" in body ||
    "fechaFinEstimada" in body ||
    "modalidadSeleccion" in body ||
    "tipoContrato" in body ||
    "causalContratacionDirecta" in body ||
    "codigoProceso" in body ||
    "valor" in body ||
    "dependenciaSolicitanteId" in body
  ) {
    if (!puedeEditarDatosContrato(permisos, { id })) {
      await registrarAccesoDenegadoAccion("editar los datos generales de un expediente", id, session, req.headers);
      return NextResponse.json({ error: "No tiene permiso para editar los datos generales de este expediente." }, { status: 403 });
    }
    // El N.º de contrato es de GECON (act. 19), no de SECOP II: se puede editar aunque esté enlazado (decisión del 6-dic-2026).
    const CAMPOS_SECOP = ["numeroProcesoSecop", "fechaSuscripcion", "fechaInicio", "fechaFinEstimada", "modalidadSeleccion", "tipoContrato", "causalContratacionDirecta", "valor"];
    if (CAMPOS_SECOP.some((k) => k in body)) {
      const enlace = await db.expedienteContractual.findUnique({ where: { id }, select: { idContratoSecop: true } });
      if (enlace?.idContratoSecop) {
        return NextResponse.json({ error: "Este expediente está enlazado con SECOP II: esos datos se toman de allí y no se editan en GECON." }, { status: 400 });
      }
    }
    if ("tipoContrato" in body && !esTipoContrato(body.tipoContrato)) {
      return NextResponse.json({ error: "El tipo de contrato indicado no es válido." }, { status: 400 });
    }
    if ("modalidadSeleccion" in body && !MODALIDADES_VALIDAS.has(String(body.modalidadSeleccion))) {
      return NextResponse.json({ error: "La modalidad de selección indicada no es válida." }, { status: 400 });
    }
    let causalNueva: CausalContratacionDirecta | null | undefined;
    let codigoNuevo: string | undefined;
    let codigoAnterior: string | null = null;
    if ("modalidadSeleccion" in body || "tipoContrato" in body || "causalContratacionDirecta" in body || "codigoProceso" in body) {
      const vigente = await db.expedienteContractual.findUnique({
        where: { id },
        select: { modalidadSeleccion: true, tipoContrato: true, causalContratacionDirecta: true, codigoProceso: true, fechaSuscripcion: true, createdAt: true },
      });
      if (!vigente) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
      const modalidad = "modalidadSeleccion" in body ? String(body.modalidadSeleccion) : vigente.modalidadSeleccion;
      const tipo = "tipoContrato" in body ? String(body.tipoContrato) : vigente.tipoContrato;
      const causal = "causalContratacionDirecta" in body ? body.causalContratacionDirecta : vigente.causalContratacionDirecta;
      const combinacion = errorCombinacionContrato(modalidad, tipo, causal);
      if (combinacion) return NextResponse.json({ error: combinacion }, { status: 400 });
      causalNueva = modalidad === "CONTRATACION_DIRECTA" && esCausalContratacionDirecta(causal) ? causal : null;
      codigoAnterior = vigente.codigoProceso;
      const suscripcion = "fechaSuscripcion" in body && body.fechaSuscripcion ? new Date(body.fechaSuscripcion) : vigente.fechaSuscripcion;
      try {
        codigoNuevo = await resolverCodigoProceso({
          solicitado: "codigoProceso" in body ? body.codigoProceso : null,
          modalidad,
          causal: causalNueva,
          anio: anioColombia(suscripcion ?? vigente.createdAt),
          actual: vigente.codigoProceso,
          excluirId: id,
        });
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "Código de proceso no válido." }, { status: 400 });
      }
    }
    if ("valor" in body || "modalidadSeleccion" in body || "fechaSuscripcion" in body) {
      const base = await db.expedienteContractual.findUnique({ where: { id }, select: { valor: true, modalidadSeleccion: true, fechaSuscripcion: true } });
      if (!base) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
      const valor = "valor" in body ? (body.valor === null || body.valor === "" ? null : Number(body.valor)) : base.valor !== null ? Number(base.valor) : null;
      const modalidad = "modalidadSeleccion" in body ? String(body.modalidadSeleccion) : base.modalidadSeleccion;
      const suscripcion = "fechaSuscripcion" in body ? (body.fechaSuscripcion ? new Date(body.fechaSuscripcion) : null) : base.fechaSuscripcion;
      try {
        await validarCuantiaContrato(modalidad, valor, suscripcion);
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "El valor no corresponde a la modalidad." }, { status: 400 });
      }
    }
    if ("dependenciaSolicitanteId" in body) {
      const dependenciaId = String(body.dependenciaSolicitanteId || "").trim();
      if (!dependenciaId) return NextResponse.json({ error: "Debe elegir la dependencia solicitante." }, { status: 400 });
      const dependencia = await db.dependencia.findUnique({ where: { id: dependenciaId }, select: { id: true } });
      if (!dependencia) return NextResponse.json({ error: "La dependencia indicada no existe." }, { status: 404 });
    }
    const numeroProcesoSecop = "numeroProcesoSecop" in body && body.numeroProcesoSecop ? String(body.numeroProcesoSecop).trim() : null;
    if (numeroProcesoSecop || "fechaSuscripcion" in body || "fechaInicio" in body || "fechaFinEstimada" in body) {
      try {
        const actual = await db.expedienteContractual.findUnique({
          where: { id },
          select: { fechaSuscripcion: true, fechaInicio: true, fechaFinEstimada: true, createdAt: true },
        });
        if (!actual) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
        const fechaSuscripcionEfectiva = "fechaSuscripcion" in body ? (body.fechaSuscripcion ? new Date(body.fechaSuscripcion) : null) : actual.fechaSuscripcion;
        const fechaInicioEfectiva = "fechaInicio" in body ? (body.fechaInicio ? new Date(body.fechaInicio) : null) : actual.fechaInicio;
        const fechaFinEfectiva = "fechaFinEstimada" in body ? (body.fechaFinEstimada ? new Date(body.fechaFinEstimada) : null) : actual.fechaFinEstimada;
        validarOrdenFechasContrato(fechaSuscripcionEfectiva, fechaInicioEfectiva, fechaFinEfectiva);
        if (numeroProcesoSecop) {
          validarFormatoSecop(numeroProcesoSecop);
          await verificarUnicidadSecopPorVigencia(numeroProcesoSecop, vigenciaDeExpediente(fechaInicioEfectiva, actual.createdAt), id);
        }
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "Los datos indicados no son válidos." }, { status: 409 });
      }
    }
    let reclasificacion: { subserieId: string; detalle: string } | null = null;
    if ("modalidadSeleccion" in body) {
      const previo = await db.expedienteContractual.findUnique({
        where: { id },
        select: { modalidadSeleccion: true, subserie: { select: { codigo: true, nombre: true } } },
      });
      const nuevaModalidad = body.modalidadSeleccion as ModalidadSeleccion;
      if (previo && previo.modalidadSeleccion !== nuevaModalidad) {
        const destino = await subserieDeModalidad(nuevaModalidad);
        const sub = destino ? await db.subserieDocumental.findUnique({ where: { id: destino.subserieId }, select: { codigo: true, nombre: true } }) : null;
        if (destino && sub) {
          const anterior = previo.subserie ? `${previo.subserie.codigo} — ${previo.subserie.nombre}` : "sin clasificación";
          reclasificacion = {
            subserieId: destino.subserieId,
            detalle: `TRD: ${anterior} → ${sub.codigo} — ${sub.nombre} (${destino.motivo}, por cambio de modalidad a ${ETIQUETA_MODALIDAD[nuevaModalidad]}).`,
          };
        }
      }
    }
    await db.expedienteContractual.update({
      where: { id },
      data: {
        ...(reclasificacion ? { subserieId: reclasificacion.subserieId } : {}),
        ...("numeroContrato" in body ? { numeroContrato: body.numeroContrato ? String(body.numeroContrato).trim() : null } : {}),
        ...("numeroProcesoSecop" in body ? { numeroProcesoSecop } : {}),
        ...("fechaSuscripcion" in body ? { fechaSuscripcion: body.fechaSuscripcion ? new Date(body.fechaSuscripcion) : null } : {}),
        ...("fechaInicio" in body ? { fechaInicio: body.fechaInicio ? new Date(body.fechaInicio) : null } : {}),
        ...("fechaFinEstimada" in body ? { fechaFinEstimada: body.fechaFinEstimada ? new Date(body.fechaFinEstimada) : null } : {}),
        ...("modalidadSeleccion" in body ? { modalidadSeleccion: body.modalidadSeleccion as ModalidadSeleccion } : {}),
        ...("tipoContrato" in body && esTipoContrato(body.tipoContrato) ? { tipoContrato: body.tipoContrato } : {}),
        ...(causalNueva !== undefined ? { causalContratacionDirecta: causalNueva } : {}),
        ...(codigoNuevo !== undefined ? { codigoProceso: codigoNuevo } : {}),
        ...("valor" in body ? { valor: body.valor === null || body.valor === "" ? null : Number(body.valor) } : {}),
        ...("dependenciaSolicitanteId" in body ? { dependenciaSolicitanteId: String(body.dependenciaSolicitanteId).trim() } : {}),
      },
    });
    await registrarEventoContratacion(id, "DATOS_CONTRATO_ACTUALIZADOS", "Se actualizaron los datos generales del expediente.", session.userId);
    if (reclasificacion) await registrarEventoContratacion(id, "RECLASIFICACION_TRD", reclasificacion.detalle, session.userId);
    if (codigoNuevo && codigoNuevo !== codigoAnterior) {
      await registrarEventoContratacion(id, "DATOS_CONTRATO_ACTUALIZADOS", `Código de proceso: ${codigoAnterior ?? "sin código"} → ${codigoNuevo}.`, session.userId);
    }
    return NextResponse.json({ ok: true });
  }

  if ("supervisorUsuarioIds" in body) {
    if (!puedeGestionarContratistas(permisos)) {
      await registrarAccesoDenegadoAccion("editar los supervisores de un expediente", id, session, req.headers);
      return NextResponse.json({ error: "No tiene permiso para editar los supervisores de este expediente." }, { status: 403 });
    }
    const idsBody: unknown = body.supervisorUsuarioIds;
    const supervisorUsuarioIds = Array.isArray(idsBody) ? [...new Set(idsBody.filter((v): v is string => typeof v === "string" && v.trim() !== ""))] : [];
    if (supervisorUsuarioIds.length > 0) {
      const usuarios = await db.usuario.findMany({ where: { id: { in: supervisorUsuarioIds }, activo: true }, select: { id: true } });
      if (usuarios.length !== supervisorUsuarioIds.length) {
        return NextResponse.json({ error: "Alguno de los usuarios elegidos no existe o está inactivo." }, { status: 400 });
      }
    }
    await db.$transaction([
      db.expedienteContractualSupervisor.deleteMany({ where: { expedienteId: id } }),
      ...(supervisorUsuarioIds.length > 0
        ? [db.expedienteContractualSupervisor.createMany({ data: supervisorUsuarioIds.map((usuarioId) => ({ expedienteId: id, usuarioId })) })]
        : []),
    ]);
    await registrarEventoContratacion(id, "SUPERVISORES_ACTUALIZADOS", `Se actualizó la lista de supervisor(es)/interventor(es) (${supervisorUsuarioIds.length}).`, session.userId);
    return NextResponse.json({ ok: true });
  }

  if ("personalAsignadoIds" in body) {
    if (!puedeAsignarPersonalContrato(permisos)) {
      await registrarAccesoDenegadoAccion("asignar personal de contratación a un expediente", id, session, req.headers);
      return NextResponse.json({ error: "No tiene permiso para asignar personal de contratación a este expediente." }, { status: 403 });
    }
    const idsBody: unknown = body.personalAsignadoIds;
    const personalAsignadoIds = Array.isArray(idsBody) ? [...new Set(idsBody.filter((v): v is string => typeof v === "string" && v.trim() !== ""))] : [];
    if (personalAsignadoIds.length > 0) {
      const usuarios = await db.usuario.findMany({
        where: { id: { in: personalAsignadoIds }, activo: true, AND: [await whereDesignacionGecon("FUNCIONARIO_CONTRATACION")] },
        select: { id: true },
      });
      if (usuarios.length !== personalAsignadoIds.length) {
        return NextResponse.json({ error: "Alguno de los usuarios elegidos no existe, está inactivo o no tiene el rol Personal de Contratación." }, { status: 400 });
      }
    }
    await db.$transaction([
      db.expedienteContractualAsignado.deleteMany({ where: { expedienteId: id } }),
      ...(personalAsignadoIds.length > 0
        ? [
            db.expedienteContractualAsignado.createMany({
              data: personalAsignadoIds.map((usuarioId) => ({ expedienteId: id, usuarioId, asignadoPorId: session.userId })),
            }),
          ]
        : []),
    ]);
    await registrarEventoContratacion(
      id,
      "PERSONAL_ASIGNADO_ACTUALIZADO",
      `Se actualizó el personal de contratación asignado (${personalAsignadoIds.length}).`,
      session.userId
    );
    return NextResponse.json({ ok: true });
  }

  if ("expedienteRelacionadoId" in body) {
    if (!puedeGestionarContratistas(permisos)) {
      await registrarAccesoDenegadoAccion("relacionar un expediente con otro", id, session, req.headers);
      return NextResponse.json({ error: "No tiene permiso para relacionar este expediente con otro." }, { status: 403 });
    }
    const expedienteRelacionadoId = body.expedienteRelacionadoId ? String(body.expedienteRelacionadoId).trim() : null;
    if (expedienteRelacionadoId === id) return NextResponse.json({ error: "Un expediente no puede relacionarse consigo mismo." }, { status: 400 });
    let relacionado: { numero: string } | null = null;
    if (expedienteRelacionadoId) {
      relacionado = await db.expedienteContractual.findUnique({ where: { id: expedienteRelacionadoId }, select: { numero: true } });
      if (!relacionado) return NextResponse.json({ error: "El expediente relacionado no existe." }, { status: 404 });
    }
    await db.expedienteContractual.update({ where: { id }, data: { expedienteRelacionadoId } });
    await registrarEventoContratacion(
      id,
      "EXPEDIENTE_RELACIONADO",
      relacionado ? `Se vinculó como relacionado el expediente ${relacionado.numero}.` : "Se quitó la vinculación con otro expediente.",
      session.userId
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Nada que actualizar." }, { status: 400 });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (esSuPropioContrato(permisos, { id })) {
    await registrarAccesoDenegadoAccion("eliminar su propio contrato", id, session, req.headers);
    return NextResponse.json({ error: MENSAJE_PROPIO_CONTRATO }, { status: 403 });
  }
  if (!puedeEliminarExpedienteContractual(permisos)) {
    await registrarAccesoDenegadoAccion("eliminar un expediente", id, session, req.headers);
    return NextResponse.json({ error: "Solo el administrador o el jefe de contratación pueden eliminar un expediente." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const motivo = typeof body?.motivo === "string" ? body.motivo.trim() : "";
  if (!motivo) return NextResponse.json({ error: "Debe indicar el motivo de la eliminación." }, { status: 400 });

  try {
    await eliminarExpedienteContractualCompleto(id, session.userId, motivo);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo eliminar el expediente." }, { status: 400 });
  }
}
