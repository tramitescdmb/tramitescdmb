import { z } from "zod";
import { FRACCION_MES, sumarDias, type Parametro, type Rango } from "@/lib/red-monitoreo";
import { claveTexto, sitioDe } from "@/lib/red-monitoreo-constructor";
import { media, MESES } from "@/lib/red-monitoreo-estadistica";

/** Tableros propios: varias piezas que comparten periodo y filtros. Sin acceso a la base ni a la pantalla. */

export const MAX_PIEZAS = 40;
export const MAX_PAGINAS = 8;
export const MAX_VISTAS = 12;
export const MAX_TEXTO = 6000;

/** Un renglón de un bloque de texto. `dato` es una marca que se cambia por su valor al mostrarla. */
export const RENGLONES = ["parrafo", "titulo", "subtitulo", "vineta", "numero", "imagen"] as const;
export const ANCHOS_IMAGEN = ["33", "50", "100"] as const;
const marcado = z.literal(true).optional();
const trozo = z.object({ texto: z.string().max(MAX_TEXTO).optional(), dato: z.string().max(80).optional(), negrita: marcado, cursiva: marcado, subrayado: marcado });
const renglon = z.object({ tipo: z.enum(RENGLONES), trozos: z.array(trozo).max(300), imagen: z.string().max(50).optional(), ancho: z.enum(ANCHOS_IMAGEN).optional(), pie: z.string().max(200).optional() });
export type Trozo = z.infer<typeof trozo>;
export type Renglon = z.infer<typeof renglon>;

export const PIEZAS = {
  cifra: "Cifra",
  medidor: "Medidor",
  lineas: "Líneas",
  areas: "Áreas",
  columnas: "Columnas",
  barras: "Barras",
  apiladas: "100 % por categoría",
  torta: "Torta por categoría",
  matriz: "Matriz de colores",
  tabla: "Tabla",
  mapa: "Mapa",
  dispersion: "Dispersión",
  texto: "Texto",
} as const;
export type TipoPieza = keyof typeof PIEZAS;

export const DIMENSIONES = { anio: "Año", mes: "Mes a mes", temporada: "Mes del año", municipio: "Municipio", estacion: "Estación" } as const;
export type Dimension = keyof typeof DIMENSIONES;

/** Por qué se puede repartir cada pieza. La primera es la usual. */
export const REPARTOS: Record<TipoPieza, Dimension[]> = {
  cifra: [],
  medidor: [],
  lineas: ["mes", "anio", "temporada"],
  areas: ["mes", "anio"],
  columnas: ["anio", "mes", "temporada"],
  barras: ["estacion", "municipio"],
  apiladas: ["anio", "temporada", "municipio", "estacion"],
  torta: [],
  tabla: ["mes", "anio", "temporada", "estacion", "municipio"],
  matriz: ["temporada", "estacion", "municipio"],
  mapa: ["estacion", "municipio"],
  dispersion: [],
  texto: [],
};

export const MEDIDAS = ["usual", "maximo", "minimo", "sobre", "cambio", "movil"] as const;
export type Medida = (typeof MEDIDAS)[number];

export const nombreMedida = (m: Medida, p: Pick<Parametro, "acumulado">) =>
  ({ usual: p.acumulado ? "Total" : "Promedio", maximo: "Valor más alto", minimo: "Valor más bajo", sobre: "Días sobre el límite", cambio: "Cambio frente al año anterior", movil: "Promedio móvil de 12 meses" })[m];

/** Las medidas que tienen sentido para la pieza y el parámetro. */
export function medidasPara(tipo: TipoPieza, por: Dimension | undefined, p: Pick<Parametro, "limite" | "acumulado">, continua: boolean): Medida[] {
  if (tipo === "medidor") return ["usual"];
  if (tipo === "apiladas" || tipo === "torta" || tipo === "texto") return [];
  if (tipo === "dispersion") return ["usual", "maximo", "minimo"];
  return [
    "usual",
    "maximo",
    "minimo",
    ...(p.limite && continua ? (["sobre"] as const) : []),
    ...((tipo === "columnas" || tipo === "barras" || tipo === "tabla") && por !== "temporada" && por !== "mes" ? (["cambio"] as const) : []),
    ...((tipo === "lineas" || tipo === "areas") && por === "mes" && continua && !p.acumulado ? (["movil"] as const) : []),
  ];
}

