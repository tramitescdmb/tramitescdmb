// GECON · Cierre del CD-CPS, PR F: al cargar la evaluación del proveedor (A-BS-FO133) o el acta de cierre (A-BS-FO134)
// en Postcontractual, GECON pide solo las firmas que exige el trámite (decisiones D3 y D4 del 9-dic-2026). Si alguien no
// está definido, queda en el historial para pedirla a mano. Nunca impide la carga.

import { db } from "@/lib/db";
import { registrarEventoContratacion } from "@/lib/contratacion";
import { usuariosConRolGecon } from "@/lib/flujos-responsables";
import { firmasDelCierre } from "@/lib/gecon-cierre-expediente";
import { aplicaInformeDelMes } from "@/lib/gecon-informe-mes";
import { subdirectorDelContrato } from "@/lib/gecon-informe-mes-servidor";
import { asignarFirmantes } from "@/lib/solicitudes-firma";

export async function pedirFirmasDelCierre(documentoId: string, actorId: string, ip: string | null = null, userAgent: string | null = null): Promise<void> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      nombre: true,
      etapa: true,
      requisito: { select: { codigoFormato: true } },
      firmas: { select: { usuarioId: true } },
      solicitudesFirma: { where: { rol: { not: "LECTURA" }, estado: { not: "RECHAZADA" } }, select: { usuarioAsignadoId: true } },
      expediente: {
        select: {
          id: true,
          modalidadSeleccion: true,
          causalContratacionDirecta: true,
          dependenciaSolicitanteId: true,
          supervisores: { select: { usuarioId: true } },
        },
      },
    },
  });
  if (!doc || doc.etapa !== "POSTCONTRACTUAL" || !aplicaInformeDelMes(doc.expediente)) return;
  const firmas = firmasDelCierre(doc.requisito?.codigoFormato);
  if (firmas.length === 0) return;
  const e = doc.expediente;
  const faltan: string[] = [];
  const pedidos: { usuarioId: string; rol: "FIRMA" | "VISTO_BUENO"; orden: number }[] = [];
  for (const [i, f] of firmas.entries()) {
    const orden = i + 1;
    if (f.quien === "SUPERVISOR") {
      if (e.supervisores.length > 0) pedidos.push(...e.supervisores.map((s) => ({ usuarioId: s.usuarioId, rol: f.rol, orden })));
      else faltan.push("el contrato no tiene supervisor");
    } else if (f.quien === "SUBDIRECTOR") {
      const sub = await subdirectorDelContrato(e);
      if (sub) pedidos.push({ usuarioId: sub, rol: f.rol, orden });
      else faltan.push("no se pudo saber quién es el Subdirector (revise «Dependencias que aprueban» o pídalo a mano)");
    } else {
      const jefes = await usuariosConRolGecon("GECON:JEFE_CONTRATACION");
      if (jefes.length === 1) pedidos.push({ usuarioId: jefes[0]!, rol: f.rol, orden });
      else faltan.push(jefes.length === 0 ? "no hay Jefe de Contratación con el rol en GECON" : "hay más de un Jefe de Contratación: pida la firma a quien corresponda");
    }
  }
  const yaEstan = new Set([...doc.firmas.map((f) => f.usuarioId), ...doc.solicitudesFirma.map((s) => s.usuarioAsignadoId)]);
  const vistos = new Set<string>();
  const porPedir = pedidos.filter((p) => !yaEstan.has(p.usuarioId) && !vistos.has(p.usuarioId) && vistos.add(p.usuarioId));
  try {
    if (porPedir.length > 0) {
      await asignarFirmantes({ tipo: "documentoContrato", id: documentoId }, actorId, porPedir, ip, userAgent, { exigidaPorElTramite: true, ordenDelTramite: true });
    }
  } catch (err) {
    faltan.push(err instanceof Error ? err.message : "error inesperado");
  }
  if (faltan.length > 0) {
    await registrarEventoContratacion(e.id, "FIRMAS_DEL_CIERRE_INCOMPLETAS", `GECON no pudo pedir todas las firmas de "${doc.nombre}": ${faltan.join("; ")}. Pídalas desde el documento.`, actorId);
  }
}
