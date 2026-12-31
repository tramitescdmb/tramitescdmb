import { FRACCION_MES, type Parametro, type Red } from "@/lib/red-monitoreo";
import { ANIOS_HISTORICO, CATEGORIAS_AGUA, categoriaAgua, media, mediana, numero, textoIca7, type Dia } from "@/lib/red-monitoreo-estadistica";
import { lista, plural, porcentaje } from "@/lib/red-monitoreo-formato";

/** Reglas de «Hallazgos del mes». Fijas y publicadas en «Fuentes y métodos». */
export const CAMBIO_ANOMALO = 0.25;
/** La lluvia de un mismo mes varía mucho más de un año a otro que una concentración. */
export const CAMBIO_LLUVIA = 0.5;
export const cambioMinimo = (p: Pick<Parametro, "acumulado">) => (p.acumulado ? CAMBIO_LLUVIA : CAMBIO_ANOMALO);
export const ANIOS_RECORD = 5;
export const MUESTRAS_ANTERIORES = 4;
/** Desde cuántas veces el límite o lo usual se pide verificar la medición antes de concluir. */
export const VECES_VERIFICAR = 5;
export function pedirVerificacion(valor: number, referencia: number, nombre: string): string {
  return referencia > 0 && valor >= VECES_VERIFICAR * referencia ? ` Es ${numero(Math.round(valor / referencia))} veces ${nombre}: se debe verificar la medición antes de concluir.` : "";
}

export const TIPOS = {
  excedencia: "Excedencia",
  record: "Récord",
  categoria: "Cambio de categoría",
  anomalia: "Anomalía",
  datos: "Falta de datos",
} as const;
export type Tipo = keyof typeof TIPOS;
const ORDEN = Object.keys(TIPOS) as Tipo[];

/** `sentido`: si el valor es menos o más favorable que lo usual; la lluvia y la falta de datos no tienen sentido. */
export type Hallazgo = { tipo: Tipo; red: Red; estacionId: string; parametro: string; magnitud: number; sentido: "desmejora" | "mejora" | null; texto: string };

/** Resumen de un mes de una estación. `mes` es AAAA-MM. */
export type MesEstacion = { estacionId: string; mes: string; promedio: number; maximo: number; n: number; sobre: number };

export const diasDelMes = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate();
export const mesAnterior = (mes: string, cuantos: number) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1 - cuantos, 1)).toISOString().slice(0, 7);

export type Comparacion = { estacionId: string; valor: number; historico: number; cambio: number; anios: number; /** Menor y mayor de los años anteriores. */ rango: [number, number]; record: "alto" | "bajo" | null };

/** El mes frente al mismo mes de los años anteriores en la estación. Todos con dato en el 75 % de los días. */
export function compararMes(filas: MesEstacion[], mes: string, acumulado: boolean): Comparacion | null {
  const valorDe = (f: MesEstacion) => (acumulado ? f.promedio * diasDelMes(f.mes) : f.promedio);
  const validas = filas.filter((f) => f.mes.slice(5) === mes.slice(5) && f.n >= diasDelMes(f.mes) * FRACCION_MES);
  const actual = validas.find((f) => f.mes === mes);
  const otros = validas.filter((f) => f.mes < mes).map(valorDe);
  if (!actual || otros.length < ANIOS_HISTORICO) return null;
  const [valor, historico] = [valorDe(actual), media(otros)];
  if (historico <= 0) return null;
  const rango: [number, number] = [Math.min(...otros), Math.max(...otros)];
  const record = otros.length < ANIOS_RECORD ? null : valor > rango[1] ? "alto" : valor < rango[0] ? "bajo" : null;
  return { estacionId: actual.estacionId, valor, historico, cambio: valor / historico - 1, anios: otros.length, rango, record };
}

/** Del doble en adelante, «12 veces» se entiende mejor que «1.138 %». */
export const textoCambioMes = (cambio: number) => (cambio >= 1 ? `${numero(Math.round((1 + cambio) * 10) / 10)} veces` : porcentaje(cambio));

/** 37,04 no debe leerse como 37 cuando el límite es 37. */
const dosDecimales = (v: number) => v.toLocaleString("es-CO", { maximumFractionDigits: 2 });

const sentidoDe = (p: Parametro, sube: boolean): Hallazgo["sentido"] => (p.mejor ? ((p.mejor === "menos") === sube ? "desmejora" : "mejora") : null);

