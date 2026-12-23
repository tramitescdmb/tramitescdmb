/**
 * GECON · A qué casilla con registro pertenece un documento y cuáles registros faltan por diligenciar (23-dic-2026). Aparte de
 * gecon-registros-hv.ts para que este último se pueda usar en el navegador.
 */
import { ranuraDeDocumento } from "@/lib/gecon-solicitud";
import { datosDelRegistro, esRanuraConRegistro, type RanuraConRegistro } from "@/lib/gecon-registros-hv";

/** La casilla con registro de un documento, o null si no es de educación, idiomas o experiencia. */
export function ranuraConRegistroDe(doc: { categoria: string | null; requisito: { nombre: string; codigoFormato: string | null } | null }): RanuraConRegistro | null {
  const clave = ranuraDeDocumento(doc)?.clave;
  return esRanuraConRegistro(clave) ? clave : null;
}

/** Los registros de educación, idiomas o experiencia sin sus datos, de un expediente o solicitud (para radicar y validar). */
export function registrosSinDatos<T extends { categoria: string | null; requisito: { nombre: string; codigoFormato: string | null } | null; datosSoporte: unknown; estadoValidacion: string }>(
  docs: readonly T[]
): T[] {
  return docs.filter((d) => {
    if (d.estadoValidacion === "RECHAZADO") return false;
    const ranura = ranuraConRegistroDe(d);
    return ranura !== null && datosDelRegistro(ranura, d.datosSoporte) === null;
  });
}
