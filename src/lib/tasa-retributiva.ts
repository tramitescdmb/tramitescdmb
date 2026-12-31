/**
 * Cálculo de la tasa retributiva por vertimientos puntuales (Decreto 1553 de 2024, que modifica el
 * capítulo 7 del título 9 de la parte 2 del libro 2 del Decreto 1076 de 2015).
 *
 * Funciones puras: sirven en el servidor y en el navegador. Aquí no se consulta ni se cambia ningún valor
 * facturado; el liquidador solo aplica la fórmula a los datos que se escriben en el formulario.
 *
 *   valor del punto = Σ (carga del periodo × factor regional × tarifa mínima)   para DBO5 y SST
 *   factor regional = (variable ambiental + variable socioeconómica) − variable económica, entre 1,00 y 5,50
 */

/** Redondeo al más cercano, sin el error de los decimales binarios (1,005 a dos decimales da 1,01). */
export function redondear(valor: number, decimales = 2): number {
  const f = 10 ** decimales;
  return Math.round(valor * f + Math.sign(valor) * 1e-7) / f;
}

export type Tramo = { etiqueta: string; coeficiente: number };

/** Índice de calidad del agua (ICA) del punto de monitoreo de la corriente. */
export function coeficienteCica(ica: number): number {
  if (ica <= 0.25) return 5.5;
  if (ica <= 0.5) return 4;
  if (ica <= 0.7) return 2.8;
  if (ica <= 0.9) return 1.6;
  return 1;
}

/** Relación entre el caudal vertido y el caudal de la corriente. */
export function coeficienteCr(caudalVertido: number, caudalRio: number): number {
  const r = caudalRio > 0 ? caudalVertido / caudalRio : Infinity;
  if (r <= 0.2) return 1;
  if (r <= 0.4) return 2.12;
  if (r <= 0.6) return 3.25;
  if (r <= 0.8) return 4.37;
  return 5.5;
}

/** Biodegradabilidad: relación DBO5/DQO del vertimiento, a dos decimales. */
export function coeficienteCb(dbo5: number, dqo: number): number {
  const r = dqo > 0 ? redondear(dbo5 / dqo) : 0;
  if (r > 0.6) return 1;
  if (r > 0.4) return 2.5;
  if (r > 0.2) return 4;
  return 5.5;
}

/** Categoría del municipio. */
export const CATEGORIAS_MUNICIPIO: Tramo[] = [
  { etiqueta: "Especial", coeficiente: 5.5 },
  { etiqueta: "Primera", coeficiente: 4.75 },
  { etiqueta: "Segunda", coeficiente: 4 },
  { etiqueta: "Tercera", coeficiente: 3.25 },
  { etiqueta: "Cuarta", coeficiente: 2.5 },
  { etiqueta: "Quinta", coeficiente: 1.75 },
  { etiqueta: "Sexta", coeficiente: 1 },
];

/** Necesidades básicas insatisfechas (NBI) del municipio. */
export const RANGOS_NBI: Tramo[] = [
  { etiqueta: "Hasta 20 %", coeficiente: 5.5 },
  { etiqueta: "Más de 20 y hasta 40 %", coeficiente: 4.37 },
  { etiqueta: "Más de 40 y hasta 60 %", coeficiente: 3.25 },
  { etiqueta: "Más de 60 y hasta 80 %", coeficiente: 2.12 },
  { etiqueta: "Más de 80 %", coeficiente: 1 },
];

/** Avance (0 a 100 %) de las inversiones del prestador del servicio de alcantarillado. */
export function coeficienteAvance(porcentaje: number): number {
  if (porcentaje <= 20) return 0;
  if (porcentaje <= 40) return 0.25;
  if (porcentaje <= 60) return 0.5;
  if (porcentaje <= 80) return 0.75;
  return 1;
}

export type Avances = { cci: number; cev: number; cds: number; ccs: number };
export const SIN_AVANCES: Avances = { cci: 0, cev: 0, cds: 0, ccs: 0 };

export const variableAmbiental = (cica: number, cr: number, cb: number) => 0.16 * cica + 0.16 * cr + 0.48 * cb;
export const variableSocioeconomica = (ccm: number, cnbi: number) => 0.1 * ccm + 0.1 * cnbi;
/** Recibe los coeficientes de avance (0 a 1), no los porcentajes. */
export const variableEconomica = (c: Avances) => 0.25 * c.cci + 0.25 * c.cev + 0.1 * c.cds + 0.4 * c.ccs;

export const FACTOR_MINIMO = 1;
export const FACTOR_MAXIMO = 5.5;