export const unidadMedida = (m: Medida, p: Pick<Parametro, "unidad">) => (m === "sobre" ? "% de los días" : (p.unidad ?? ""));

// ── Lo que se guarda ────────────────────────────────────────────────────────

const corto = z.string().max(80);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const filtros = z.object({ anio: z.string().regex(/^\d{4}$/).optional(), mes: z.string().regex(/^\d{4}-\d{2}$/).optional(), temporada: z.string().regex(/^\d{2}$/).optional(), municipio: corto.optional(), estacion: corto.optional() });
const pieza = z.object({
  id: corto,
  tipo: z.enum(Object.keys(PIEZAS) as [TipoPieza, ...TipoPieza[]]),
  titulo: z.string().max(120).optional(),
  texto: z.string().max(MAX_TEXTO).optional(),
  renglones: z.array(renglon).max(400).optional(),
  red: z.enum(["AIRE", "MDC", "RHC"]),
  parametro: corto,
  red2: z.enum(["AIRE", "MDC", "RHC"]).optional(),
  parametro2: corto.optional(),
  por: z.enum(Object.keys(DIMENSIONES) as [Dimension, ...Dimension[]]).optional(),
  medida: z.enum(MEDIDAS),
  meta: z.number().positive().max(1e9).optional(),
  ancho: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  pagina: corto.optional(),
  /** Las que entran en esta gráfica; sin ellas, todas las que tienen datos. */
  estaciones: z.array(corto).max(300).optional(),
  /** En líneas: una por estación en vez de todas en conjunto. */
  separar: z.literal(true).optional(),
});
const panel = z.object({
  tipo: z.literal("tablero"),
  periodo: z.union([z.object({ clave: z.enum(["1", "2", "5", "10", "todo"]) }), z.object({ desde: fecha, hasta: fecha })]),
  filtros,
  piezas: z.array(pieza).max(MAX_PIEZAS),
  paginas: z.array(z.object({ id: corto, nombre: z.string().min(1).max(60) })).max(MAX_PAGINAS).optional(),
  vistas: z.array(z.object({ nombre: z.string().min(1).max(60), filtros })).max(MAX_VISTAS),
});

export type Filtros = z.infer<typeof filtros>;
export type Pieza = z.infer<typeof pieza>;
export type Panel = z.infer<typeof panel>;

/** Las páginas del tablero con sus piezas. Una pieza sin página, o de una que ya no existe, va en la primera. */
export function porPaginas(d: Pick<Panel, "paginas" | "piezas">): { id: string; nombre: string; piezas: Pieza[] }[] {
  const paginas = d.paginas?.length ? d.paginas : [{ id: "1", nombre: "Página 1" }];
  const ids = new Set(paginas.map((p) => p.id));
  return paginas.map((p, i) => ({ ...p, piezas: d.piezas.filter((z) => (z.pagina && ids.has(z.pagina) ? z.pagina === p.id : i === 0)) }));
}

/** Los tableros se guardan como JSON en el mismo campo de los informes, que guardan una dirección. */
export const esPanel = (consulta: string) => consulta.startsWith("{");

