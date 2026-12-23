import { mediana } from "@/lib/red-monitoreo-estadistica";
import { ica7, subindicesIca7, type SubindicesIca7 } from "@/lib/red-monitoreo-ica7";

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

/** Reducción más pequeña, en pasos de 5 %, con la que la mediana del ICA7 pasa de `tope`. Null si no lo logra con 95 %. */
export function reduccionPara(p: PuntoSimulado, claves: readonly Reducible[], tope: number): number | null {
  for (let paso = 1; paso < 20; paso++) {
    const r = Object.fromEntries(claves.map((k) => [k, paso / 20]));
    const x = ica7Con(p, r);
    if (x && Math.round(x.mediana * 100) / 100 > tope) return paso / 20;
  }
  return null;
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