export function factorRegional(va: number, vs: number, ve: number): number {
  return redondear(Math.min(FACTOR_MAXIMO, Math.max(FACTOR_MINIMO, va + vs - ve)));
}

/** Tarifas mínimas en pesos por kilogramo con las que se facturó cada año. */
export const TARIFAS: Record<number, { dbo5: number; sst: number }> = { 2025: { dbo5: 215.84, sst: 92.29 } };

/** kg/día = L/s × mg/L × 0,0036 × horas de vertimiento al día. */
export const cargaDiaria = (caudal: number, concentracion: number, horas: number) => caudal * concentracion * 0.0036 * horas;

/** Valor de un parámetro: la tarifa con factor regional se redondea al centavo antes de multiplicar. */
export const valorParametro = (carga: number, factor: number, tarifa: number) => redondear(carga * redondear(factor * tarifa));

export type MetodoCarga = "CARACTERIZACION" | "FACTOR";

export type EntradaLiquidacion = {
  metodo: MetodoCarga;
  meses: number;
  dias: number;
  horas: number;
  caudal: number;
  dbo5: number;
  sst: number;
  habitantes: number;
  /** Gramos por habitante al día. */
  factorHabitante: number;
  ica: number;
  caudalVertido: number;
  caudalRio: number;
  /** DBO5 y DQO del vertimiento, para la biodegradabilidad. */
  dbo5Relacion: number;
  dqo: number;
  ccm: number;
  cnbi: number;
  prestador: boolean;
  /** Porcentajes de avance, 0 a 100. */
  avances: Avances;
  tarifaDbo5: number;
  tarifaSst: number;
};

export type ResultadoLiquidacion = {
  cargaDbo5: number;
  cargaSst: number;
  cica: number;
  cr: number;
  cb: number;
  va: number;
  vs: number;
  ve: number;
  factor: number;
  valorDbo5: number;
  valorSst: number;
  valor: number;
};

export function liquidar(e: EntradaLiquidacion): ResultadoLiquidacion {
  const dias = e.meses * e.dias;
  const carga = (concentracion: number) =>
    redondear(e.metodo === "FACTOR" ? (e.habitantes * e.factorHabitante * dias) / 1000 : cargaDiaria(e.caudal, concentracion, e.horas) * dias);
  const cargaDbo5 = carga(e.dbo5);
  const cargaSst = carga(e.sst);
  const cica = coeficienteCica(e.ica);
  const cr = coeficienteCr(e.caudalVertido, e.caudalRio);
  const cb = coeficienteCb(e.dbo5Relacion, e.dqo);
  const va = variableAmbiental(cica, cr, cb);
  const vs = variableSocioeconomica(e.ccm, e.cnbi);
  const ve = e.prestador
    ? variableEconomica({
        cci: coeficienteAvance(e.avances.cci),
        cev: coeficienteAvance(e.avances.cev),
        cds: coeficienteAvance(e.avances.cds),
        ccs: coeficienteAvance(e.avances.ccs),
      })
    : 0;
  const factor = factorRegional(va, vs, ve);
  const valorDbo5 = valorParametro(cargaDbo5, factor, e.tarifaDbo5);
  const valorSst = valorParametro(cargaSst, factor, e.tarifaSst);
  return { cargaDbo5, cargaSst, cica, cr, cb, va, vs, ve, factor, valorDbo5, valorSst, valor: redondear(valorDbo5 + valorSst) };
}

/** Rangos del factor regional con los que se agrupan los puntos en el tablero. */
export const RANGOS_FACTOR = [
  { clave: "1", etiqueta: "1,00 a 1,99", desde: 0, hasta: 2 },
  { clave: "2", etiqueta: "2,00 a 2,99", desde: 2, hasta: 3 },
  { clave: "3", etiqueta: "3,00 a 3,99", desde: 3, hasta: 4 },
  { clave: "4", etiqueta: "4,00 a 5,50", desde: 4, hasta: 99 },
] as const;

export const fijo = (v: number, dec = 2) => v.toLocaleString("es-CO", { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const numero = (v: number, dec = 2) => v.toLocaleString("es-CO", { maximumFractionDigits: dec });
export const pesos = (v: number) => `$${fijo(v)}`;
export const pesosEnteros = (v: number) => `$${Math.round(v).toLocaleString("es-CO")}`;
export function pesosCortos(v: number): string {
  return v >= 1_000_000 ? `$${numero(v / 1_000_000, v >= 100_000_000 ? 0 : 1)} millones` : pesosEnteros(v);
}
