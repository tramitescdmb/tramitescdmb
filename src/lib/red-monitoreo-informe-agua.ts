import { db } from "@/lib/db";
import { ACCION, CONTROL } from "@/lib/red-monitoreo-detalle";
import { informe, type LecturaInforme } from "@/lib/red-monitoreo-partes";
import { diasEntre, PARAMETROS, type Rango } from "@/lib/red-monitoreo";
import type { EstacionRed } from "@/lib/red-monitoreo-datos";
import { categoriaAgua, CATEGORIAS_AGUA, media, textoIca7, type Dia } from "@/lib/red-monitoreo-estadistica";
import { ESTADOS_ICOTRO, estadoIcotro, gradoIco, GRADOS_ICO, notaFosforo, textoFosforo } from "@/lib/red-monitoreo-ico";
import { mismoPeriodo, nombrePeriodo, porciento, tipoInforme, type TipoInforme } from "@/lib/red-monitoreo-informe";
import { codigoPunto, corrienteDe, cumplimiento, tramoDe } from "@/lib/red-monitoreo-rios";

const ANIOS_COMPARADOS = 4;

export const ICOS = [
  { codigo: "ICOMI", nombre: "mineralización" },
  { codigo: "ICOMO", nombre: "materia orgánica" },
  { codigo: "ICOSUS", nombre: "sólidos suspendidos" },
] as const;
export type CodigoIco = (typeof ICOS)[number]["codigo"];

const EVALUABLES = ["OD", "DBO5", "DQO", "SOLIDOSSUSPENDIDOS", "PH", "NITRATOS", "COLIFORMESFECALES"];
const PARAMETROS_INFORME = ["ICA7", ...ICOS.map((i) => i.codigo), "FOSFOROTOTAL", ...EVALUABLES];

type Fila = { estacionId: string; parametro: string; fecha: string; valor: number; menorQue: boolean };
type FilaPrevia = { estacionId: string; promedio: number };
type Resumen = { media: number; muestras: number };

const resumen = (dias: Dia[]): Resumen | null => (dias.length ? { media: media(dias.map((d) => d.valor)), muestras: dias.length } : null);

export type InformeAgua = ReturnType<typeof componerInformeAgua>;
export type PuntoInforme = InformeAgua["puntos"][number];

/** `previos`: ICA7 promedio de cada punto en el mismo periodo de años anteriores, del más reciente al más antiguo. */
export function componerInformeAgua(estaciones: EstacionRed[], rango: Rango, filas: Fila[], previos: { rango: Rango; filas: FilaPrevia[] }[]) {
  const porSerie = Map.groupBy(filas, (f) => `${f.estacionId}|${f.parametro}`);
  const medidas = new Set(filas.map((f) => f.estacionId));
  const anteriores = previos.filter((p) => p.filas.some((f) => medidas.has(f.estacionId))).reverse();
  const evaluables = PARAMETROS.filter((p) => p.red === "MDC" && EVALUABLES.includes(p.codigo));

  const puntos = estaciones
    .filter((e) => medidas.has(e.id))
    .map((e) => {
      const codigo = codigoPunto(e.codigo);
      const serie = (p: string) => porSerie.get(`${e.id}|${p}`) ?? [];
      const ica7 = serie("ICA7");
      const tramo = tramoDe(codigo);
      const fosforo = resumen(serie("FOSFOROTOTAL"));
      return {
        id: e.id,
        codigo,
        nombre: e.nombre,
        municipio: e.municipio,
        corriente: corrienteDe(codigo),
        fechas: [...new Set(PARAMETROS_INFORME.flatMap((p) => serie(p).map((d) => d.fecha)))].sort(),
        ica7: ica7.length ? { ...resumen(ica7)!, minimo: ica7.reduce((m, d) => (d.valor < m.valor ? d : m)) as Dia } : null,
        icos: Object.fromEntries(ICOS.map((i) => [i.codigo, resumen(serie(i.codigo))])) as Record<CodigoIco, Resumen | null>,
        fosforo,
        anteriores: anteriores.map((a) => a.filas.find((f) => f.estacionId === e.id)?.promedio ?? null),
        tramo: tramo && { clave: tramo.clave, uso: tramo.uso, norma: tramo.norma },
        cumplimiento: evaluables.map((p) => {
          const objetivo = tramo?.objetivos[p.codigo];
          const r = objetivo && cumplimiento(serie(p.codigo), objetivo);
          return r && r.total ? r : null;
        }),
      };
    })
    .sort((a, b) => a.corriente.orden - b.corriente.orden || a.codigo.localeCompare(b.codigo, "es"));

  /** Los índices de cada muestra, en el orden de los puntos. */
  const muestras = puntos.flatMap((p) =>
    p.fechas.flatMap((fecha) => {
      const valor = (parametro: string) => porSerie.get(`${p.id}|${parametro}`)?.find((d) => d.fecha === fecha)?.valor ?? null;
      const m = { codigo: p.codigo, fecha, ica7: valor("ICA7"), icomi: valor("ICOMI"), icomo: valor("ICOMO"), icosus: valor("ICOSUS"), fosforo: valor("FOSFOROTOTAL") };
      return [m.ica7, m.icomi, m.icomo, m.icosus, m.fosforo].some((v) => v !== null) ? [m] : [];
    }),
  );

  return { rango, tipo: tipoInforme(rango), periodo: nombrePeriodo(rango), puntos, muestras, evaluables: evaluables.map(({ codigo, nombre, unidad }) => ({ codigo, nombre, unidad })), anteriores: anteriores.map((a) => a.rango) };
}

