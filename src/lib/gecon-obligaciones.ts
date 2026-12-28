// GECON · Obligaciones del contratista y evidencias del mes (CD-CPS), decisiones del usuario del 28-dic-2026:
// - El supervisor registra las obligaciones específicas del contrato con el acta de inicio (normalmente 6 o 7). Después
//   de enviado el primer informe solo las cambia el Jefe de Contratación (con una modificación del contrato).
// - Cada mes el contratista carga en GECON las evidencias de cada obligación (hasta 10 MB por archivo) o la marca «sin
//   actividad» con una nota. GECON arma con ellas el ZIP, una carpeta por obligación, que el contratista carga en SECOP II
//   con la cuenta de cobro; así las evidencias quedan también en la Corporación.

/** Tope por archivo de evidencia. */
export const TOPE_EVIDENCIA_MB = 10;
export const TOPE_EVIDENCIA_BYTES = TOPE_EVIDENCIA_MB * 1024 * 1024;
/** Aviso cuando el ZIP del mes pesa mucho para cargarlo en SECOP II. */
export const AVISO_ZIP_MB = 50;
export const MAX_OBLIGACIONES = 30;
export const LARGO_MINIMO_OBLIGACION = 10;
export const LARGO_MAXIMO_OBLIGACION = 3000;
export const LARGO_MINIMO_NOTA = 10;

/** Limpia la lista que escribe el supervisor: sin vacías; error si alguna es muy corta o muy larga, o si son demasiadas. */
export function normalizarObligaciones(textos: unknown): { obligaciones: string[] } | { error: string } {
  if (!Array.isArray(textos)) return { error: "Escriba las obligaciones del contrato." };
  const limpias = textos.map((t) => (typeof t === "string" ? t.replace(/\s+/g, " ").trim() : "")).filter(Boolean);
  if (limpias.length === 0) return { error: "Escriba al menos una obligación." };
  if (limpias.length > MAX_OBLIGACIONES) return { error: `Son más de ${MAX_OBLIGACIONES} obligaciones: revise la lista.` };
  const corta = limpias.findIndex((t) => t.length < LARGO_MINIMO_OBLIGACION);
  if (corta >= 0) return { error: `La obligación n.º ${corta + 1} es muy corta: escríbala como está en el contrato.` };
  const larga = limpias.findIndex((t) => t.length > LARGO_MAXIMO_OBLIGACION);
  if (larga >= 0) return { error: `La obligación n.º ${larga + 1} pasa de ${LARGO_MAXIMO_OBLIGACION} caracteres.` };
  return { obligaciones: limpias };
}

export type ObligacionDelMes = { id: string; orden: number; texto: string };
export type EvidenciaDelMes = { obligacionId: string; storagePath: string | null; sinActividad: boolean };

/** Qué obligación no tiene todavía evidencia ni «sin actividad» este mes (para enviar el informe). */
export function faltantesEvidencias(obligaciones: ObligacionDelMes[], evidencias: EvidenciaDelMes[]): string[] {
  if (obligaciones.length === 0) return ["las obligaciones del contrato (las registra el supervisor en el expediente)"];
  return obligaciones
    .filter((o) => !evidencias.some((e) => e.obligacionId === o.id && (e.storagePath || e.sinActividad)))
    .map((o) => `las evidencias de la obligación n.º ${o.orden} (o marcarla «sin actividad»)`);
}

/** Nombre de la carpeta de una obligación dentro del ZIP: «01 - Apoyar la administración de…». */
export function carpetaObligacion(orden: number, texto: string, max = 60): string {
  const limpio = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ,.()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const corto = limpio.length > max ? limpio.slice(0, max).replace(/[\s,.-]+$/, "") : limpio;
  return `${String(orden).padStart(2, "0")} - ${corto || "Obligacion"}`;
}

/** Nombre de archivo sin repetir dentro de una carpeta: «foto.jpg», «foto (2).jpg»… */
export function nombreSinRepetir(nombre: string, usados: Set<string>): string {
  const limpio = nombre.replace(/[\\/:*?"<>|]/g, "_").trim() || "archivo";
  if (!usados.has(limpio.toLowerCase())) {
    usados.add(limpio.toLowerCase());
    return limpio;
  }
  const punto = limpio.lastIndexOf(".");
  const base = punto > 0 ? limpio.slice(0, punto) : limpio;
  const ext = punto > 0 ? limpio.slice(punto) : "";
  for (let n = 2; ; n++) {
    const candidato = `${base} (${n})${ext}`;
    if (!usados.has(candidato.toLowerCase())) {
      usados.add(candidato.toLowerCase());
      return candidato;
    }
  }
}

/** Índice del ZIP: cada obligación con sus archivos o su nota de «sin actividad». */
export function indiceEvidencias(
  encabezado: { contrato: string; contratista: string; mes: string },
  obligaciones: ObligacionDelMes[],
  evidencias: { obligacionId: string; nombre: string | null; sinActividad: boolean; nota: string | null }[]
): string {
  const lineas = [
    "EVIDENCIAS DEL INFORME DEL MES",
    `Contrato: ${encabezado.contrato}`,
    `Contratista: ${encabezado.contratista}`,
    `Mes: ${encabezado.mes}`,
    "",
  ];
  for (const o of obligaciones) {
    lineas.push(`${o.orden}. ${o.texto}`);
    const suyas = evidencias.filter((e) => e.obligacionId === o.id);
    const sin = suyas.find((e) => e.sinActividad);
    if (sin) lineas.push(`   Sin actividad este mes: ${sin.nota ?? ""}`);
    for (const e of suyas.filter((x) => !x.sinActividad)) lineas.push(`   - ${e.nombre ?? "archivo"}`);
    if (suyas.length === 0) lineas.push("   (sin evidencias)");
    lineas.push("");
  }
  lineas.push("Generado por GECON (SIC CDMB).");
  return lineas.join("\r\n");
}
