import { CORRIENTES, objetivoCarga, tramoDe } from "@/lib/red-monitoreo-rios";

/** Los contaminantes que se expresan como carga. DBO5 y sólidos suspendidos son los que tienen tarifa mínima en la tasa retributiva. */
export const PARAMETROS_CARGA = ["DBO5", "SOLIDOSSUSPENDIDOS", "NITROGENOTOTAL", "FOSFOROTOTAL"] as const;
export type ParametroCarga = (typeof PARAMETROS_CARGA)[number];

/** Días entre las dos muestras de un tramo: con más, el caudal ya es otro y la diferencia no dice qué entró al río. */
export const DIAS_CAMPANA = 7;

/** kg/día = L/s × mg/L × 0,0036 × 24 h (Decreto 1076 de 2015, artículo 2.2.9.7.2.1, sustituido por el Decreto 1553 de 2024). */
export const carga = (caudal: number, concentracion: number) => caudal * concentracion * 0.0864;

export type MuestraCarga = { codigo: string; fecha: string; caudal: number; concentracion: number; menorQue: boolean };
export type PuntoCarga = MuestraCarga & { carga: number };
/** `cambio` es lo que gana (o pierde) la corriente entre los dos puntos. Null si no se puede comparar, y `motivo` dice por qué. */
export type TramoCarga = { de: PuntoCarga; a: PuntoCarga; cambio: number | null; motivo?: "otra fecha" | "sin medir" };

const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** La muestra más reciente de cada punto, de aguas arriba a aguas abajo, y lo que cambia la carga de uno a otro. */
export function recorridoCargas(orden: string[], muestras: MuestraCarga[]): { puntos: PuntoCarga[]; tramos: TramoCarga[]; mayor: TramoCarga | null } {
  const puntos = orden.flatMap((codigo) => {
    const m = muestras.filter((x) => x.codigo === codigo).reduce<MuestraCarga | null>((a, b) => (!a || b.fecha > a.fecha ? b : a), null);
    return m ? [{ ...m, carga: carga(m.caudal, m.concentracion) }] : [];
  });
  const tramos = puntos.slice(1).map((a, i): TramoCarga => {
    const de = puntos[i];
    if (dias(de.fecha, a.fecha) > DIAS_CAMPANA) return { de, a, cambio: null, motivo: "otra fecha" };
    // Dos cargas por debajo de lo que mide el laboratorio solo difieren en el caudal.
    if (de.menorQue && a.menorQue) return { de, a, cambio: null, motivo: "sin medir" };
    return { de, a, cambio: a.carga - de.carga };
  });
  const mayor = tramos.reduce<TramoCarga | null>((m, t) => (t.cambio !== null && !t.a.menorQue && t.cambio > (m?.cambio ?? 0) ? t : m), null);
  return { puntos, tramos, mayor };
}

export type Admisible = PuntoCarga & { objetivo: number; tramo: string; norma: string; admite: number; exceso: number };

/**
 * Lo que cada punto podría llevar sin pasar el objetivo de calidad de su tramo, con el caudal de la misma muestra. `exceso` es lo que sobra,
 * o negativo si todavía hay margen. Se omite el «menor que» cuyo límite de laboratorio supera el objetivo: no se sabe si lo pasa.
 */
export function cargaAdmisible(puntos: PuntoCarga[], parametro: ParametroCarga): Admisible[] {
  return puntos.flatMap((p) => {
    const tramo = tramoDe(p.codigo);
    const objetivo = objetivoCarga(p.codigo, parametro);
    if (!tramo || objetivo === undefined || (p.menorQue && p.concentracion > objetivo)) return [];
    const admite = carga(p.caudal, objetivo);
    return [{ ...p, objetivo, tramo: tramo.clave, norma: tramo.norma, admite, exceso: p.carga - admite }];
  });
}
/** El punto al que más kilogramos le sobran. Null si ninguno pasa lo que admite. */
export const mayorExceso = (puntos: Admisible[]) => puntos.reduce<Admisible | null>((m, p) => (p.exceso > (m?.exceso ?? 0) ? p : m), null);

/** Muestras de una corriente tomadas con pocos días de diferencia: cada campaña es una lectura independiente del río. */
export function campanas(muestras: MuestraCarga[]): MuestraCarga[][] {
  const grupos: MuestraCarga[][] = [];
  for (const m of [...muestras].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const ultima = grupos.at(-1);
    if (ultima && dias(ultima[0].fecha, m.fecha) <= DIAS_CAMPANA) ultima.push(m);
    else grupos.push([m]);
  }
  return grupos;
}

/** Con menos campañas, que un tramo se repita no dice nada. */
export const MIN_CAMPANAS = 4;
export type Repeticion = { de: string; a: string; veces: number; campanas: number };

/**
 * En cuántas campañas cada tramo fue el de mayor aumento, sobre las que muestrearon sus dos puntos y permiten compararlo con otro tramo.
 * De mayor a menor proporción; solo los tramos con campañas suficientes.
 */
export function repeticiones(orden: string[], muestras: MuestraCarga[]): Repeticion[] {
  const cuenta = new Map<string, Repeticion>();
  for (const grupo of campanas(muestras.filter((m) => orden.includes(m.codigo)))) {
    const { tramos, mayor } = recorridoCargas(orden, grupo);
    const comparables = tramos.filter((t) => t.cambio !== null);
    if (comparables.length < 2) continue;
    for (const t of comparables) {
      const clave = `${t.de.codigo}|${t.a.codigo}`;
      const r = cuenta.get(clave) ?? { de: t.de.codigo, a: t.a.codigo, veces: 0, campanas: 0 };
      cuenta.set(clave, { ...r, veces: r.veces + (t === mayor ? 1 : 0), campanas: r.campanas + 1 });
    }
  }
  return [...cuenta.values()].filter((r) => r.campanas >= MIN_CAMPANAS).sort((a, b) => b.veces / b.campanas - a.veces / a.campanas || b.campanas - a.campanas);
}

/** Une el caudal y la concentración que se tomaron el mismo día en el mismo punto. Sin uno de los dos no hay carga. */
export function muestrasCarga(datos: { codigo: string; parametro: string; fecha: string; valor: number; menorQue: boolean }[], parametro: ParametroCarga): MuestraCarga[] {
  const dias = new Map<string, MuestraCarga & { q: boolean; c: boolean }>();
  for (const d of datos) {
    if (d.parametro !== "CAUDAL" && d.parametro !== parametro) continue;
    const clave = `${d.codigo}|${d.fecha}`;
    const m = dias.get(clave) ?? { codigo: d.codigo, fecha: d.fecha, caudal: 0, concentracion: 0, menorQue: false, q: false, c: false };
    dias.set(clave, d.parametro === "CAUDAL" ? { ...m, caudal: d.valor, q: true } : { ...m, concentracion: d.valor, menorQue: d.menorQue, c: true });
  }
  return [...dias.values()].flatMap(({ q, c, ...m }) => (q && c && m.caudal > 0 ? [m] : []));
}

/** Corrientes con dos puntos o más con caudal: con uno solo no hay recorrido. */
export const corrientesConCarga = (codigos: Set<string>) => CORRIENTES.filter((c) => c.puntos.filter((p) => codigos.has(p)).length > 1);