/** `estaciones`: los puntos de corrientes que pueden entrar en el informe. Solo quedan los que tienen muestras en el periodo. */
export async function armarInformeAgua(estaciones: EstacionRed[], rango: Rango): Promise<InformeAgua> {
  const ids = estaciones.map((e) => e.id);
  const previos = diasEntre(rango.desde, rango.hasta) > 366 ? [] : Array.from({ length: ANIOS_COMPARADOS }, (_, i) => mismoPeriodo(rango, i + 1));
  const [filas, ...antes] = await Promise.all([
    db.$queryRaw<Fila[]>`
      SELECT "estacionId", "parametro", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor", "menorQue" FROM "MonitoreoDato"
      WHERE "estacionId" = ANY(${ids}::text[]) AND "parametro" = ANY(${PARAMETROS_INFORME}::text[]) AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date
      ORDER BY "fecha"`,
    ...previos.map(
      (r) => db.$queryRaw<FilaPrevia[]>`
        SELECT "estacionId", avg("valor")::float8 AS promedio FROM "MonitoreoDato"
        WHERE "estacionId" = ANY(${ids}::text[]) AND "parametro" = 'ICA7' AND "fecha" BETWEEN ${r.desde}::date AND ${r.hasta}::date
        GROUP BY 1`,
    ),
  ]);
  return componerInformeAgua(
    estaciones,
    rango,
    filas,
    previos.map((r, i) => ({ rango: r, filas: antes[i] })),
  );
}

