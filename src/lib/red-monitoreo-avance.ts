import { parametroDe } from "@/lib/red-monitoreo";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { corrienteDe, cumplimiento, tramoDe } from "@/lib/red-monitoreo-rios";
import { lista, plural } from "@/lib/red-monitoreo-formato";

/**
 * Avance de la calidad del agua entre dos campañas: el porcentaje de resultados que cumplen el objetivo de calidad, antes y ahora.
 * Solo se comparan los mismos puntos y los mismos parámetros en las dos fechas; si no, el cambio sería de la muestra y no del agua.
 */
export const ACTUAL = "actual";
/** Puntos porcentuales desde los que se habla de un cambio, y resultados que hacen falta en cada fecha. Son criterios del SIC. */
export const CAMBIO = 10;
export const MINIMO = 5;

/** [cumplen, evaluados] de un parámetro en un periodo. */
type Conteo = [number, number];
export type PuntoAvance = { id: string; codigo: string; nombre: string; municipio: string | null; lat: number; lon: number; corriente: string; /** Por periodo (un año, o «actual») y parámetro. */ periodos: Record<string, Record<string, Conteo>> };
export type Avance = { puntos: PuntoAvance[]; /** Años anteriores con muestras, del más antiguo al más reciente. */ anios: string[]; /** Lo que se compara con ellos, en palabras. */ actual: string };

export type Sentido = "mejora" | "igual" | "desmejora" | "poco";
export const SENTIDOS: Record<Sentido, { nombre: string; varias: string; fondo: string; criterio: string }> = {
  mejora: { nombre: "Mejoró", varias: "Mejoraron", fondo: "#5fb98a", criterio: `El cumplimiento subió ${CAMBIO} puntos porcentuales o más, y el número de resultados respalda la diferencia` },
  igual: { nombre: "Sin diferencia demostrada", varias: "Sin diferencia demostrada", fondo: "#f6d96b", criterio: `Cambió menos de ${CAMBIO} puntos porcentuales, o los resultados son pocos para distinguirlo de la variación entre muestras` },
  desmejora: { nombre: "Desmejoró", varias: "Desmejoraron", fondo: "#e9825f", criterio: `El cumplimiento bajó ${CAMBIO} puntos porcentuales o más, y el número de resultados respalda la diferencia` },
  poco: { nombre: "Datos insuficientes", varias: "Datos insuficientes", fondo: "#b9b3a5", criterio: `Menos de ${MINIMO} resultados comparables en alguna de las dos fechas` },
};
export const ORDEN_SENTIDO: Sentido[] = ["mejora", "igual", "desmejora", "poco"];

export type Cambio = { antes: Conteo; ahora: Conteo; /** Puntos porcentuales. */ cambio: number; sentido: Sentido; parametros: { codigo: string; nombre: string; antes: Conteo; ahora: Conteo; cambio: number }[] };
/**
 * Prueba exacta de Fisher, a dos lados: la probabilidad de una diferencia como la observada, o mayor, si el cumplimiento fuera el mismo en
 * las dos fechas. Sirve con pocos resultados, donde una diferencia de 10 puntos puede ser una sola muestra.
 */
export function fisher([a, n1]: Conteo, [b, n2]: Conteo): number {
  const logFactorial = Array.from({ length: n1 + n2 + 1 }, () => 0);
  for (let i = 2; i < logFactorial.length; i++) logFactorial[i] = logFactorial[i - 1] + Math.log(i);
  const combinar = (n: number, k: number) => logFactorial[n] - logFactorial[k] - logFactorial[n - k];
  const cumplen = a + b;
  const probabilidad = (x: number) => Math.exp(combinar(n1, x) + combinar(n2, cumplen - x) - combinar(n1 + n2, cumplen));
  const observada = probabilidad(a) * (1 + 1e-7);
  let p = 0;
  for (let x = Math.max(0, cumplen - n2); x <= Math.min(n1, cumplen); x++) if (probabilidad(x) <= observada) p += probabilidad(x);
  return Math.min(1, p);
}
/** Por debajo de esta probabilidad la diferencia se da por demostrada. */
export const CONFIANZA_AVANCE = 0.05;

export const parte = ([cumplen, total]: Conteo) => (cumplen / total) * 100;

