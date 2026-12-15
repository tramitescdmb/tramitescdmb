/**
 * Enlaces de los indicadores del Panel de control del SGDEA. Todos agregan `panel=1`, que hace que la
 * bandeja o el listado de expedientes se abran como lista simple (sin su propio tablero de indicadores).
 */

export const PARAM_PANEL = "panel";

export function enlacePanel(ruta: string, filtros: Record<string, string | undefined> = {}): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) if (v) params.set(k, v);
  params.set(PARAM_PANEL, "1");
  return `${ruta}?${params.toString()}`;
}

/** Primer y último día del mes en curso (AAAA-MM-DD, UTC, igual que los conteos «del mes» del panel). */
export function rangoMesEnCurso(): { desde: string; hasta: string } {
  const hoy = new Date();
  const inicio = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));
  const fin = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + 1, 0));
  return { desde: inicio.toISOString().slice(0, 10), hasta: fin.toISOString().slice(0, 10) };
}
