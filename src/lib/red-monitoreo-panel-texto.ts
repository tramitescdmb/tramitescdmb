import type { Parametro, Rango } from "@/lib/red-monitoreo";
import { MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { deNombre, intervalo, lista, plural, pulirIndices } from "@/lib/red-monitoreo-formato";
import { cambio, completa, filtrar, medir, repartir, valorDe, type Conjunto, type Filtros, type Pieza, type Renglon } from "@/lib/red-monitoreo-panel";

/** Bloques de texto de un tablero. Sus marcas se cambian por el dato del periodo y los filtros puestos. */

type P = Pick<Parametro, "nombre" | "unidad" | "acumulado" | "limite" | "limiteAnual" | "max"> & { continua: boolean; porMunicipio?: true; sumaLugares?: true; soloMes?: true };

export const FRASES = { resumen: "Resumen", extremos: "Meses y estaciones", comparación: "Frente al año anterior", norma: "Frente a la norma" } as const;
export const DATOS = {
  parámetro: "Parámetro",
  periodo: "Periodo",
  lugar: "Lugar",
  promedio: "Promedio",
  "valor más alto": "Valor más alto",
  "fecha del más alto": "Mes del valor más alto",
  "estación del más alto": "Estación del valor más alto",
  "valor más bajo": "Valor más bajo",
  cambio: "Cambio frente al año anterior",
  "días sobre el límite": "Días sobre el límite",
  estaciones: "Número de estaciones",
  "último dato": "Último mes con datos",
} as const;
export type Marca = keyof typeof FRASES | keyof typeof DATOS;

const marcaDe = (t: string): Marca | null => {
  const k = t.trim().toLowerCase();
  return Object.hasOwn(FRASES, k) || Object.hasOwn(DATOS, k) ? (k as Marca) : null;
};

/** Si la marca sirve para el parámetro: no todos tienen un límite en la norma. */
export const aplica = (m: Marca, p: P) => (m === "norma" ? p.limiteAnual !== undefined || (p.limite !== undefined && p.continua) : m === "días sobre el límite" ? p.limite !== undefined && p.continua : true);

const mesLargo = (clave: string) => `${MESES[Number(clave.slice(5, 7)) - 1].toLowerCase()} de ${clave.slice(0, 4)}`;

function periodoDe(f: Filtros, rango: Rango): string {
  if (f.mes) return mesLargo(f.mes);
  const base = f.anio ?? intervalo(rango.desde, rango.hasta);
  return f.temporada ? `${MESES[Number(f.temporada) - 1].toLowerCase()}, ${base}` : base;
}

/** `restringido`: el bloque usa solo algunas estaciones, y el texto lo dice. */
export function calcularMarcas(c: Conjunto, p: P, rango: Rango, f: Filtros, restringido = false): Record<Marca, string> {
  const o = { p, continua: p.continua, medida: "usual" as const, filtros: f };
  const filas = filtrar(c, f, rango);
  const utiles = filas.filter((x) => completa(x, p.continua));
  const NADA = "sin datos";
  const con = (v: number) => `${numero(v).replace("-", "−")}${p.unidad ? ` ${p.unidad}` : ""}`;
  const estacion = (e: number) => c.estaciones[e].nombre;
  const nombre = deNombre(p);
  const usadas = [...new Set(filas.map((x) => x.e))];
  const elegida = (f.estacion || restringido) && usadas.length === 1 ? estacion(usadas[0]) : undefined;
  const lugar = elegida ? `la estación ${elegida}` : (f.municipio ?? (!restringido ? "la jurisdicción" : usadas.length > 1 && usadas.length <= 4 ? `las estaciones ${lista(usadas.map(estacion))}` : "las estaciones elegidas"));
  const periodo = periodoDe(f, rango);

  const v = valorDe(filas, o);
  const alto = utiles.length ? utiles.reduce((a, b) => (b.max > a.max ? b : a)) : null;
  const bajo = utiles.length ? utiles.reduce((a, b) => (b.min < a.min ? b : a)) : null;
  const d = cambio(c, filas, o);
  const igual = d && v && Math.abs(d.valor) < Math.abs(v.valor) / 100;
  const sobre = p.limite && p.continua ? valorDe(filas, { ...o, medida: "sobre" }) : null;
  const promedio = p.acumulado ? "promedio mensual" : "promedio";

  const extremos: string[] = [];
  const porMes = repartir(c, "mes", rango, o).sort((a, b) => b.valor - a.valor);
  if (porMes.length > 1) extremos.push(`El mes con el ${p.acumulado ? "total" : "promedio"} más alto fue ${mesLargo(porMes[0].clave)} (${con(porMes[0].valor)}) y el más bajo, ${mesLargo(porMes.at(-1)!.clave)} (${con(porMes.at(-1)!.valor)}).`);
  const porEstacion = repartir(c, "estacion", rango, o);
  if (porEstacion.length > 1) extremos.push(`Por ${p.porMunicipio ? "municipio" : "estación"}, el ${promedio} más alto fue el de ${porEstacion[0].etiqueta} (${con(porEstacion[0].valor)}) y el más bajo, el de ${porEstacion.at(-1)!.etiqueta} (${con(porEstacion.at(-1)!.valor)}).`);

  const norma: string[] = [];
  const m = p.limiteAnual === undefined ? null : medir(c, p, p.continua, rango, f);
  if (m) norma.push(`En ${m.anio}, el promedio de ${nombre} fue ${con(m.valor)}, ${m.valor > m.tope ? "por encima" : m.valor === m.tope ? "igual" : "por debajo"} del límite anual de ${con(m.tope)} (Resolución 2254 de 2017).`.replace("igual del", "igual al"));
  if (sobre) norma.push(`${sobre.valor === 0 ? "Ningún día superó" : `El ${numero(sobre.valor)} % de los días superó`} el límite de ${con(p.limite!.valor)}: ${p.limite!.texto[0].toLowerCase()}${p.limite!.texto.slice(1)}.`);

  const marcas: Record<Marca, string> = {
    resumen: v && alto ? `El ${promedio} de ${nombre} en ${lugar} fue ${con(v.valor)} (${periodo}${elegida ? "" : `; ${(p.porMunicipio ? plural(v.estaciones, "municipio", "municipios") : plural(v.estaciones, "estación", "estaciones"))} con datos`}). ${p.acumulado ? (p.soloMes ? "El mes más alto fue de" : "El día más alto fue de") : "El valor más alto fue"} ${con(alto.max)}, en ${mesLargo(alto.clave)}${elegida ? "" : `, en ${estacion(alto.e)}`}.` : `No hay datos suficientes de ${nombre} (${periodo}).`,
    extremos: extremos.join(" ") || "No hay varios meses ni varias estaciones para comparar.",
    comparación: !d ? `No hay meses de ${nombre} que se puedan comparar con los del año anterior.` : igual ? `El ${promedio} de ${nombre} fue casi igual al de los mismos meses del año anterior.` : `El ${promedio} de ${nombre} fue ${con(Math.abs(d.valor))} ${d.valor > 0 ? "más alto" : "más bajo"} que en los mismos meses del año anterior.`,
    norma: norma.join(" ") || (aplica("norma", p) ? `No hay datos suficientes de ${nombre} para comparar con la norma.` : `${p.nombre} no tiene un límite diario ni anual en esta red.`),
    parámetro: p.nombre,
    periodo,
    lugar,
    promedio: v ? con(v.valor) : NADA,
    "valor más alto": alto ? con(alto.max) : NADA,
    "fecha del más alto": alto ? mesLargo(alto.clave) : NADA,
    "estación del más alto": alto ? estacion(alto.e) : NADA,
    "valor más bajo": bajo ? con(bajo.min) : NADA,
    cambio: d ? `${d.valor > 0 ? "+" : ""}${con(d.valor)}` : NADA,
    "días sobre el límite": sobre ? `${numero(sobre.valor)} %` : NADA,
    estaciones: String(new Set(filas.map((x) => x.e)).size),
    "último dato": filas.length ? mesLargo(filas.reduce((a, b) => (b.clave > a.clave ? b : a)).clave) : NADA,
  };
  return Object.fromEntries(Object.entries(marcas).map(([k, t]) => [k, pulirIndices(t)])) as Record<Marca, string>;
}

/** Lo de las plantillas y lo guardado como texto: «# » es un título, «- » una viñeta y entre corchetes va un dato. */
export function leerTexto(texto: string): Renglon[] {
  return texto.split("\n").map((linea) => {
    const [tipo, resto] = linea.startsWith("# ") ? (["titulo", linea.slice(2)] as const) : linea.startsWith("- ") ? (["vineta", linea.slice(2)] as const) : (["parrafo", linea] as const);
    return { tipo, trozos: resto.split(/(\[[^[\]\n]+\])/).flatMap((x) => (x ? [x.startsWith("[") && marcaDe(x.slice(1, -1)) ? { dato: marcaDe(x.slice(1, -1))! } : { texto: x }] : [])) };
  });
}

export const renglonesDe = (z: Pick<Pieza, "renglones" | "texto">): Renglon[] => z.renglones ?? (z.texto ? leerTexto(z.texto) : []);
export const hayTexto = (rs: Renglon[]) => rs.some((r) => r.imagen || r.trozos.some((t) => t.dato || t.texto?.trim()));
export const usaDatos = (z: Pick<Pieza, "renglones" | "texto">) => renglonesDe(z).some((r) => r.trozos.some((t) => t.dato && marcaDe(t.dato)));

export type Marcas = Partial<Record<Marca, string>> | null;
export const nombreMarca = (k: string) => ({ ...FRASES, ...DATOS })[k as Marca] ?? k;
/** El valor de una marca; mientras llegan los datos, puntos suspensivos. */
export const valorMarca = (k: string, marcas: Marcas) => marcas?.[k as Marca] ?? "…";

/** El número de cada renglón de una lista numerada; vuelve a 1 cuando la lista se corta. */
export const numerar = (rs: Renglon[]) => rs.reduce<number[]>((xs, r, i) => [...xs, r.tipo === "numero" ? (xs[i - 1] ?? 0) + 1 : 0], []);

export function textoPlano(rs: Renglon[], marcas: Marcas): string[] {
  const n = numerar(rs);
  return rs.map((r, i) => (r.imagen ? `[Imagen${r.pie ? `: ${r.pie}` : ""}]` : "") + (r.tipo === "vineta" ? "• " : r.tipo === "numero" ? `${n[i]}. ` : "") + r.trozos.map((t) => (t.dato ? valorMarca(t.dato, marcas) : (t.texto ?? ""))).join(""));
}
