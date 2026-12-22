// Paso 4 (decisión del usuario, 6-dic): correo «Paso de flujo asignado» cuando el flujo de un expediente contractual
// llega a alguien. Sale solo si el evento está activo en Administración → Correo, como los demás avisos.

import { db } from "@/lib/db";
import { claveMatriz, programarAvisos, type Aviso, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje } from "@/lib/plantillas-correo-base";
import { estadoTerminoPaso, objetivoDeInstancia, SELECT_OBJETIVO_FLUJO } from "@/lib/flujos";
import { responsablesDelPaso } from "@/lib/flujos-responsables";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { formatearFechaLarga } from "@/lib/fecha";
import { resumirObjeto } from "@/lib/gecon-solicitudes-avisos";

export function mensajePasoAsignado(d: { paso: string; flujo: string; expediente: string; objeto: string; vence: string | null; quien: string | null }, ruta: string): Mensaje {
  return componerMensaje(
    "FLUJO_PASO_ASIGNADO",
    { PASO: d.paso, FLUJO: d.flujo, EXPEDIENTE: d.expediente, OBJETO: resumirObjeto(d.objeto), VENCE: d.vence ?? "", QUIEN: d.quien ?? "" },
    ruta
  );
}

/** Avisa a los responsables del paso en curso, sin quien lo hizo avanzar. Una vez por llegada al paso. */
export function avisarPasoAsignado(expedienteId: string, actorId: string | null) {
  programarAvisos([claveMatriz("GECON", "FLUJO_PASO_ASIGNADO")], async (): Promise<Aviso | null> => {
    const i = await db.instanciaFlujo.findFirst({
      where: { expedienteContractualId: expedienteId, estado: "EN_CURSO", pasoActualDesde: { not: null }, pasoActual: { tipo: { not: "FIN" } } },
      orderBy: { pasoActualDesde: "desc" },
      select: {
        id: true,
        iniciadoPorId: true,
        asignadoAId: true,
        pasoActualId: true,
        pasoActualDesde: true,
        flujo: { select: { nombre: true } },
        pasoActual: { select: { nombre: true, slaDiasHabiles: true, asignacion: true, cargoClave: true } },
        ejecuciones: { orderBy: { completadoEn: "desc" }, take: 1, select: { responsableId: true, responsable: { select: { nombre: true } } } },
        ...SELECT_OBJETIVO_FLUJO,
      },
    });
    if (!i?.pasoActual || !i.pasoActualDesde) return null;
    const objetivo = objetivoDeInstancia(i);
    if (!objetivo.abierto) return null;
    const usuarioIds = (await responsablesDelPaso(i.pasoActual, i, objetivo)).filter((id) => id !== actorId);
    if (usuarioIds.length === 0) return null;
    const termino = estadoTerminoPaso(i.pasoActualDesde, i.pasoActual.slaDiasHabiles, await getCalendarioLaboral(), new Date());
    return {
      ...mensajePasoAsignado(
        {
          paso: i.pasoActual.nombre,
          flujo: i.flujo.nombre,
          expediente: objetivo.etiqueta,
          objeto: objetivo.asunto,
          vence: termino ? formatearFechaLarga(termino.limite) : null,
          quien: i.ejecuciones[0]?.responsable?.nombre ?? null,
        },
        objetivo.href
      ),
      evento: "FLUJO_PASO_ASIGNADO",
      modulo: "GECON",
      clave: `paso-asignado:${i.id}:${i.pasoActualId}:${i.pasoActualDesde.toISOString()}`,
      usuarioIds,
    };
  });
}
