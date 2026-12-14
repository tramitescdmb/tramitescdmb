import { db } from "@/lib/db";
import { procesarAlertasCorreo, type AmbitoAlertas } from "@/lib/alertas-correo";
import { esperaJornada, procesarColaCorreo } from "@/lib/avisos-correo";
import { AVISOS_FUERA_DE_JORNADA } from "@/lib/jornada-avisos";
import { registrarEjecucion } from "@/lib/procesos-programados";

/** Proceso que registra cada resumen de alertas (el del SIC y el de GECON). */
export const PROCESO_RESUMEN: Record<AmbitoAlertas, string> = { SIC: "alertas-correo", GECON: "alertas-correo-gecon" };

/**
 * Al comenzar la jornada hábil envía lo que esperaba fuera de ella: los correos de la cola y el resumen diario de
 * alertas que no salió (fin de semana, festivo, madrugada o mediodía). Se llama cada 10 minutos; fuera de la jornada
 * no hace nada. El resumen se vuelve a armar con lo vigente: lo que ya no aplique no se envía.
 */
export async function despacharAvisosAplazados(): Promise<Record<string, unknown>> {
  if (await esperaJornada()) return { enJornada: false };
  const r: Record<string, unknown> = { enJornada: true };
  const vencidos = await db.correoEnviado.count({ where: { estado: "REINTENTO", proximoIntento: { lte: new Date() } } });
  if (vencidos > 0) r.cola = await procesarColaCorreo({ limite: 60, presupuestoMs: 120_000 });
  for (const ambito of ["SIC", "GECON"] as const) {
    const proceso = PROCESO_RESUMEN[ambito];
    const ultima = await db.ejecucionProceso.findFirst({ where: { proceso }, orderBy: { inicio: "desc" }, select: { resumen: true } });
    if (ultima?.resumen?.includes(AVISOS_FUERA_DE_JORNADA)) {
      r[proceso] = await registrarEjecucion(proceso, "programado", null, () => procesarAlertasCorreo({ ambito }));
    }
  }
  return r;
}
