// GECON · Fase postcontractual del CD-CPS, PR F: el cierre del expediente (decisiones del usuario del 9-dic-2026).
// - D3: la evaluación del proveedor (A-BS-FO133) la firman el supervisor y el contratista (corrección del usuario, 9-dic).
// - D4: el acta de cierre del expediente (A-BS-FO134) la prepara Contratación y la firma el Jefe de Contratación. Corregida
//   el 10-dic-2026 (usuario): las garantías ya no impiden el cierre; si SECOP II muestra una póliza vigente, la ficha avisa.
// - D2: sin terminación anticipada, la prestación de servicios no requiere liquidación (ya lo aplica liquidacion.ts); la
//   ficha lo dice en Postcontractual.
// Solo para los contratos con informe del mes (CD-CPS), como el resto de la fase.

export const CODIGO_FO133 = "A-BS-FO133";
export const CODIGO_FO134 = "A-BS-FO134";

export type FirmanteCierre = "SUPERVISOR" | "CONTRATISTA" | "JEFE_CONTRATACION";
export type FirmaDelCierre = { quien: FirmanteCierre; rol: "FIRMA" | "VISTO_BUENO" };

/** Las firmas que GECON pide solo al cargar un documento de cierre del CD-CPS, en su turno (D3 y D4). */
const FIRMAS_DEL_CIERRE: Record<string, readonly FirmaDelCierre[]> = {
  [CODIGO_FO133]: [
    { quien: "SUPERVISOR", rol: "FIRMA" },
    { quien: "CONTRATISTA", rol: "FIRMA" },
  ],
  [CODIGO_FO134]: [{ quien: "JEFE_CONTRATACION", rol: "FIRMA" }],
};

export function firmasDelCierre(codigo: string | null | undefined): readonly FirmaDelCierre[] {
  return (codigo && FIRMAS_DEL_CIERRE[codigo]) || [];
}

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/**
 * Las pólizas que el espejo de SECOP II muestra vigentes, para avisar en la ficha (D4 corregida, 10-dic-2026). No impiden el
 * cierre del CD-CPS:
 * - en prestación de servicios las garantías se piden solo si el estudio previo lo dice (Manual A-BS-MA01, contenido del
 *   estudio previo; A-BS-PR29, act. 26; A-BS-FO80, n.º 37: «si aplica»);
 * - para cerrar el expediente solo deben estar vencidas las de calidad, estabilidad y mantenimiento (Manual A-BS-MA01, cap.
 *   10; Decreto 1082 de 2015, art. 2.2.1.1.2.4.3), no la de cumplimiento;
 * - los datos abiertos de SECOP II no dicen qué amparos trae la póliza («Contrato de Seguro», «No Definido»), así que el
 *   Jefe de Contratación la revisa en SECOP II.
 * No cuentan las rechazadas, anuladas o canceladas, ni las que no tienen fecha de fin.
 */
export function polizasVigentes(filas: unknown, hoy: Date): string[] {
  if (!Array.isArray(filas)) return [];
  const hoyIso = hoy.toISOString().slice(0, 10);
  return (filas as Record<string, unknown>[]).flatMap((f) => {
    const fin = texto(f?.fechafinpoliza).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fin) || fin < hoyIso) return [];
    if (/rechaz|anulad|cancelad/i.test(texto(f.estado))) return [];
    const que = [texto(f.tipopoliza), texto(f.subtipopoliza)].filter((t) => t && !/^no definido$/i.test(t)).join(", ");
    const numero = texto(f.numeropoliza);
    return [`póliza${numero ? ` n.º ${numero}` : ""}${que ? ` (${que})` : ""} vigente hasta el ${fin}`];
  });
}