function comparar(pares: { codigo: string; antes: Conteo; ahora: Conteo }[]): Cambio | null {
  if (!pares.length) return null;
  const sumar = (xs: typeof pares) => {
    const suma = (k: "antes" | "ahora") => xs.reduce<Conteo>((t, x) => [t[0] + x[k][0], t[1] + x[k][1]], [0, 0]);
    const [antes, ahora] = [suma("antes"), suma("ahora")];
    return { antes, ahora, cambio: parte(ahora) - parte(antes) };
  };
  const total = sumar(pares);
  const parametros = [...Map.groupBy(pares, (x) => x.codigo)].map(([codigo, xs]) => ({ codigo, nombre: parametroDe("MDC", codigo)?.nombre ?? codigo, ...sumar(xs) })).sort((a, b) => b.cambio - a.cambio);
  const sentido: Sentido = Math.min(total.antes[1], total.ahora[1]) < MINIMO ? "poco" : Math.abs(total.cambio) < CAMBIO || fisher(total.antes, total.ahora) >= CONFIANZA_AVANCE ? "igual" : total.cambio > 0 ? "mejora" : "desmejora";
  return { ...total, sentido, parametros };
}

const pares = (p: PuntoAvance, base: string) => Object.entries(p.periodos[base] ?? {}).flatMap(([codigo, antes]) => {
  const ahora = p.periodos[ACTUAL]?.[codigo];
  return ahora ? [{ codigo, antes, ahora }] : [];
});

export const avancePunto = (p: PuntoAvance, base: string) => comparar(pares(p, base));

export type AvanceCorriente = Cambio & { corriente: string; puntos: (Cambio & { punto: PuntoAvance })[] };
/** Cada corriente con puntos en las dos fechas, de la que más desmejoró a la que más mejoró. Al final, las que no tienen con qué concluir. */
export function avanceCorrientes(puntos: PuntoAvance[], base: string): AvanceCorriente[] {
  return [...Map.groupBy(puntos, (p) => p.corriente)].flatMap(([corriente, suyos]) => {
    const c = comparar(suyos.flatMap((p) => pares(p, base)));
    if (!c) return [];
    const detalle = suyos.flatMap((punto) => { const x = avancePunto(punto, base); return x ? [{ ...x, punto }] : []; }).sort((a, b) => corrienteDe(a.punto.codigo).orden - corrienteDe(b.punto.codigo).orden || a.cambio - b.cambio);
    return [{ ...c, corriente, puntos: detalle }];
  }).sort((a, b) => Number(a.sentido === "poco") - Number(b.sentido === "poco") || a.cambio - b.cambio);
}

/** Todo el lugar junto. */
export const avanceTotal = (puntos: PuntoAvance[], base: string) => comparar(puntos.flatMap((p) => pares(p, base)));

/** Los años que tienen al menos un punto comparable. */
export const aniosComparables = (a: Avance) => a.anios.filter((y) => a.puntos.some((p) => pares(p, y).length));

type Muestra = { parametro: string; valor: number; menorQue: boolean; periodos: string[] };
/** Los conteos de un punto. Vacío si su tramo no tiene objetivos. */
export function contarPeriodos(codigo: string, muestras: Muestra[]): PuntoAvance["periodos"] {
  const r: PuntoAvance["periodos"] = {};
  const tramo = tramoDe(codigo);
  for (const [parametro, objetivo] of Object.entries(tramo?.objetivos ?? {})) {
    const propias = muestras.filter((m) => m.parametro === parametro);
    for (const periodo of new Set(propias.flatMap((m) => m.periodos))) {
      const { cumplen, total } = cumplimiento(propias.filter((m) => m.periodos.includes(periodo)), objetivo);
      if (total) (r[periodo] ??= {})[parametro] = [cumplen, total];
    }
  }
  return r;
}

/** Los puntos del mapa con el color de su cambio. */
export const puntosDeAvance = (puntos: PuntoAvance[], base: string): PuntoPanorama[] => puntos.flatMap((p) => {
  const c = avancePunto(p, base);
  if (!c) return [];
  const { nombre, fondo } = SENTIDOS[c.sentido];
  return [{ id: p.id, codigo: p.codigo, nombre: p.nombre, red: "MDC" as const, lat: p.lat, lon: p.lon, municipio: p.municipio, valor: textoCambio(c), medido: parte(c.ahora), fecha: "", categoria: { nombre, fondo, texto: "#1c1917" }, rotulo: "Cumplimiento" }];
});

