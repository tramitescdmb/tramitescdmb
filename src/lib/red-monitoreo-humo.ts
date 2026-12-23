import { sumarDias } from "@/lib/red-monitoreo";
import { pearson } from "@/lib/red-monitoreo-asociacion";
import { media, mediana, rangos, type Dia } from "@/lib/red-monitoreo-estadistica";

/** Un día alto supera en 50 % o más lo habitual de su mes, en promedio de las estaciones que midieron. */
export const FACTOR_ALTO = 1.5;
/** Una estación cuenta como afectada si supera lo habitual en 30 % o más. */
export const FACTOR_ESTACION = 1.3;
export const ESTACIONES_MINIMAS = 2;
/** Con más incendios que en 8 de cada 10 días del mismo mes, el episodio es compatible con humo. Con menos que en la mitad, no hay señal. */
export const PERCENTIL_ALTO = 0.8;
export const PERCENTIL_BAJO = 0.5;

export type DiaRed = {
  fecha: string;
  /** Veces lo habitual del mes (media geométrica de las estaciones). */
  veces: number;
  /** Promedio de las estaciones, en la unidad del parámetro. */
  valor: number;
  afectadas: number;
  miden: number;
  /** Incendios de los días anteriores en la jurisdicción y hasta 300 km; null si no hay archivo. */
  incendios: number | null;
  /** Parte de los días del mismo mes calendario con menos incendios. */
  percentil: number | null;
};
export type Lectura = "compatible" | "dudosa" | "sin-senal" | "sin-archivo";
export type EpisodioHumo = { desde: string; hasta: string; dias: number; pico: DiaRed; lectura: Lectura };

export const leer = (percentil: number | null): Lectura => (percentil === null ? "sin-archivo" : percentil >= PERCENTIL_ALTO ? "compatible" : percentil < PERCENTIL_BAJO ? "sin-senal" : "dudosa");

const mesDe = (f: string) => Number(f.slice(5, 7));

/** Compara cada día con lo habitual de su mes en cada estación, y sus incendios con los de los otros días del mismo mes. */
export function diasDeRed(series: Dia[][], incendios: (fecha: string) => number | null): DiaRed[] {
  const porDia = new Map<string, { razon: number; valor: number }[]>();
  for (const dias of series) {
    const porMes = Map.groupBy(dias.filter((d) => d.valor > 0), (d) => mesDe(d.fecha));
    const habitual = new Map([...porMes].map(([mes, xs]) => [mes, mediana(xs.map((d) => d.valor))]));
    for (const d of dias) if (d.valor > 0) porDia.set(d.fecha, [...(porDia.get(d.fecha) ?? []), { razon: d.valor / habitual.get(mesDe(d.fecha))!, valor: d.valor }]);
  }
  const salida = [...porDia]
    .filter(([, xs]) => xs.length >= ESTACIONES_MINIMAS)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([fecha, xs]): DiaRed => ({
        fecha,
        veces: Math.exp(media(xs.map((x) => Math.log(x.razon)))),
        valor: media(xs.map((x) => x.valor)),
        afectadas: xs.filter((x) => x.razon >= FACTOR_ESTACION).length,
        miden: xs.length,
        incendios: incendios(fecha),
        percentil: null,
      }),
    );
  const delMes = Map.groupBy(salida.filter((d) => d.incendios !== null), (d) => mesDe(d.fecha));
  for (const d of salida) if (d.incendios !== null) d.percentil = media(delMes.get(mesDe(d.fecha))!.map((x) => (x.incendios! < d.incendios! ? 1 : 0)));
  return salida;
}

/** Días altos seguidos, del más reciente al más antiguo. */
export function episodiosDeRed(dias: DiaRed[]): EpisodioHumo[] {
  const salida: EpisodioHumo[] = [];
  for (const d of dias.filter((x) => x.veces >= FACTOR_ALTO)) {
    const e = salida[salida.length - 1];
    if (e && sumarDias(e.hasta, 1) === d.fecha) {
      e.hasta = d.fecha;
      e.dias++;
      if (d.veces > e.pico.veces) e.pico = d;
    } else salida.push({ desde: d.fecha, hasta: d.fecha, dias: 1, pico: d, lectura: "sin-archivo" });
  }
  return salida.map((e) => ({ ...e, lectura: leer(e.pico.percentil) })).reverse();
}

export type Evidencia = {
  dias: number;
  /** Correlación de Spearman, descontada la temporada: todo el año, enero a abril y mayo a diciembre. */
  rho: { anio: number; seca: number; resto: number };
  /** Parte de los días con muchos incendios (percentil 80 o más) entre los días altos y entre los demás. */
  altos: { dias: number; conIncendios: number };
  demas: { dias: number; conIncendios: number };
  /** Diferencia con lo habitual en cada quinta parte de los días, de menos a más incendios para el mes. */
  quintos: { cambio: number; dias: number }[];
};

/** Qué tanto acompañan los incendios a los cambios del aire en toda la serie. Null con menos de un año de días. */
export function evidencia(todos: DiaRed[]): Evidencia | null {
  const dias = todos.filter((d): d is DiaRed & { incendios: number; percentil: number } => d.percentil !== null);
  if (dias.length < 365) return null;
  const rho = (xs: typeof dias) => (xs.length < 60 ? 0 : pearson(rangos(xs.map((d) => d.veces)).r, rangos(xs.map((d) => d.percentil)).r));
  const parte = (xs: typeof dias) => ({ dias: xs.length, conIncendios: xs.length ? media(xs.map((d) => (d.percentil >= PERCENTIL_ALTO ? 1 : 0))) : 0 });
  return {
    dias: dias.length,
    rho: { anio: rho(dias), seca: rho(dias.filter((d) => mesDe(d.fecha) <= 4)), resto: rho(dias.filter((d) => mesDe(d.fecha) > 4)) },
    altos: parte(dias.filter((d) => d.veces >= FACTOR_ALTO)),
    demas: parte(dias.filter((d) => d.veces < FACTOR_ALTO)),
    quintos: [0, 1, 2, 3, 4].map((q) => {
      const xs = dias.filter((d) => Math.min(4, Math.floor(d.percentil * 5)) === q);
      return { cambio: xs.length ? Math.exp(media(xs.map((d) => Math.log(d.veces)))) - 1 : 0, dias: xs.length };
    }),
  };
}
