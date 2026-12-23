import { mediana, numero } from "@/lib/red-monitoreo-estadistica";
import { ica7, PESOS_ICA7, subindicesIca7, type SubindicesIca7 } from "@/lib/red-monitoreo-ica7";

/** Cuentas del simulador del ICA7. Sin base de datos: las corren la página y el navegador. */

/** Variables que se pueden reducir. `parametros` son las siglas de la red a las que se aplica la misma reducción. */
export const REDUCIBLES = [
  { clave: "materia", nombre: "Materia orgánica (DQO y DBO5)", corto: "DQO y DBO5", parametros: ["DQO", "DBO5"] },
  { clave: "coliformes", nombre: "Coliformes fecales", corto: "Coliformes fecales", parametros: ["COLIFORMESFECALES"] },
  { clave: "solidos", nombre: "Sólidos suspendidos", corto: "Sólidos suspendidos", parametros: ["SOLIDOSSUSPENDIDOS"] },
  { clave: "conductividad", nombre: "Conductividad", corto: "Conductividad", parametros: ["CONDUCTIVIDAD"] },
  { clave: "nitrogeno", nombre: "Nitrógeno total", corto: "Nitrógeno total", parametros: ["NITROGENOTOTAL"] },
  { clave: "fosforo", nombre: "Fósforo total", corto: "Fósforo total", parametros: ["FOSFOROTOTAL"] },
  { clave: "deficit", nombre: "Déficit de oxígeno", corto: "Déficit de oxígeno", parametros: ["SATURACION"] },
] as const;
export type Reducible = (typeof REDUCIBLES)[number]["clave"];
/** Reducción de cada variable, de 0 a 1. */
export type Reducciones = Partial<Record<Reducible, number>>;

const DE_A_CINCO = Array.from({ length: 20 }, (_, i) => i / 20);
/** Valores que toma cada control. Los coliformes se miden en miles o millones, y una desinfección los reduce más del 99 %. */
export const pasosDe = (clave: Reducible): number[] => (clave === "coliformes" ? [...DE_A_CINCO, 0.99, 0.999, 0.9999] : DE_A_CINCO);
/** El paso más cercano por encima: el primero que logra la reducción pedida. */
const pasoPara = (clave: Reducible, r: number) => pasosDe(clave).find((x) => x >= r - 1e-9) ?? pasosDe(clave).at(-1)!;

/** El escenario en la dirección de la página, en el orden de REDUCIBLES: «50-50-50-0-0-0-0». */
export const escribirReducciones = (r: Reducciones) => REDUCIBLES.map(({ clave }) => Math.round((r[clave] ?? 0) * 1e4) / 100).join("-");
export function leerReducciones(texto: string | undefined): Reducciones | null {
  const xs = texto?.split("-").map(Number);
  if (xs?.length !== REDUCIBLES.length || xs.some((x) => !(x >= 0 && x < 100))) return null;
  return Object.fromEntries(REDUCIBLES.map(({ clave }, i) => [clave, pasoPara(clave, xs[i] / 100)]));
}

export const VARIABLES_SIMULADOR = [...REDUCIBLES.flatMap((r) => r.parametros), "PH"] as string[];

export type Valores = Record<string, number>;
export type Muestra = { fecha: string; valores: Valores };
export type PuntoSimulado = { codigo: string; nombre: string; muestras: Muestra[] };

/** Lo que se reduce de una muestra. Del oxígeno no baja la saturación sino lo que le falta para el 100 %. */
export const cantidadDe = (clave: Reducible, v: Valores): number | undefined => {
  if (clave === "deficit") return v.SATURACION === undefined ? undefined : Math.max(0, 100 - v.SATURACION);
  return v[REDUCIBLES.find((r) => r.clave === clave)!.parametros[0]];
};

export function aplicar(v: Valores, r: Reducciones): Valores {
  const salida = { ...v };
  for (const { clave, parametros } of REDUCIBLES) {
    const x = r[clave] ?? 0;
    if (!x) continue;
    if (clave === "deficit") {
      if (v.SATURACION < 100) salida.SATURACION = 100 - (100 - v.SATURACION) * (1 - x);
    } else for (const p of parametros) if (v[p] !== undefined) salida[p] = v[p] * (1 - x);
  }
  return salida;
}