/** Hallazgos de un parámetro diario. `filas` trae todos los meses de la estación. */
export function hallazgosDiarios(p: Parametro, filas: MesEstacion[], mes: string): { hallazgos: Hallazgo[]; comparacion: Comparacion | null } {
  const { estacionId } = filas[0];
  const base = { red: p.red, estacionId, parametro: p.codigo };
  const salida: Hallazgo[] = [];
  const actual = filas.find((f) => f.mes === mes);
  const unidad = p.unidad ?? "";
  if (actual && p.limite && actual.sobre > 0) {
    salida.push({
      ...base,
      tipo: "excedencia",
      magnitud: actual.sobre,
      sentido: "desmejora",
      texto: `${plural(actual.sobre, "día supera", "días superan")} el nivel máximo permisible de ${numero(p.limite.valor)} ${unidad}. El valor más alto es ${dosDecimales(actual.maximo)} ${unidad}.${pedirVerificacion(actual.maximo, p.limite.valor, "el límite")}`,
    });
  }
  const c = compararMes(filas, mes, p.acumulado === true);
  if (c) {
    const que = p.acumulado ? "El total" : "El promedio";
    const frente = `${que} del mes es ${numero(c.valor)} ${unidad}. El promedio de los años anteriores es ${numero(c.historico)} ${unidad}: la diferencia es de ${numero(Math.abs(c.valor - c.historico))} ${unidad} ${c.cambio > 0 ? "más" : "menos"} (${textoCambioMes(c.cambio)})`;
    const verificar = p.acumulado ? "" : pedirVerificacion(c.valor, c.historico, "lo usual");
    if (c.record) salida.push({ ...base, tipo: "record", magnitud: Math.abs(c.cambio), sentido: sentidoDe(p, c.cambio > 0), texto: `${frente}. Es el más ${c.record} de ese mes en ${plural(c.anios + 1, "año", "años")} con datos.${verificar}` });
    // Un valor que ya se había presentado en ese mes no es una anomalía, por lejos que esté del promedio.
    else if (Math.abs(c.cambio) >= cambioMinimo(p) && (c.valor < c.rango[0] || c.valor > c.rango[1])) salida.push({ ...base, tipo: "anomalia", magnitud: Math.abs(c.cambio), sentido: sentidoDe(p, c.cambio > 0), texto: `${frente}. Se compara con ${plural(c.anios, "año anterior", "años anteriores")}, con valores entre ${numero(c.rango[0])} y ${numero(c.rango[1])} ${unidad}.${verificar}` });
  }
  const dias = diasDelMes(mes);
  const n = actual?.n ?? 0;
  if (n < dias * FRACCION_MES && filas.some((f) => f.mes <= mes && f.mes >= mesAnterior(mes, 3))) {
    salida.push({ ...base, tipo: "datos", magnitud: 1 - n / dias, sentido: null, texto: n ? `Tiene dato válido en ${n} de ${dias} días. El mes no es comparable con los anteriores.` : "No tiene datos válidos en el mes." });
  }
  return { hallazgos: salida, comparacion: c };
}

/** Cambio de categoría del ICA7 de cada muestra del mes frente a la mediana de las anteriores del punto. */
export function hallazgosIca7(p: Parametro, estacionId: string, muestras: Dia[], mes: string): Hallazgo[] {
  return muestras
    .filter((m) => m.fecha.startsWith(mes))
    .flatMap((m): Hallazgo[] => {
      const previas = muestras.filter((x) => x.fecha < m.fecha).map((x) => x.valor);
      if (previas.length < MUESTRAS_ANTERIORES) return [];
      const usual = mediana(previas);
      const [a, b] = [categoriaAgua(usual), categoriaAgua(m.valor)];
      if (a === b) return [];
      return [
        {
          tipo: "categoria",
          red: p.red,
          estacionId,
          parametro: p.codigo,
          magnitud: Math.abs(m.valor - usual),
          sentido: b < a ? "desmejora" : "mejora",
          texto: `El ICA7 de la muestra es ${textoIca7(m.valor)}, categoría ${CATEGORIAS_AGUA[b].nombre.toLowerCase()}. La mediana de ${plural(previas.length, "muestra anterior", "muestras anteriores")} es ${textoIca7(usual)}, categoría ${CATEGORIAS_AGUA[a].nombre.toLowerCase()}, con valores entre ${textoIca7(Math.min(...previas))} y ${textoIca7(Math.max(...previas))}. Una sola muestra no indica un cambio sostenido.`,
        },
      ];
    });
}

/** Una sola línea por estación cuando le faltan datos de varios parámetros. */
export function agruparFaltas(xs: Hallazgo[], nombre: (parametro: string) => string): Hallazgo[] {
  const faltas = Map.groupBy(xs.filter((h) => h.tipo === "datos"), (h) => h.estacionId);
  const reunidas = [...faltas.values()].map((hs) => {
    const peor = hs.reduce((a, b) => (b.magnitud > a.magnitud ? b : a));
    return hs.length === 1 ? peor : { ...peor, texto: `Menos del ${FRACCION_MES * 100} % de los días del mes con dato válido en ${lista(hs.map((h) => nombre(h.parametro)))}.` };
  });
  return [...xs.filter((h) => h.tipo !== "datos"), ...reunidas];
}

/** Último mes con dato en el 75 % de los días o más: el que está en curso no se compara. */
export const ultimoMes = (fecha: string) => (Number(fecha.slice(8)) >= diasDelMes(fecha.slice(0, 7)) * FRACCION_MES ? fecha.slice(0, 7) : mesAnterior(fecha.slice(0, 7), 1));

export const ordenar = (xs: Hallazgo[]) => [...xs].sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || b.magnitud - a.magnitud);
