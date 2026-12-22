import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeSubirDocumentoContrato, puedeSubirEnCualquierEtapaContrato } from "@/lib/permisos";
import { buildStoragePath, crearUrlSubidaFirmada } from "@/lib/storage";
import { extensionPermitidaEn, mensajeTipoNoPermitidoEn } from "@/lib/uploads-config";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import type { EtapaContratacion } from "@/generated/prisma/client";
import { ETAPAS_ORDEN, etapaHabilitada, mensajeEtapaNoHabilitada } from "@/lib/contratacion-etiquetas";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const expediente = await db.expedienteContractual.findUnique({
    where: { id },
    select: { id: true, contratistaId: true, dependenciaSolicitanteId: true, etapaActual: true, cerrado: true, eliminado: true },
  });
  if (!expediente || expediente.eliminado) return NextResponse.json({ error: "El expediente no existe." }, { status: 404 });
  if (expediente.cerrado) return NextResponse.json({ error: "Este expediente está cerrado." }, { status: 409 });

  const body = await req.json().catch(() => null);
  const fileName = body?.fileName ? String(body.fileName) : "";
  if (!fileName) return NextResponse.json({ error: "Falta fileName." }, { status: 400 });

  const etapa = (body?.etapa && typeof body.etapa === "string" ? body.etapa : expediente.etapaActual) as EtapaContratacion;
  if (!(ETAPAS_ORDEN as string[]).includes(etapa)) return NextResponse.json({ error: "Etapa inválida." }, { status: 400 });
  if (!puedeSubirEnCualquierEtapaContrato(permisos) && !etapaHabilitada(expediente.etapaActual, etapa)) {
    return NextResponse.json({ error: mensajeEtapaNoHabilitada(etapa) }, { status: 409 });
  }
  if (!puedeSubirDocumentoContrato(permisos, expediente, etapa)) {
    return NextResponse.json({ error: "No tiene permiso para subir documentos en esta etapa de este expediente." }, { status: 403 });
  }

  const { extensionesPermitidas } = await getConfiguracionSitio();
  if (!extensionPermitidaEn(fileName, extensionesPermitidas)) {
    return NextResponse.json({ error: mensajeTipoNoPermitidoEn(fileName, extensionesPermitidas) }, { status: 400 });
  }

  const path = buildStoragePath(id, fileName);
  const { token } = await crearUrlSubidaFirmada(path);
  return NextResponse.json({ path, token });
}