const pct = (c: Conteo) => `${Math.floor(parte(c))} %`;
export const textoCambio = (c: Pick<Cambio, "antes" | "ahora">) => `${pct(c.antes)} a ${pct(c.ahora)}`;
/** «1 de 8 a 0 de 4»: el porcentaje no dice con cuántos resultados se calculó. */
export const textoConteo = (c: Pick<Cambio, "antes" | "ahora">) => `${c.antes.join(" de ")} a ${c.ahora.join(" de ")}`;
/** Con los porcentajes que se ven en pantalla, para que la resta cuadre. */
export const puntosDe = (c: Pick<Cambio, "antes" | "ahora">) => Math.floor(parte(c.ahora)) - Math.floor(parte(c.antes));
export const conSigno = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;

/** Qué quiere decir la comparación de un lugar. */
export function interpretarAvance(lugar: string, puntos: PuntoAvance[], base: string, actual: string): string[] {
  const total = avanceTotal(puntos, base);
  if (!total) return [`Ningún punto de ${lugar} tiene en las dos fechas los mismos parámetros: no se puede establecer si el agua mejoró.`];
  const corrientes = avanceCorrientes(puntos, base);
  const de = (s: Sentido) => corrientes.filter((c) => c.sentido === s);
  const [mejor, peor] = [de("mejora").at(-1), de("desmejora")[0]];
  const por = (c: AvanceCorriente, sube: boolean) => { const p = sube ? c.parametros[0] : c.parametros.at(-1)!; return p.cambio === 0 ? "" : ` El parámetro que más ${sube ? "mejoró" : "desmejoró"} fue ${p.nombre}: de ${textoCambio(p)} de cumplimiento (${textoConteo(p)} resultados).`; };
  const completas = corrientes.filter((c) => c.sentido !== "poco" && c.ahora[0] === c.ahora[1]).map((c) => c.corriente);
  const comparados = corrientes.reduce((t, c) => t + c.puntos.length, 0);
  return [
    `Se ${comparados === 1 ? "compara" : "comparan"} ${plural(comparados, "punto muestreado", "puntos muestreados")} en las dos fechas.`,
    ...(mejor ? [`La mayor mejora está en ${mejor.corriente}.${por(mejor, true)}`] : ["Ninguna corriente tiene una mejora demostrada."]),
    ...(peor ? [`La mayor desmejora está en ${peor.corriente}.${por(peor, false)}`] : ["Ninguna corriente tiene una desmejora demostrada."]),
    ...(de("poco").length ? [`${lista(de("poco").map((c) => c.corriente))}: faltan resultados para concluir.`] : []),
    ...(completas.length ? [`${lista(completas)} ${completas.length === 1 ? "cumple" : "cumplen"} todos los resultados comparados en ${actual}.`] : []),
    "Cada año tiene pocas muestras, tomadas en meses distintos, y la lluvia cambia los resultados. Por eso la causa de un cambio se verifica en campo.",
  ];
}

/** Lo mismo, en un punto. */
export function interpretarPuntoAvance(p: PuntoAvance, base: string, actual: string): string[] {
  const c = avancePunto(p, base);
  if (!c) return [];
  const [sube, baja] = [c.parametros.filter((x) => x.cambio > 0), c.parametros.filter((x) => x.cambio < 0)];
  const incumplen = c.parametros.filter((x) => x.ahora[0] < x.ahora[1]);
  return [
    `En ${p.codigo} (${p.corriente}) cumplían ${c.antes[0]} de ${c.antes[1]} resultados en ${base} y ${c.ahora[0]} de ${c.ahora[1]} en ${actual}. ${c.sentido === "poco" ? "Son pocos resultados para concluir." : c.sentido === "igual" ? "La diferencia no está demostrada con ese número de resultados." : `${SENTIDOS[c.sentido].criterio}.`}`,
    ...(sube.length ? [`El cumplimiento subió en ${lista(sube.map((x) => `${x.nombre} (${textoConteo(x)})`))}.`] : []),
    ...(baja.length ? [`Bajó en ${lista(baja.map((x) => `${x.nombre} (${textoConteo(x)})`))}.`] : []),
    incumplen.length ? `En ${actual} incumple en ${lista(incumplen.map((x) => x.nombre))}.` : `En ${actual} cumple todos los parámetros comparados.`,
  ];
}
