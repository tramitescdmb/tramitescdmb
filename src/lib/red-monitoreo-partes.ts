/**
 * Toda lectura de la Red de monitoreo tiene las mismas tres partes, encadenadas: qué muestran los datos, qué quiere decir
 * («Por lo anterior…») y qué seguimiento corresponde («En consecuencia…»).
 */
export type Partes = { resultado: string; significado: string; seguimiento: string };

export const partes = (resultado: string, significado: string, seguimiento: string): Partes => ({ resultado, significado, seguimiento });

/** Las tres partes con sus enlaces puestos: el significado y el seguimiento se escriben sin ellos. */
export const encadenadas = (resultado: string, significado: string, seguimiento: string): Partes => partes(resultado, `Por lo anterior, ${significado}`, `En consecuencia, ${seguimiento}`);

/** Las tres partes en un solo texto, para lo que no admite formato: archivos y pruebas. */
export const enTexto = (p: Partes) => `Resultado. ${p.resultado} Significado. ${p.significado} Seguimiento. ${p.seguimiento}`;

/** Con un periodo que ya pasó no se sugiere actuar con esas cifras. */
export const SEGUIMIENTO_PASADO = "En consecuencia, estas cifras sirven de comparación; las visitas se programan con los últimos datos.";

/** La misma lectura en un informe: el resultado son los hechos del periodo, uno por viñeta. */
export type LecturaInforme = { resultado: string[]; significado: string; seguimiento: string };
export const informe = (resultado: string[], significado: string, seguimiento: string): LecturaInforme => ({ resultado, significado, seguimiento });
