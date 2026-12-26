import { NextRequest, NextResponse } from "next/server";
import { whereDesignacionGecon } from "@/lib/gecon-designaciones";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAsignarFirmantesDocumentoContrato } from "@/lib/permisos";
import { asignarFirmantes, quitarFirmantePendiente } from "@/lib/solicitudes-firma";
import type { RolFirmante, CalidadFirma } from "@/generated/prisma/client";
import { esCalidadFirma } from "@/lib/calidad-firma";
import { problemaFirmaDocumento } from "@/lib/gecon-quien-carga-servidor";

const ROLES_VALIDOS: RolFirmante[] = ["FIRMA", "VISTO_BUENO", "LECTURA"];

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);

  const doc = await db.documentoContrato.findUnique({
    where: { id },
    select: { expedienteId: true, etapa: true, subidoPorId: true, expediente: { select: { dependenciaSolicitanteId: true } } },
  });
  if (!doc) return NextResponse.json({ error: "El documento no existe." }, { status: 404 });
  if (!puedeAsignarFirmantesDocumentoContrato(permisos, { id: doc.expedienteId, dependenciaSolicitanteId: doc.expediente.dependenciaSolicitanteId })) {
    return NextResponse.json({ error: "No tiene permiso para asignar firmantes en este expediente." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const firmantesBody = Array.isArray(body?.firmantes) ? body.firmantes : null;
  if (!firmantesBody || firmantesBody.length === 0) {
    return NextResponse.json({ error: "Debe indicar al menos una persona." }, { status: 400 });
  }
  const firmantes: { usuarioId: string; rol: RolFirmante; orden: number; calidad: CalidadFirma | null }[] = [];
  for (const f of firmantesBody) {
    if (typeof f?.usuarioId !== "string" || !ROLES_VALIDOS.includes(f?.rol)) {
      return NextResponse.json({ error: "Datos de firmante inválidos." }, { status: 400 });
    }
    if (f.calidad != null && !esCalidadFirma(f.calidad)) {
      return NextResponse.json({ error: "Calidad de firma inválida." }, { status: 400 });
    }
    firmantes.push({
      usuarioId: f.usuarioId,
      rol: f.rol,
      orden: Number.isFinite(f?.orden) ? Number(f.orden) : 1,
      calidad: f.rol === "FIRMA" && esCalidadFirma(f.calidad) ? f.calidad : null,
    });
  }
  // CD-CPS precontractual: lo que ya viene firmado, es externo o no lleva firma solo se valida (A-BS-PR29).
  if (firmantes.some((f) => f.rol === "FIRMA" || f.rol === "VISTO_BUENO")) {
    const noSeFirma = await problemaFirmaDocumento(id);
    if (noSeFirma) return NextResponse.json({ error: noSeFirma }, { status: 409 });
  }


  if (doc.etapa === "PRECONTRACTUAL") {
    const contratistas = await db.usuario.count({
      where: {
        // Un contratista sí firma como Proyectó lo que él mismo cargó (el Profesional líder, la Unidad Gestora): la misma
        // excepción que al firmar (26-dic-2026).
        id: {
          in: firmantes
            .filter((f) => f.rol !== "LECTURA" && !(f.rol === "FIRMA" && f.calidad === "PROYECTO" && f.usuarioId === doc.subidoPorId))
            .map((f) => f.usuarioId),
        },
        // Mismo criterio que la jerarquía de firma: por rol de GECON o por denominación de empleo.
        OR: [await whereDesignacionGecon("CONTRATISTA"), { denominacionEmpleo: "CONTRATISTA" }],
      },
    });
    if (contratistas > 0) return NextResponse.json({ error: "El contratista no firma ni da visto bueno a documentos de la etapa Precontractual: solo puede consultarlos." }, { status: 400 });
  }

  try {
    await asignarFirmantes({ tipo: "documentoContrato", id }, session.userId, firmantes);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo asignar." }, { status: 400 });
  }
}

/** Quita a un firmante pendiente (?solicitudId=…), con motivo en el cuerpo: { "motivo": "…" }. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const permisos = await obtenerPermisosUsuario(session.userId);
  const doc = await db.documentoContrato.findUnique({
    where: { id },
    select: { expedienteId: true, expediente: { select: { dependenciaSolicitanteId: true } } },
  });
  if (!doc) return NextResponse.json({ error: "El documento no existe." }, { status: 404 });
  if (!puedeAsignarFirmantesDocumentoContrato(permisos, { id: doc.expedienteId, dependenciaSolicitanteId: doc.expediente.dependenciaSolicitanteId })) {
    return NextResponse.json({ error: "No tiene permiso para gestionar firmantes en este expediente." }, { status: 403 });
  }
  const solicitudId = req.nextUrl.searchParams.get("solicitudId") ?? "";
  const body = await req.json().catch(() => null);
  const motivo = typeof body?.motivo === "string" ? body.motivo.slice(0, 500) : "";
  try {
    await quitarFirmantePendiente({ tipo: "documentoContrato", id }, solicitudId, session.userId, motivo);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo quitar al firmante." }, { status: 400 });
  }
}