export const tituloInformeAgua = (tipo: TipoInforme) => `Informe ${tipo ? `${tipo} ` : ""}de calidad del agua en corrientes hídricas`;

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
const lista = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${/^Hi/.test(xs[xs.length - 1]) ? "e" : "y"} ${xs[xs.length - 1]}`);
const deCorriente = (p: PuntoInforme) => `${p.codigo} (${p.corriente.nombre})`;

/** Puntos en cada clase, en el orden de la escala. */
function reparto<T extends { nombre: string }>(escala: readonly T[], clases: T[]): string {
  return lista(escala.flatMap((k) => (clases.includes(k) ? [`${k.nombre} (${plural(clases.filter((c) => c === k).length, "punto", "puntos")})`] : [])));
}

/** Puntos por categoría del ICA7 promedio, en el orden de la escala. */
export const cuentasIca7 = (puntos: PuntoInforme[]) => CATEGORIAS_AGUA.map((_, i) => puntos.filter((p) => p.ica7 && categoriaAgua(p.ica7.media) === i).length);

export function lecturaIca7({ puntos, anteriores }: InformeAgua): LecturaInforme {
  const con = puntos.filter((p) => p.ica7 !== null).map((p) => ({ p, valor: p.ica7!.media, anterior: p.anteriores[p.anteriores.length - 1] ?? null }));
  if (con.length === 0) return informe(["Ningún punto tiene muestras con las siete variables del ICA7 en el periodo."], "Por lo anterior, no es posible calificar la calidad del agua con este índice.", "En consecuencia, se recomienda analizar las siete variables del ICA7 en cada muestreo.");
  const peor = con.reduce((m, x) => (x.valor < m.valor ? x : m));
  const mejor = con.reduce((m, x) => (x.valor > m.valor ? x : m));
  const texto = (x: (typeof con)[number]) => `${deCorriente(x.p)}, con ${textoIca7(x.valor)}, categoría ${CATEGORIAS_AGUA[categoriaAgua(x.valor)].nombre}`;
  const comparables = con.filter((x) => x.anterior !== null).map((x) => categoriaAgua(x.valor) - categoriaAgua(x.anterior!));
  const sin = puntos.length - con.length;
  const malas = con.filter((x) => categoriaAgua(x.valor) < 2).length;
  return informe([
    `Según el ICA7 promedio del periodo, los puntos se distribuyen en: ${reparto(CATEGORIAS_AGUA, con.map((x) => CATEGORIAS_AGUA[categoriaAgua(x.valor)]))}.`,
    ...(con.length > 1 ? [`El ICA7 más bajo corresponde a ${texto(peor)}.`, `El ICA7 más alto corresponde a ${texto(mejor)}.`] : []),
    ...(comparables.length > 0
      ? [
          `Frente a ${nombrePeriodo(anteriores[anteriores.length - 1]).replace(/^Año /, "")}, ${plural(comparables.filter((d) => d > 0).length, "punto mejoró", "puntos mejoraron")} de categoría, ${plural(comparables.filter((d) => d < 0).length, "desmejoró", "desmejoraron")} y ${plural(comparables.filter((d) => d === 0).length, "se mantuvo", "se mantuvieron")}.`,
        ]
      : []),
    ...(sin > 0 ? [`${plural(sin, "punto no tiene", "puntos no tienen")} ICA7 en el periodo porque a sus muestras les falta al menos una de las siete variables.`] : []),
  ],
  malas ? `Por lo anterior, la calidad del agua es desfavorable en ${malas} de ${plural(con.length, "punto", "puntos")}, en categoría Mala o Muy mala.` : "Por lo anterior, ningún punto presenta calidad del agua Mala o Muy mala.",
  malas ? `En consecuencia, se recomienda priorizar ${deCorriente(peor.p)} y revisar las variables que reducen su índice.` : "En consecuencia, no se requiere una medida; se recomienda mantener el muestreo.");
}

export function lecturaIcos({ puntos }: InformeAgua): LecturaInforme {
  const lecturas = ICOS.map(({ codigo, nombre }) => {
    const con = puntos.flatMap((p) => (p.icos[codigo] ? [{ p, valor: p.icos[codigo]!.media }] : []));
    if (con.length === 0) return `${codigo} (${nombre}): sin muestras con todas sus variables en el periodo.`;
    const mayor = con.reduce((m, x) => (x.valor > m.valor ? x : m));
    return `${codigo} (${nombre}): ${reparto(GRADOS_ICO, con.map((x) => gradoIco(x.valor)))}. El valor más alto es ${textoIca7(mayor.valor)}, en ${deCorriente(mayor.p)}.`;
  });
  const conFosforo = puntos.flatMap((p) => (p.fosforo ? [{ p, valor: p.fosforo.media }] : []));
  let trofia = "ICOTRO (trofia): sin muestras de fósforo total en el periodo.";
  if (conFosforo.length > 0) {
    const mayor = conFosforo.reduce((m, x) => (x.valor > m.valor ? x : m));
    trofia = `ICOTRO (trofia): ${reparto(ESTADOS_ICOTRO, conFosforo.map((x) => estadoIcotro(x.valor)))}. El fósforo total más alto es ${textoFosforo(mayor.valor)} mg/L, en ${deCorriente(mayor.p)}.${notaFosforo(conFosforo.map((x) => x.valor))}`;
  }
  /** El tipo de contaminación Alta o Muy alta que se presenta en más puntos. */
  const [extendida] = ICOS.map((i) => ({ ...i, altos: puntos.filter((p) => p.icos[i.codigo] && GRADOS_ICO.indexOf(gradoIco(p.icos[i.codigo]!.media)) >= 3).length })).sort((a, b) => b.altos - a.altos);
  const calculados = puntos.some((p) => ICOS.some((i) => p.icos[i.codigo]));
  const eutroficos = conFosforo.filter((p) => ESTADOS_ICOTRO.indexOf(estadoIcotro(p.valor)) >= 2).length;
  return informe(
    [...lecturas, trofia],
    !calculados
      ? conFosforo.length
        ? `Por lo anterior, en el periodo solo es posible establecer el estado trófico: ${plural(eutroficos, "punto está", "puntos están")} en estado Eutrófico o Hipereutrófico.`
        : "Por lo anterior, no es posible establecer qué tipo de contaminación predomina."
      : extendida.altos
        ? `Por lo anterior, la contaminación por ${extendida.nombre} es la más extendida: es Alta o Muy alta en ${plural(extendida.altos, "punto", "puntos")}.`
        : "Por lo anterior, ningún punto presenta contaminación Alta o Muy alta según los índices calculados.",
    !calculados
      ? "En consecuencia, se recomienda analizar en los próximos muestreos las variables de los índices ICOMI, ICOMO e ICOSUS."
      : extendida.altos
        ? `En consecuencia, se recomienda ${CONTROL[extendida.codigo]}.`
        : "En consecuencia, no se requiere una medida específica; se recomienda mantener el muestreo.",
  );
}

export function lecturaObjetivos({ puntos, evaluables }: InformeAgua): LecturaInforme {
  const evaluados = puntos.filter((p) => p.cumplimiento.some(Boolean));
  if (evaluados.length === 0) return informe(["Ningún punto del informe tiene objetivos de calidad asignados."], "Por lo anterior, no es posible evaluar el cumplimiento.", "En consecuencia, se recomienda incluir en el informe puntos de tramos con objetivo de calidad.");
  const todos = evaluados.filter((p) => p.cumplimiento.every((c) => !c || c.cumplen === c.total)).length;
  const porParametro = evaluables
    .map((e, i) => {
      const celdas = evaluados.flatMap((p) => p.cumplimiento[i] ?? []);
      return { codigo: e.codigo, nombre: e.nombre, cumplen: celdas.reduce((s, c) => s + c.cumplen, 0), total: celdas.reduce((s, c) => s + c.total, 0) };
    })
    .filter((e) => e.total > 0)
    .sort((a, b) => a.cumplen / a.total - b.cumplen / b.total);
  const menor = porParametro[0];
  const todas = menor.cumplen === menor.total;
  return informe([
    `${todos} de ${plural(evaluados.length, "punto evaluado cumplió", "puntos evaluados cumplieron")} los objetivos de calidad de su tramo en todas las muestras.`,
    todas
      ? "Todas las muestras cumplieron el objetivo de cada parámetro."
      : `El parámetro con menor cumplimiento fue ${menor.nombre}: ${porciento(menor.cumplen / menor.total)} de ${plural(menor.total, "muestra", "muestras")}.`,
  ],
  todas ? "Por lo anterior, el agua cumple los objetivos de calidad evaluados, en las fechas de muestreo." : `Por lo anterior, el parámetro que más limita el cumplimiento corresponde a ${menor.nombre[0].toLowerCase()}${menor.nombre.slice(1)}.`,
  todas ? "En consecuencia, no se requiere una medida de reducción; se recomienda mantener el muestreo." : `En consecuencia, se recomienda ${ACCION[menor.codigo] ?? "verificar en campo los puntos que no cumplen ese parámetro"}.`);
}