const variablesIca7 = (v: Valores) => ({
  saturacion: v.SATURACION ?? null,
  sst: v.SOLIDOSSUSPENDIDOS ?? null,
  dqo: v.DQO ?? null,
  conductividad: v.CONDUCTIVIDAD ?? null,
  nitrogeno: v.NITROGENOTOTAL ?? null,
  fosforo: v.FOSFOROTOTAL ?? null,
  ph: v.PH ?? null,
  coliformes: v.COLIFORMESFECALES ?? null,
});
export const ica7DeMuestra = (v: Valores) => ica7(variablesIca7(v));

/** `rho`: correlación de Spearman entre las campañas de un punto y las del siguiente; `comprobada`, si es de 0,3 o más y significativa. */
export type Enlace = { rho: number; n: number; p: number; comprobada: boolean };
export type Enlaces = Partial<Record<Reducible, Enlace>>[];

const medianaDe = (p: PuntoSimulado, clave: Reducible) => {
  const xs = p.muestras.flatMap((m) => cantidadDe(clave, m.valores) ?? []);
  return xs.length ? mediana(xs) : null;
};

/**
 * Reducción que llega a cada punto cuando se interviene en `inicio`. Lo que baja en un punto se traslada al siguiente en
 * la misma cantidad, sin pasar de lo que allí se mide: si aguas abajo hay más, la diferencia la aportan otras descargas y
 * no cambia. Solo se traslada entre puntos cuyas campañas suben y bajan juntas.
 */
export function trasladar(puntos: PuntoSimulado[], enlaces: Enlaces, inicio: number, pedida: Reducciones): Reducciones[] {
  const salida: Reducciones[] = puntos.map(() => ({}));
  for (const { clave } of REDUCIBLES) {
    let r = pedida[clave] ?? 0;
    for (let i = inicio; i < puntos.length && r > 0; i++) {
      if (i > inicio) {
        const [antes, aqui] = [medianaDe(puntos[i - 1], clave), medianaDe(puntos[i], clave)];
        if (!enlaces[i - 1]?.[clave]?.comprobada || antes === null || aqui === null) break;
        r *= aqui > antes ? antes / aqui : 1;
      }
      salida[i][clave] = r;
    }
  }
  return salida;
}

export type Resumen = { mediana: number; min: number; max: number; n: number };
const resumir = (xs: number[]): Resumen | null => (xs.length ? { mediana: mediana(xs), min: Math.min(...xs), max: Math.max(...xs), n: xs.length } : null);

/** ICA7 de las muestras del punto con la reducción aplicada. */
export const ica7Con = (p: PuntoSimulado, r: Reducciones) => resumir(p.muestras.flatMap((m) => ica7DeMuestra(aplicar(m.valores, r)) ?? []));
export const valorCon = (p: PuntoSimulado, parametro: string, r: Reducciones) => resumir(p.muestras.flatMap((m) => aplicar(m.valores, r)[parametro] ?? []));

/** Subíndice medio de cada variable del ICA7, en las muestras que tienen las siete. */
export function subindicesCon(p: PuntoSimulado, r: Reducciones): SubindicesIca7 | null {
  const xs = p.muestras.flatMap((m) => {
    const v = variablesIca7(aplicar(m.valores, r));
    return Object.values(v).some((x) => x === null) ? [] : [subindicesIca7(v as Parameters<typeof subindicesIca7>[0])];
  });
  if (!xs.length) return null;
  return Object.fromEntries(Object.keys(xs[0]).map((k) => [k, xs.reduce((s, x) => s + x[k as keyof SubindicesIca7], 0) / xs.length])) as SubindicesIca7;
}

/** Reducción más pequeña, entre las de los controles, con la que la mediana del ICA7 pasa de `tope`. Null si ninguna lo logra. */
export function reduccionPara(p: PuntoSimulado, claves: readonly Reducible[], tope: number): number | null {
  const pasos = claves.length === 1 ? pasosDe(claves[0]) : DE_A_CINCO;
  for (const paso of pasos.slice(1)) {
    const x = ica7Con(p, Object.fromEntries(claves.map((k) => [k, paso])));
    if (x && Math.round(x.mediana * 100) / 100 > tope) return paso;
  }
  return null;
}

/** Reducciones con las que las medianas del punto quedan dentro de sus objetivos de calidad. */
export function reduccionesParaObjetivos(p: PuntoSimulado, objetivos: { parametro: string; max: number }[]): Reducciones {
  return Object.fromEntries(
    REDUCIBLES.map(({ clave, parametros }) => {
      const pedidas = objetivos.flatMap((o) => {
        const medido = (parametros as readonly string[]).includes(o.parametro) ? valorCon(p, o.parametro, {}) : null;
        return medido && medido.mediana > o.max ? [1 - o.max / medido.mediana] : [];
      });
      return [clave, pasoPara(clave, Math.max(0, ...pedidas))];
    }),
  );
}