export function leerPanel(consulta: string): Panel | null {
  try {
    const r = panel.safeParse(JSON.parse(consulta));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export function describirPanel(consulta: string): string | null {
  const p = leerPanel(consulta);
  return p && `Informe · ${p.piezas.length} ${p.piezas.length === 1 ? "elemento" : "elementos"}${p.paginas && p.paginas.length > 1 ? ` en ${p.paginas.length} páginas` : ""}`;
}

// ── Datos ───────────────────────────────────────────────────────────────────

export type EstacionPanel = { id: string; nombre: string; municipio: string | null; lat: number | null; lon: number | null };
/** Un mes, o un día, de una estación. `cuentas`: datos en cada categoría oficial, si se pidieron. */
export type Fila = { e: number; clave: string; suma: number; n: number; max: number; min: number; sobre: number; cuentas?: number[] };
export type Conjunto = { estaciones: EstacionPanel[]; filas: Fila[]; categorias: { nombre: string; fondo: string }[] | null };

export const claveConjunto = (red: string, parametro: string) => `${red}|${parametro}`;

const CLAVES = ["anio", "mes", "temporada", "municipio", "estacion"] as const;

/** La pieza que originó un filtro lo muestra resaltado, y no se filtra a sí misma. */
export type Origen = Partial<Record<keyof Filtros, string>>;
export function filtrosDePieza(f: Filtros, origen: Origen, id: string): Filtros {
  return Object.fromEntries(CLAVES.flatMap((k) => (f[k] && origen[k] !== id ? [[k, f[k]]] : [])));
}

const deTiempo = (clave: string, f: Filtros) => (!f.anio || clave.slice(0, 4) === f.anio) && (!f.mes || clave.slice(0, 7) === f.mes) && (!f.temporada || clave.slice(5, 7) === f.temporada);
const deLugar = (e: EstacionPanel, f: Filtros) => (!f.municipio || e.municipio === f.municipio) && (!f.estacion || sitioDe(e.id) === f.estacion);

export function filtrar(c: Conjunto, f: Filtros, rango: Rango): Fila[] {
  const [desde, hasta] = [rango.desde.slice(0, 7), rango.hasta.slice(0, 7)];
  const pasa = c.estaciones.map((e) => deLugar(e, f));
  return c.filas.filter((x) => pasa[x.e] && x.clave.slice(0, 7) >= desde && x.clave.slice(0, 7) <= hasta && deTiempo(x.clave, f));
}

/** El mismo conjunto con solo las filas de las estaciones elegidas. */
export function soloEstaciones(c: Conjunto, ids: string[] | undefined): Conjunto {
  if (!ids?.length) return c;
  const pasa = c.estaciones.map((e) => ids.includes(sitioDe(e.id)));
  return { ...c, filas: c.filas.filter((f) => pasa[f.e]) };
}

/** Datos en cada categoría oficial durante todo el periodo, para la torta. */
export function repartirCategorias(c: Conjunto, f: Filtros, rango: Rango): { etiqueta: string; color: string; valor: number }[] {
  const filas = filtrar(c, f, rango);
  return (c.categorias ?? []).map((k, i) => ({ etiqueta: k.nombre, color: k.fondo, valor: filas.reduce((s, x) => s + (x.cuentas?.[i] ?? 0), 0) }));
}

const diasMes = (clave: string) => new Date(Date.UTC(Number(clave.slice(0, 4)), Number(clave.slice(5, 7)), 0)).getUTCDate();
export const completa = (f: Fila, continua: boolean) => !continua || f.clave.length === 10 || f.n >= diasMes(f.clave) * FRACCION_MES;

/** Los días que debería tener el año, o solo los del mes que esté filtrado. */
function diasEsperados(anio: string, f: Filtros) {
  const meses = f.mes ? [f.mes.slice(5)] : f.temporada ? [f.temporada] : Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
  return meses.reduce((s, m) => s + diasMes(`${anio}-${m}`), 0);
}

export type Punto = { clave: string; etiqueta: string; valor: number; estaciones: number };
/** `sumaLugares`: el valor de varios lugares es su suma, como en los incendios, y no su promedio. */
type Acumula = Pick<Parametro, "acumulado"> & { sumaLugares?: true };
type Opciones = { p: Acumula; continua: boolean; medida: Medida; filtros: Filtros };

const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mayor = (xs: number[]) => xs.reduce((a, b) => Math.max(a, b));
const menor = (xs: number[]) => xs.reduce((a, b) => Math.min(a, b));

/** Lo de una estación en un grupo. `dias`: los del grupo, si es un año; sin ellos se resumen meses o días sueltos. */
function deEstacion(filas: Fila[], { p, continua, medida }: Opciones, dias?: number): number | null {
  const utiles = dias === undefined ? filas.filter((f) => completa(f, continua)) : filas;
  const n = suma(utiles.map((f) => f.n));
  if (n === 0 || (dias !== undefined && continua && n < dias * FRACCION_MES)) return null;
  if (medida === "maximo") return mayor(utiles.map((f) => f.max));
  if (medida === "minimo") return menor(utiles.map((f) => f.min));
  if (medida === "sobre") return (100 * suma(utiles.map((f) => f.sobre))) / n;
  const total = suma(utiles.map((f) => f.suma));
  if (!p.acumulado) return total / n;
  // El total de un año con días faltantes se lleva a los días del año, igual que en las demás pantallas del módulo.
  return dias === undefined ? media(utiles.map((f) => f.suma)) : (total / n) * dias;
}

const reunir = (xs: number[], m: Medida) => (m === "maximo" ? mayor(xs) : m === "minimo" ? menor(xs) : media(xs));

/** Un valor con todas las filas: cada estación pesa igual. */
export function valorDe(filas: Fila[], o: Opciones, dias?: number): { valor: number; estaciones: number } | null {
  const xs = [...Map.groupBy(filas, (f) => f.e).values()].flatMap((g) => deEstacion(g, o, dias) ?? []);
  return xs.length ? { valor: o.p.sumaLugares && o.medida === "usual" ? suma(xs) : reunir(xs, o.medida), estaciones: xs.length } : null;
}

const grupoDe = (por: Dimension, c: Conjunto) => (f: Fila) =>
  por === "anio" ? f.clave.slice(0, 4) : por === "mes" ? f.clave : por === "temporada" ? f.clave.slice(5, 7) : por === "municipio" ? (c.estaciones[f.e].municipio ?? "") : sitioDe(c.estaciones[f.e].id);

const etiquetaDe = (por: Dimension, clave: string, c: Conjunto) =>
  por === "temporada" ? MESES[Number(clave) - 1] : por === "municipio" ? clave : por === "estacion" ? (c.estaciones.find((e) => sitioDe(e.id) === clave)?.nombre ?? clave) : claveTexto(clave);

const esTiempo = (d: Dimension) => d === "anio" || d === "mes" || d === "temporada";

export function repartir(c: Conjunto, por: Dimension, rango: Rango, o: Opciones): Punto[] {
  if (o.medida === "movil") return movil(c, rango, o);
  const grupos = Map.groupBy(filtrar(c, o.filtros, rango), grupoDe(por, c));
  const puntos = [...grupos].flatMap(([clave, filas]): Punto[] => {
    if (!clave) return [];
    const v = o.medida === "cambio" ? cambio(c, filas, o, por === "mes" ? 1 : MINIMO_CAMBIO) : valorDe(filas, o, por === "anio" ? diasEsperados(clave, o.filtros) : undefined);
    return v ? [{ clave, etiqueta: etiquetaDe(por, clave, c), ...v }] : [];
  });
  return esTiempo(por) ? puntos.sort((a, b) => a.clave.localeCompare(b.clave)) : puntos.sort((a, b) => b.valor - a.valor);
}

const anioAntes = (clave: string) => `${Number(clave.slice(0, 4)) - 1}${clave.slice(4)}`;
/** Meses de una misma estación con dato en los dos años que se necesitan para comparar. */
export const MINIMO_CAMBIO = 3;

/**
 * Diferencia media entre cada mes y el mismo mes del año anterior, en la misma estación: así no la altera que unas
 * estaciones entren o salgan de la red. Los datos traen un año más hacia atrás para esto.
 */
export function cambio(c: Conjunto, filas: Fila[], { p, continua }: Pick<Opciones, "p" | "continua">, minimo = MINIMO_CAMBIO): { valor: number; estaciones: number } | null {
  const antes = new Map(c.filas.map((f) => [`${f.e}|${f.clave}`, f]));
  const valor = (f: Fila) => (p.acumulado ? f.suma : f.suma / f.n);
  const pares = filas.flatMap((f) => {
    const a = antes.get(`${f.e}|${anioAntes(f.clave)}`);
    return a && completa(f, continua) && completa(a, continua) ? [{ e: f.e, d: valor(f) - valor(a) }] : [];
  });
  if (pares.length < minimo) return null;
  const porEstacion = [...Map.groupBy(pares, (x) => x.e).values()].map((g) => media(g.map((x) => x.d)));
  return { valor: (p.sumaLugares ? suma : media)(porEstacion), estaciones: porEstacion.length };
}

/** Promedio de los 12 meses que terminan en cada mes, con 9 o más. */
function movil(c: Conjunto, rango: Rango, o: Opciones): Punto[] {
  const lugar = { municipio: o.filtros.municipio, estacion: o.filtros.estacion };
  const usual = { ...o, medida: "usual" as const, filtros: lugar };
  const meses = new Map(repartir(c, "mes", { desde: "0000-01-01", hasta: rango.hasta }, usual).map((x) => [x.clave, x]));
  return [...meses.values()].flatMap((x): Punto[] => {
    if (x.clave < rango.desde.slice(0, 7) || !deTiempo(x.clave, o.filtros)) return [];
    const ventana = Array.from({ length: 12 }, (_, i) => meses.get(new Date(Date.UTC(Number(x.clave.slice(0, 4)), Number(x.clave.slice(5)) - 1 - i, 1)).toISOString().slice(0, 7))).filter((v) => v !== undefined);
    return ventana.length >= 9 ? [{ ...x, valor: media(ventana.map((v) => v.valor)) }] : [];
  });
}

/** Porcentaje de los datos en cada categoría oficial. */
export function apilar(c: Conjunto, por: Dimension, rango: Rango, f: Filtros): { clave: string; etiqueta: string; partes: number[]; total: number }[] {
  const n = c.categorias?.length ?? 0;
  const barras = [...Map.groupBy(filtrar(c, f, rango), grupoDe(por, c))].flatMap(([clave, filas]) => {
    const cuentas = Array.from({ length: n }, (_, i) => suma(filas.map((x) => x.cuentas?.[i] ?? 0)));
    const total = suma(cuentas);
    return clave && total ? [{ clave, etiqueta: etiquetaDe(por, clave, c), partes: cuentas.map((x) => (100 * x) / total), total }] : [];
  });
  return barras.sort((a, b) => (esTiempo(por) ? a.clave.localeCompare(b.clave) : a.etiqueta.localeCompare(b.etiqueta, "es")));
}

export type FilaMatriz = { clave: string; etiqueta: string; celdas: (number | null)[]; total: number | null };

/** Filas por mes del año, municipio o estación, y columnas por año, con el resumen de cada fila y de cada columna. */
export function matriz(c: Conjunto, por: Dimension, rango: Rango, o: Opciones): { anios: string[]; filas: FilaMatriz[]; totales: (number | null)[] } {
  const filas = filtrar(c, o.filtros, rango);
  const anios = [...new Set(filas.map((f) => f.clave.slice(0, 4)))].sort();
  const celda = (g: Fila[], anio: string) => valorDe(g.filter((f) => f.clave.startsWith(anio)), o, por === "temporada" ? undefined : diasEsperados(anio, o.filtros))?.valor ?? null;
  const total = (xs: (number | null)[]) => {
    const con = xs.filter((x) => x !== null);
    return con.length ? reunir(con, o.medida) : null;
  };
  const cuerpo = [...Map.groupBy(filas, grupoDe(por, c))].flatMap(([clave, g]): FilaMatriz[] => {
    const celdas = anios.map((a) => celda(g, a));
    return clave && celdas.some((x) => x !== null) ? [{ clave, etiqueta: etiquetaDe(por, clave, c), celdas, total: total(celdas) }] : [];
  });
  cuerpo.sort((a, b) => (por === "temporada" ? a.clave.localeCompare(b.clave) : a.etiqueta.localeCompare(b.etiqueta, "es")));
  return { anios, filas: cuerpo, totales: anios.map((a) => valorDe(filas.filter((f) => f.clave.startsWith(a)), o, diasEsperados(a, o.filtros))?.valor ?? null) };
}

export type ParPanel = { clave: string; etiqueta: string; x: number; y: number };

/** Los dos parámetros, mes a mes, en la misma estación o, si no comparten ninguna, en el mismo municipio. */
export function cruzar(a: Conjunto, b: Conjunto, rango: Rango, oa: Opciones, ob: Opciones): { lugar: "estación" | "municipio"; pares: ParPanel[] } {
  const conDatos = (c: Conjunto) => c.filas.map((f) => sitioDe(c.estaciones[f.e].id));
  const deB = new Set(conDatos(b));
  const lugar = conDatos(a).some((x) => deB.has(x)) ? "estación" : "municipio";
  const valores = (c: Conjunto, o: Opciones) => {
    const por = grupoDe(lugar === "estación" ? "estacion" : "municipio", c);
    return new Map([...Map.groupBy(filtrar(c, o.filtros, rango), (f) => `${por(f)}|${f.clave}`)].flatMap(([k, g]) => {
      const v = k.startsWith("|") ? null : valorDe(g, o);
      return v ? [[k, v.valor] as const] : [];
    }));
  };
  const [xs, ys] = [valores(a, oa), valores(b, ob)];
  return {
    lugar,
    pares: [...xs].flatMap(([k, x]) => {
      const y = ys.get(k);
      const [sitio, clave] = k.split("|");
      return y === undefined ? [] : [{ clave: sitio, etiqueta: `${etiquetaDe(lugar === "estación" ? "estacion" : "municipio", sitio, a)}, ${claveTexto(clave)}`, x, y }];
    }),
  };
}

/** Desde cuándo pedir los datos: un año más, para comparar con el anterior y para el promedio móvil. */
export const conUnAnioMas = (r: Rango): Rango => ({ desde: `${anioAntes(r.desde).slice(0, 7)}-01`, hasta: r.hasta });

/** El periodo del tablero se cuenta por meses completos: el mes de cada extremo entra entero. */
export function mesesEnteros(r: Rango): Rango {
  const fin = `${r.hasta.slice(0, 7)}-01`;
  return { desde: `${r.desde.slice(0, 7)}-01`, hasta: sumarDias(fin, diasMes(fin) - 1) };
}

/** Cómo se unen dos parámetros de un tablero: por las estaciones que comparten o, si no hay, por los municipios. */
export function relacionar(a: Conjunto, b: Conjunto): { estaciones: number; municipios: number } {
  const comunes = (de: (c: Conjunto) => (string | null)[]) => {
    const deB = new Set(de(b));
    return new Set(de(a).filter((x) => x && deB.has(x))).size;
  };
  return { estaciones: comunes((c) => c.estaciones.map((e) => sitioDe(e.id))), municipios: comunes((c) => c.estaciones.map((e) => e.municipio)) };
}

/**
 * Lo que compara un medidor. Con límite anual en la norma, el promedio del último año con el 75 % de sus días frente a ese
 * límite; un promedio de varios años no se puede comparar con él. En los índices, el promedio en su escala de 0 a 1.
 * Con `meta`, el promedio del periodo frente al valor que escribió la persona.
 */
export function medir(c: Conjunto, p: Acumula & Pick<Parametro, "max" | "limiteAnual">, continua: boolean, rango: Rango, f: Filtros, meta?: number): { valor: number; tope: number; anio: string | null; estaciones: number } | null {
  const o: Opciones = { p, continua, medida: "usual", filtros: f };
  if (meta !== undefined || p.limiteAnual === undefined) {
    const v = meta !== undefined || p.max === 1 ? valorDe(filtrar(c, f, rango), o) : null;
    return v && { ...v, tope: meta ?? 1, anio: null };
  }
  // Un solo mes tampoco se compara con el límite de un año.
  const ultimo = repartir(c, "anio", rango, { ...o, filtros: { ...f, mes: undefined, temporada: undefined } }).at(-1);
  return ultimo ? { valor: ultimo.valor, tope: p.limiteAnual, anio: ultimo.clave, estaciones: ultimo.estaciones } : null;
}

// ── Plantillas ──────────────────────────────────────────────────────────────

const de = (red: Pieza["red"], parametro: string) => (tipo: TipoPieza, ancho: 1 | 2 | 3, mas: Partial<Pieza> = {}): Pieza => ({ id: "", tipo, red, parametro, medida: "usual", ancho, por: REPARTOS[tipo][0], ...mas });
const [pm25, pm10, ica7, od, lluvia] = [de("AIRE", "PM25"), de("AIRE", "PM10"), de("MDC", "ICA7"), de("MDC", "OD"), de("AIRE", "PRECIP")];
const [incendios, lluviaSat] = [de("AIRE", "INCENDIOS"), de("RHC", "LLUVIASATELITE")];
const [dbo, oxigeno, solidos, coliformes] = [de("MDC", "DBO5"), de("MDC", "OD"), de("MDC", "SOLIDOSSUSPENDIDOS"), de("MDC", "COLIFORMESFECALES")];
const cargaDbo = de("MDC", "CARGA_DBO5");

export const PLANTILLAS: { nombre: string; detalle: string; periodo: "2" | "5"; piezas: Pieza[] }[] = [
  {
    nombre: "Resumen de la jurisdicción",
    detalle: "Aire, agua, carga contaminante, incendios y lluvia de los 13 municipios, con su lectura en palabras.",
    periodo: "5",
    piezas: [
      pm25("texto", 3, { texto: "# Calidad del aire\n[resumen]\n\n[norma]" }),
      pm25("columnas", 2),
      pm25("apiladas", 1),
      ica7("texto", 3, { texto: "# Calidad del agua\nEl ICA7 es la calificación del agua, de 0 (muy mala) a 1 (buena). [resumen]" }),
      ica7("barras", 2, { por: "municipio" }),
      ica7("torta", 1),
      cargaDbo("texto", 3, { texto: "# Carga contaminante\nEs la cantidad de contaminante que transporta la corriente en un día. La DBO5 mide la materia orgánica, como la de las aguas residuales. [resumen]" }),
      cargaDbo("torta", 1, { titulo: "Muestras frente a la carga máxima" }),
      cargaDbo("barras", 2),
      incendios("texto", 3, { texto: "# Puntos de calor\nPuntos de calor que detecta el satélite dentro de los municipios. [resumen]" }),
      incendios("columnas", 1),
      incendios("barras", 2, { por: "municipio" }),
      lluviaSat("texto", 3, { texto: "# Lluvia\nEstimación por satélite, que cubre también los municipios sin estación. [resumen]" }),
      lluviaSat("columnas", 2, { por: "temporada" }),
      lluviaSat("barras", 1, { por: "municipio" }),
    ],
  },
  {
    nombre: "Calidad del aire",
    detalle: "PM2.5 y PM10: cifras, evolución, estaciones, categorías y mapa.",
    periodo: "5",
    piezas: [pm25("cifra", 1), pm10("cifra", 1), pm25("medidor", 1), pm25("lineas", 2), pm25("barras", 1), pm25("apiladas", 1), pm25("matriz", 2), pm25("mapa", 1), pm25("dispersion", 2, { red2: "AIRE", parametro2: "PRECIP" })],
  },
  {
    nombre: "Corrientes hídricas",
    detalle: "ICA7 y oxígeno disuelto por año, municipio y punto.",
    periodo: "5",
    piezas: [ica7("cifra", 1), od("cifra", 1), ica7("cifra", 1, { medida: "minimo" }), ica7("apiladas", 2), ica7("mapa", 1), ica7("barras", 1, { por: "municipio" }), ica7("matriz", 2, { por: "municipio" })],
  },
  {
    nombre: "Objetivos de calidad del agua",
    detalle: "Muestras que cumplen y que no cumplen el objetivo de calidad de su tramo del río.",
    periodo: "5",
    piezas: [
      dbo("texto", 3, { texto: "# Objetivos de calidad del agua\nEl objetivo de calidad es el valor que la CDMB fijó para cada tramo de río, según el uso del agua. Se presenta el número de muestras que lo cumplen.\n- DBO5: materia orgánica, como la de las aguas residuales.\n- Oxígeno disuelto: disponible para la vida acuática; se exige un mínimo.\n- Sólidos suspendidos: tierra y residuos que enturbian el agua.\n- Coliformes fecales: bacterias de origen fecal." }),
      dbo("apiladas", 2, { por: "municipio" }),
      dbo("torta", 1),
      oxigeno("apiladas", 2, { por: "municipio" }),
      oxigeno("torta", 1),
      solidos("apiladas", 2, { por: "municipio" }),
      solidos("torta", 1),
      coliformes("apiladas", 2, { por: "municipio" }),
      coliformes("torta", 1),
    ],
  },
  {
    nombre: "Incendios y clima",
    detalle: "Incendios y lluvia de cada municipio, vistos por satélite.",
    periodo: "5",
    piezas: [
      incendios("texto", 3, { texto: "# Puntos de calor\nPuntos de calor que detecta el satélite dentro de los municipios. [resumen]\n\n[comparación]" }),
      incendios("columnas", 1),
      incendios("columnas", 2, { por: "temporada" }),
      incendios("barras", 1, { por: "municipio" }),
      incendios("mapa", 2, { por: "municipio" }),
      lluviaSat("texto", 3, { texto: "# Lluvia\n[resumen]" }),
      lluviaSat("lineas", 2),
      lluviaSat("barras", 1, { por: "municipio" }),
    ],
  },
  {
    nombre: "Carga contaminante",
    detalle: "Kilogramos al día en cada punto de los ríos y puntos que superan su carga máxima.",
    periodo: "5",
    piezas: [
      cargaDbo("texto", 3, { texto: "# Carga contaminante de DBO5\nEs la cantidad de materia orgánica, como la de las aguas residuales, que transporta la corriente en un día. La carga máxima es la que cumple el objetivo de calidad de ese tramo del río.\n\n[resumen]" }),
      cargaDbo("torta", 1, { titulo: "Muestras frente a la carga máxima" }),
      cargaDbo("apiladas", 2, { por: "municipio", titulo: "Muestras frente a la carga máxima, por municipio" }),
      cargaDbo("barras", 2),
      cargaDbo("mapa", 1),
    ],
  },
  {
    nombre: "Informe del aire",
    detalle: "Texto con cifras que se actualizan solas, gráficas y comparación con la norma.",
    periodo: "2",
    piezas: [
      pm25("texto", 3, { texto: "# Material particulado PM2.5\n[resumen]\n\n[extremos]" }),
      pm25("lineas", 2),
      pm25("barras", 1),
      pm25("texto", 3, { texto: "# Comparación\n- [comparación]\n- [norma]" }),
      pm10("texto", 3, { texto: "# Material particulado PM10\n[resumen]\n\n[norma]" }),
      pm10("lineas", 2),
      pm10("barras", 1),
      pm25("texto", 3, { texto: "# Conclusiones\nEscriba aquí las conclusiones." }),
    ],
  },
  {
    nombre: "Lluvia",
    detalle: "Precipitación de las estaciones automáticas: años, meses y estaciones.",
    periodo: "5",
    piezas: [lluvia("cifra", 1), lluvia("columnas", 2), lluvia("columnas", 2, { por: "temporada" }), lluvia("barras", 1), lluvia("matriz", 3)],
  },
];
