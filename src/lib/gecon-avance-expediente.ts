/**
 * GECON · Paso actual del expediente: los pasos del flujo (hechos, el actual y los que faltan) y de quién es el turno en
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

/**
 * A qué parte del expediente lleva cada paso del flujo del CD-CPS en «Paso actual» (23-dic-2026): al documento del
 * A-BS-FO80 que se trabaja en ese paso o al grupo de documentos; null si el paso no tiene documento propio (se va al flujo).
 */
type DestinoPaso = { fo80: number } | { grupo: string } | { ancla: string };

const DESTINO_POR_PASO: readonly [RegExp, DestinoPaso][] = [
  [/^validar la documentacion/, { grupo: "UNIDAD_GESTORA" }],
  [/^solicitar certificado del paa/, { fo80: 7 }],
  [/^certificar existencia en el paa/, { fo80: 8 }],
  [/^expedir el cdp/, { fo80: 9 }],
  [/^elaborar el analisis del sector/, { fo80: 4 }],
  [/^elaborar estudio previo/, { fo80: 10 }],
  // Revisa el análisis (n.º 4), el estudio previo (n.º 10) y el anexo a la invitación (n.º 11): el grupo de Contratación.
  [/^revisar y aprobar analisis/, { grupo: "CONTRATACION" }],
  [/^publicar la invitacion/, { fo80: 11 }],
  [/^propuesta y aceptacion/, { grupo: "OFERENTE" }],
  [/^verificar la propuesta/, { grupo: "OFERENTE" }],
  [/^evaluar idoneidad/, { fo80: 32 }],
  [/^revisar acta de idoneidad/, { fo80: 32 }],
  // Número y fecha se escriben en «Editar datos» del encabezado; el proceso de SECOP II se enlaza en su bloque (28-dic-2026).
  [/^asignar numero y fecha/, { ancla: "datos-contrato" }],
  [/^proceso y contrato electronico en secop/, { ancla: "secop-ii" }],
  [/^expedir el registro presupuestal/, { fo80: 36 }],
  [/^aprobar garantias/, { fo80: 37 }],
];

const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function destinoDelPaso(nombre: string): DestinoPaso | null {
  const n = sinTildes(nombre);
  return DESTINO_POR_PASO.find(([r]) => r.test(n))?.[1] ?? null;
}

export type AnclasDelChecklist = { porFo80: Readonly<Record<number, string>>; porGrupo: Readonly<Record<string, string>> };

/** El ancla del documento o grupo del paso, si está en el checklist que se ve; si no, null. */
export function anclaDelPaso(nombre: string, anclas: AnclasDelChecklist): string | null {
  const d = destinoDelPaso(nombre);
  if (!d) return null;
  if ("ancla" in d) return d.ancla;
  return "fo80" in d ? (anclas.porFo80[d.fo80] ?? null) : (anclas.porGrupo[d.grupo] ?? null);
}
