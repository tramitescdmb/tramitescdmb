/**
 * GECON · En qué va el expediente: los pasos del flujo (hechos, el actual y los que faltan) y de quién es el turno en
 * las firmas pendientes (22-dic-2026). Funciones puras; la vista está en components/gecon/AvanceExpediente.tsx.
 */

export type EstadoPasoAvance = "HECHO" | "ACTUAL" | "PENDIENTE";

export type PasoAvance = { id: string; nombre: string; estado: EstadoPasoAvance };

/** Los pasos del flujo en orden, sin el de fin, marcados como hechos, el actual o pendientes. */
export function pasosDelFlujo(
  pasos: readonly { id: string; orden: number; nombre: string; tipo: string }[],
  pasoActualId: string | null,
  hechosIds: readonly string[]
): PasoAvance[] {
  const hechos = new Set(hechosIds);
  return [...pasos]
    .filter((p) => p.tipo !== "FIN")
    .sort((a, b) => a.orden - b.orden)
    .map((p) => ({ id: p.id, nombre: p.nombre, estado: p.id === pasoActualId ? "ACTUAL" : hechos.has(p.id) ? "HECHO" : "PENDIENTE" }));
}

export type SolicitudParaTurno = { rol: string; orden: number; estado: string; nombre: string };
export type DocumentoParaTurno = { id: string; nombre: string; solicitudes: readonly SolicitudParaTurno[] };
export type TurnoDeFirma = { documentoId: string; documento: string; turno: { nombre: string; rol: string }[]; despues: string[] };

/**
 * Por documento con firmas o vistos buenos pendientes: a quién le toca ahora (nadie con una firma anterior pendiente,
 * igual que puedeActuarSolicitud) y quiénes siguen después.
 */
export function turnosDeFirma(docs: readonly DocumentoParaTurno[]): TurnoDeFirma[] {
  return docs.flatMap((d) => {
    const pendientes = d.solicitudes.filter((s) => s.estado === "PENDIENTE" && (s.rol === "FIRMA" || s.rol === "VISTO_BUENO"));
    if (pendientes.length === 0) return [];
    const puede = (s: SolicitudParaTurno) => !pendientes.some((o) => o.rol === "FIRMA" && o.orden < s.orden);
    const turno = pendientes.filter(puede).map((s) => ({ nombre: s.nombre, rol: s.rol }));
    const despues = pendientes.filter((s) => !puede(s)).sort((a, b) => a.orden - b.orden).map((s) => s.nombre);
    return [{ documentoId: d.id, documento: d.nombre, turno, despues }];
  });
}
