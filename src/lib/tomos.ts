/**
 * Conformación de tomos de un expediente (carpeta N de N). Los documentos se reparten en el orden del índice y un
 * documento nunca se parte: un tomo se cierra cuando el documento siguiente haría pasar sus folios del máximo
 * configurado en la serie. Un documento que por sí solo supera el máximo forma su propio tomo. La foliación es
 * continua en todo el expediente. Sin máximo, el expediente es un solo tomo.
 */

export type TomoDeDocumento = { tomo: number; folioDesde: number; folioHasta: number };
export type ResumenTomo = { tomo: number; folioDesde: number; folioHasta: number; folios: number; documentos: number };

export function conformarTomos(
  documentos: { id: string; numeroFolios: number }[],
  maxFoliosPorTomo: number | null | undefined
): { porDocumento: Map<string, TomoDeDocumento>; tomos: ResumenTomo[] } {
  const max = maxFoliosPorTomo && maxFoliosPorTomo > 0 ? maxFoliosPorTomo : null;
  const porDocumento = new Map<string, TomoDeDocumento>();
  const tomos: ResumenTomo[] = [];
  let folio = 0;
  for (const d of documentos) {
    const folios = Math.max(1, d.numeroFolios);
    let actual = tomos[tomos.length - 1];
    if (!actual || (max !== null && actual.documentos > 0 && actual.folios + folios > max)) {
      actual = { tomo: tomos.length + 1, folioDesde: folio + 1, folioHasta: folio, folios: 0, documentos: 0 };
      tomos.push(actual);
    }
    const desde = folio + 1;
    folio += folios;
    actual.folios += folios;
    actual.documentos += 1;
    actual.folioHasta = folio;
    porDocumento.set(d.id, { tomo: actual.tomo, folioDesde: desde, folioHasta: folio });
  }
  return { porDocumento, tomos };
}

export const etiquetaTomo = (tomo: number, total: number) => `Tomo ${tomo} de ${total}`;