const SUBINDICE_DE: Record<Reducible, keyof SubindicesIca7> = {
  materia: "dqo",
  coliformes: "coliformes",
  solidos: "sst",
  conductividad: "conductividad",
  nitrogeno: "nitrogenoFosforo",
  fosforo: "nitrogenoFosforo",
  deficit: "oxigeno",
};
/** Conductividad desde la que el subíndice es 0. */
const CONDUCTIVIDAD_CERO = 10 ** (3.26 / 1.34);
const tramoDeValor = (x: number, cortes: number[]) => {
  const i = cortes.findIndex((c) => x <= c);
  return i === 0 ? `por debajo de ${cortes[0]}` : i < 0 ? `por encima de ${cortes.at(-1)}` : `entre ${cortes[i - 1]} y ${cortes[i]}`;
};

/** Por qué una reducción no modifica el ICA7, con la mediana de las muestras simuladas. */
function sinEfecto(clave: Reducible, medianaDeSimulado: (parametro: string) => number | undefined): string {
  const x = medianaDeSimulado(REDUCIBLES.find((r) => r.clave === clave)!.parametros[0]) ?? 0;
  if (clave === "materia") return `La DQO queda ${tramoDeValor(x, [20, 25, 40, 80])} mg/L y conserva el mismo subíndice, que cambia por rangos.`;
  if (clave === "coliformes") return x >= 1600 ? "Siguen por encima de 1.600 NMP/100 mL. Desde ese valor el subíndice es 0,10." : "Ya estaban por debajo de 50 NMP/100 mL, el mejor subíndice.";
  if (clave === "solidos") return x >= 320 ? "Siguen por encima de 320 mg/L. Desde ese valor el subíndice es 0." : "Ya estaban por debajo de 4,5 mg/L, el mejor subíndice.";
  if (clave === "conductividad") return x >= CONDUCTIVIDAD_CERO ? `Sigue por encima de ${numero(CONDUCTIVIDAD_CERO)} µS/cm. Desde ese valor el subíndice es 0.` : "El cambio es menor que 0,001.";
  if (clave === "deficit") return "La saturación ya es del 100 % o más.";
  const [n, f] = [medianaDeSimulado("NITROGENOTOTAL") ?? 0, medianaDeSimulado("FOSFOROTOTAL") ?? 0];
  return `La relación nitrógeno/fósforo queda ${tramoDeValor(f > 0 ? n / f : Infinity, [5, 10, 15, 20])} y conserva el mismo subíndice.`;
}

/** Lo que logra cada control en el punto: concentración, cambio que aporta al ICA7 y, si no aporta, la razón. */
export type Efecto = { parametro: string; antes: number; despues: number; cambio: number; razon: string | null };
export function efectosEn(p: PuntoSimulado, r: Reducciones): Partial<Record<Reducible, Efecto>> {
  const [antes, despues] = [subindicesCon(p, {}), subindicesCon(p, r)];
  if (!antes || !despues) return {};
  return Object.fromEntries(
    REDUCIBLES.flatMap(({ clave, parametros }) => {
      const [a, d] = [valorCon(p, parametros[0], {}), valorCon(p, parametros[0], r)];
      if (!a || !d) return [];
      const k = SUBINDICE_DE[clave];
      const cambio = PESOS_ICA7[k] * (despues[k] - antes[k]);
      const nulo = Math.abs(cambio) < 0.0005;
      return [[clave, { parametro: parametros[0], antes: a.mediana, despues: d.mediana, cambio: nulo ? 0 : cambio, razon: nulo && (r[clave] ?? 0) > 0 ? sinEfecto(clave, (q) => valorCon(p, q, r)?.mediana) : null } satisfies Efecto]];
    }),
  );
}

/** Muestras de dos puntos seguidos tomadas en la misma campaña: a lo sumo `dias` días entre una y otra. */
export function mismaCampania(a: Muestra[], b: Muestra[], dias = 15): [Muestra, Muestra][] {
  return a.flatMap((x) => {
    const cerca = b
      .map((y) => ({ y, d: Math.abs(Date.parse(y.fecha) - Date.parse(x.fecha)) / 86_400_000 }))
      .filter((z) => z.d <= dias)
      .sort((p, q) => p.d - q.d)[0];
    return cerca ? [[x, cerca.y] as [Muestra, Muestra]] : [];
  });
}
