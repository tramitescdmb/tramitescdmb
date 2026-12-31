import { CONTAMINANTES_NIVEL, diasEntre, FRACCION_MES, HORAS_MINIMAS, notaVigencia, umbralesNivel, type Parametro, type Rango } from "@/lib/red-monitoreo";
import { CATEGORIAS_AGUA, categoriaAgua, MESES, numero, textoIca7, type LluviaReciente } from "@/lib/red-monitoreo-estadistica";
import type { FilaEstado, Tramo } from "@/lib/red-monitoreo-estado";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { pedirVerificacion } from "@/lib/red-monitoreo-hallazgos";
import { codigoPunto } from "@/lib/red-monitoreo-rios";
import type { Comparacion } from "@/lib/red-monitoreo-limites";
import { NIVELES, type Episodio } from "@/lib/red-monitoreo-niveles";
import type { CambioAnual, Continuidad, ResumenSerie } from "@/lib/red-monitoreo-resumen";
import { datoDiario } from "@/lib/red-monitoreo-fichas";

/** Cómo se presenta el hallazgo principal: supera la norma, la cumple o solo informa. */
export type Tono = "alerta" | "bien" | "dato";

/** Comentario técnico de cada consulta, armado solo con las cifras del periodo consultado. En `texto`, la cifra principal va entre `**`. */
export type Apartado = { titulo: string; texto: string; /** Lo que se enumera: qué y cuánto. */ puntos?: [string, string][]; /** Solo en el hallazgo principal, cuyo `texto` es el resultado. */ tono?: Tono; significado?: string; seguimiento?: string };

/** Solo los apartados que tienen algo que decir. */
const apartados = (...xs: [string, (string | false | null | undefined)[], [string, string][]?][]): Apartado[] =>
  xs.map(([titulo, frases, puntos]) => ({ titulo, texto: unir(frases), ...(puntos?.length && { puntos }) })).filter((a) => a.texto || a.puntos);
/** Marca el hallazgo principal: el apartado `titulo` o, si no salió, el primero, que solo informa. Lleva además lo que significa y lo que procede. */
const destacar = (xs: Apartado[], titulo: string, tono: Tono, significado: string, seguimiento: string): Apartado[] => {
  const i = xs.findIndex((a) => a.titulo === titulo);
  return xs.map((a, j) => (j === Math.max(i, 0) ? { ...a, tono: i < 0 ? "dato" : tono, significado: `Por lo anterior, ${significado}`, seguimiento: `En consecuencia, ${seguimiento}` } : a));
};
const k = (x: string | number) => `**${x}**`;

type Nombre = (id: string) => string;

const SIGLAS = new Set(["UIS", "PTAR", "EMAB", "IDEAM", "SENA", "CAI", "AMB"]);
const MENORES = new Set(["DE", "DEL", "LA", "LAS", "LOS", "EL", "Y", "EN"]);

/** Sin mayúsculas sostenidas: «Colegio Gaitán». En el texto basta el código del punto de agua o el nombre corto de la estación. */
export function nombreCorto(e: { red: string; codigo: string; nombre: string }): string {
  if (e.red === "MDC" && /^[A-Z]{2,}-/.test(codigoPunto(e.codigo))) return codigoPunto(e.codigo);
  return e.nombre
    .replace(/^ESTACI[OÓ]N /i, "")
    .split(" - ")[0]
    .trim()
    .split(/\s+/)
    .map((t, i) => (!/^[A-ZÁÉÍÓÚÜÑ]{2,}$/.test(t) || SIGLAS.has(t) || !/[AEIOUÁÉÍÓÚ]/.test(t) ? t : i > 0 && MENORES.has(t) ? t.toLowerCase() : t[0] + t.slice(1).toLowerCase()))
    .join(" ");
}

/** «PM2.5», «ozono, máximo de 8 horas»: el parámetro dentro de una frase. */
export const enFrase = (p: Pick<Parametro, "nombre">) => p.nombre.replace("Material particulado ", "").replace(/^[A-ZÁÉÍÓÚ](?=[a-záéíóú])/, (c) => c.toLowerCase());
/** Con dos decimales: 37,04 no debe leerse como 37 cuando el límite es 37. */
const concentracion = (p: Pick<Parametro, "unidad">, v: number) => `${v.toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${p.unidad}`;

/** «18 al 19 de enero de 2026»: no repite el mes ni el año. */
export function lapso({ desde, hasta }: Rango): string {
  const [a, b] = [fechaTexto(desde), fechaTexto(hasta)];
  if (desde.slice(0, 7) === hasta.slice(0, 7)) return `${Number(desde.slice(8))} al ${b}`;
  return desde.slice(0, 4) === hasta.slice(0, 4) ? `${a.replace(/ de \d{4}$/, "")} al ${b}` : `${a} al ${b}`;
}

const MAX_NOMBRES = 3;
const lista = new Intl.ListFormat("es", { type: "conjunction" });
const entero = (n: number) => n.toLocaleString("es-CO");
const plural = (n: number, uno: string, varios: string) => `${entero(n)} ${n === 1 ? uno : varios}`;
/** Sin redondear hacia arriba: 74,9 % no debe leerse como 75 %. */
const cobertura = (x: number) => (x > 0 && x < 0.01 ? "menos del 1 %" : `${Math.floor(x * 100 + 1e-9)} %`);
const parte = (x: number) => (x > 0 && x < 0.01 ? "menos del 1 %" : x > 0.99 && x < 1 ? "más del 99 %" : `${Math.round(x * 100)} %`);
const mayuscula = (t: string) => t[0].toUpperCase() + t.slice(1);
const unir = (frases: (string | false | null | undefined)[]) => frases.filter(Boolean).join(" ");

/** Los primeros nombres y cuántos faltan. */
function nombrar(xs: string[]): string {
  if (xs.length <= MAX_NOMBRES + 1) return lista.format(xs);
  return `${xs.slice(0, MAX_NOMBRES).join(", ")} y ${xs.length - MAX_NOMBRES} más`;
}

export function medida(p: Pick<Parametro, "codigo" | "unidad">, v: number): string {
  if (p.codigo === "ICA7") return textoIca7(v);
  return `${numero(v)}${p.unidad ? ` ${p.unidad}` : ""}`;
}

const mayor = <T,>(xs: T[], valor: (x: T) => number) => xs.reduce((m, x) => (valor(x) > valor(m) ? x : m));
const menor = <T,>(xs: T[], valor: (x: T) => number) => xs.reduce((m, x) => (valor(x) < valor(m) ? x : m));

type DatosConsulta = {
  p: Parametro;
  rango: Rango;
  muestreo: boolean;
  resumen: ResumenSerie[];
  cambios: CambioAnual[];
  nombre: Nombre;
};

function comparacion({ p, cambios, nombre }: Pick<DatosConsulta, "p" | "cambios" | "nombre">): string | null {
  const con = cambios.filter((c) => c.antes > 0).map((c) => ({ ...c, cambio: c.ahora / c.antes - 1 }));
  if (con.length === 0) return null;
  const que = p.acumulado ? "el total" : "el promedio";
  const signo = (x: number) => `${x < 0 ? "−" : "+"}${numero(Math.abs(x) * 100)} %`;
  const detalle = (c: (typeof con)[number]) => `de ${numero(c.antes)} a ${medida(p, c.ahora)} (${k(signo(c.cambio))})`;
  if (con.length === 1) {
    const [c] = con;
    const donde = ` en ${nombre(c.estacionId)}`;
    if (Math.abs(c.cambio) < 0.05) return `Frente al mismo periodo del año anterior, ${que}${donde} varió menos del 5 %, ${detalle(c)}.`;
    return `Frente al mismo periodo del año anterior, ${que}${donde} ${c.cambio > 0 ? "aumentó" : "disminuyó"} ${detalle(c)}.`;
  }
  const suben = con.filter((c) => c.cambio >= 0.05).length;
  const bajan = con.filter((c) => c.cambio <= -0.05).length;
  const m = mayor(con, (c) => Math.abs(c.cambio));
  const todas = suben === con.length ? "aumentó" : bajan === con.length ? "disminuyó" : suben + bajan === 0 ? "varió menos del 5 %" : null;
  const partes = [suben && `aumentó en ${suben}`, bajan && `disminuyó en ${bajan}`, con.length - suben - bajan && `varió menos del 5 % en ${con.length - suben - bajan}`].filter(Boolean) as string[];
  return `Frente al mismo periodo del año anterior, ${que} ${todas ? `${todas} en las ${con.length} estaciones comparables` : `${lista.format(partes)} de las ${con.length} estaciones comparables`}. El mayor cambio fue el de ${nombre(m.estacionId)}, ${detalle(m)}.`;
}

function comentarioMuestreo({ p, resumen, nombre }: DatosConsulta): Apartado[] {
  const n = resumen.reduce((s, r) => s + r.n, 0);
  const menorQue = resumen.reduce((s, r) => s + r.menorQue, 0);
  const muestra: [string, string] = p.codigo === "CAUDAL" ? ["aforo", "aforos"] : ["muestra", "muestras"];
  const alta = mayor(resumen, (r) => r.mediana);
  const baja = menor(resumen, (r) => r.mediana);
  const maxima = mayor(resumen, (r) => r.maximo);
  const minima = menor(resumen, (r) => r.minimo);
  const categoria = (v: number) => (p.codigo === "ICA7" ? `, categoría ${CATEGORIAS_AGUA[categoriaAgua(v)].nombre}` : "");
  const primero = unir([
    resumen.length === 1
      ? `${nombre(alta.estacionId)} tiene ${plural(n, ...muestra)} en el periodo, con una mediana (valor central) de ${k(medida(p, alta.mediana))}${categoria(alta.mediana)}.`
      : `El periodo reúne ${k(plural(n, ...muestra))} de ${resumen.length} puntos. La mediana (valor central) más alta es la de ${nombre(alta.estacionId)}, con ${k(medida(p, alta.mediana))}${categoria(alta.mediana)}, y la más baja la de ${nombre(baja.estacionId)}, con ${k(medida(p, baja.mediana))}${categoria(baja.mediana)}.`,
  ]);
  const rango = unir([
    n > 1 && maxima.maximo > minima.minimo && `Los resultados están entre ${medida(p, minima.minimo)}${resumen.length > 1 ? ` en ${nombre(minima.estacionId)}` : ""} (${fechaTexto(minima.fechaMinimo)}) y ${medida(p, maxima.maximo)}${resumen.length > 1 ? ` en ${nombre(maxima.estacionId)}` : ""} (${fechaTexto(maxima.fechaMaximo)}).`,
  ]);
  const pocas = resumen.filter((r) => r.n < 3).length;
  const segundo = unir([
    menorQue > 0 && `Hay ${plural(menorQue, "resultado", "resultados")} por debajo del límite de detección (${parte(menorQue / n)}), que ${menorQue === 1 ? "se incluye" : "se incluyen"} en el cálculo con el valor de ese límite.`,
    pocas > 0 && (resumen.length === 1 ? "Con menos de tres muestras, la mediana es solo indicativa." : `En ${plural(pocas, "punto", "puntos")} hay menos de tres muestras y la mediana es solo indicativa.`),
  ]);
  /** El punto en la condición menos favorable: el valor más alto o el más bajo, según el parámetro. */
  const critico = p.mejor === "mas" ? baja : alta;
  const significado = resumen.length === 1
    ? `esta cifra describe la condición de ${nombre(critico.estacionId)} en las fechas de muestreo.`
    : p.mejor
      ? `${nombre(critico.estacionId)} presenta la condición menos favorable en ${enFrase(p)} entre los puntos consultados.`
      : `${nombre(alta.estacionId)} registra los valores más altos de ${enFrase(p)} entre los puntos consultados.`;
  const seguimiento = p.codigo === "CAUDAL"
    ? "se recomienda continuar los aforos en distintas épocas del año, porque cada uno corresponde a un momento puntual."
    : `se recomienda revisar en «Objetivos de calidad del recurso hídrico» si ${resumen.length === 1 ? "el punto cumple" : `${nombre(critico.estacionId)} cumple`} el objetivo de su tramo.`;
  return destacar(apartados(["Mediana del periodo", [primero]], ["Valores extremos", [rango]], ["Alcance de los datos", [segundo]]), "Mediana del periodo", "dato", significado, seguimiento);
}

export function comentarioConsulta(d: DatosConsulta): Apartado[] {
  const { p, rango, resumen, nombre } = d;
  if (resumen.length === 0) return [];
  if (d.muestreo) return comentarioMuestreo(d);
  const dias = resumen.reduce((s, r) => s + r.n, 0);
  const una = resumen.length === 1;
  const total = diasEntre(rango.desde, rango.hasta);
  // Para comparar medias basta el 75 % de un año; un total sí necesita todo el periodo.
  const exigibles = p.acumulado ? total : Math.min(total, 365);
  const exigido = `${FRACCION_MES * 100} % de los días${exigibles < total ? " de un año" : ""}`;
  const captura = resumen.map((r) => ({ ...r, captura: r.n / exigibles }));
  const incompletas = captura.filter((r) => r.captura < FRACCION_MES).sort((a, b) => a.captura - b.captura);
  // Los totales y las medias solo se comparan entre estaciones que midieron la mayor parte del periodo.
  const completas = captura.filter((r) => r.captura >= FRACCION_MES);
  const comparables = completas.length ? completas : una ? captura : [];
  const valor = (r: ResumenSerie) => (p.acumulado ? r.suma : r.media);
  const que = p.acumulado ? "total" : "promedio";
  const pico = mayor(resumen, (r) => r.maximo);
  const minimo = menor(resumen, (r) => r.minimo);

  const alta = comparables.length ? mayor(comparables, valor) : null;
  const baja = comparables.length ? menor(comparables, valor) : null;
  const nivel = !alta || !baja
    ? `Ninguna de las ${resumen.length} estaciones tiene dato válido en el ${exigido}, por lo que no se comparan sus ${p.acumulado ? "totales" : "promedios"}.`
    : una
    ? `${nombre(alta.estacionId)} registró ${p.acumulado ? "un total" : "un promedio"} de ${k(medida(p, valor(alta)))} en ${plural(alta.n, "día válido", "días válidos")}.`
    : comparables.length === 1
      ? `Solo ${nombre(alta.estacionId)} tiene dato válido en el ${exigido} o más; su ${que} es de ${k(medida(p, valor(alta)))}.`
      : `El ${que} más alto se presentó en ${nombre(alta.estacionId)}, con ${k(medida(p, valor(alta)))}, y el más bajo en ${nombre(baja.estacionId)}, con ${k(medida(p, valor(baja)))}.`;
  const extremos = p.acumulado
    ? `El día de mayor registro fue el ${fechaTexto(pico.fechaMaximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, con ${medida(p, pico.maximo)}.${una && pico.conLluvia > 0 ? ` Hubo ${plural(pico.conLluvia, "día", "días")} con 1 mm o más.` : ""}`
    : p.limite
      ? null
      : `Los valores diarios varían entre ${medida(p, minimo.minimo)} (${una ? "" : `${nombre(minimo.estacionId)}, `}${fechaTexto(minimo.fechaMinimo)}) y ${medida(p, pico.maximo)} (${una ? "" : `${nombre(pico.estacionId)}, `}${fechaTexto(pico.fechaMaximo)}).`;

  let norma: string | null = null;
  if (p.limite) {
    const sobre = resumen.reduce((s, r) => s + r.sobre, 0);
    const con = resumen.filter((r) => r.sobre > 0).sort((a, b) => b.sobre - a.sobre);
    const limite = `${p.limite.valor.toLocaleString("es-CO")} ${p.unidad}`;
    const dato = `${p.exposicion === "8 horas" ? "La" : "El"} ${datoDiario(p)}`;
    norma =
      sobre === 0
        ? `${k("Ningún día")} superó el límite de ${limite}; el valor más alto fue ${concentracion(p, pico.maximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, el ${fechaTexto(pico.fechaMaximo)}.`
        : `${dato} superó el límite de ${limite} en ${k(entero(sobre))} de ${plural(dias, "día válido", "días válidos")}${una ? "" : ", sumadas las estaciones"} (${parte(sobre / dias)})${una ? "" : `: ${nombrar(con.map((r) => `${nombre(r.estacionId)} (${entero(r.sobre)})`))}`}. El valor más alto fue ${concentracion(p, pico.maximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, el ${fechaTexto(pico.fechaMaximo)}.${pedirVerificacion(pico.maximo, p.limite.valor, "el límite")}`;
  }
  const cobertura =
    incompletas.length === 0 || (completas.length === 0 && !una)
      ? null
      : una
        ? `La serie tiene ${plural(incompletas[0].n, "día válido", "días válidos")}, menos del ${exigido}, por lo que ${p.acumulado ? "el total" : "el promedio"} no representa el periodo.`
        : `${nombrar(incompletas.map((r) => `${nombre(r.estacionId)} (${plural(r.n, "día", "días")})`))} ${incompletas.length === 1 ? "no alcanza" : "no alcanzan"} el ${exigido} y no ${incompletas.length === 1 ? "se incluye" : "se incluyen"} en la comparación.`;
  const excede = resumen.some((r) => r.sobre > 0);
  const lectura: [string, string] = p.limite
    ? excede
      ? [`en esos días ${enFrase(p)} no cumplió el límite de la Resolución 2254 de 2017.`, "se recomienda verificar en la estación los datos de esas fechas y revisar si se configuró algún episodio de contaminación."]
      : [`${enFrase(p)} cumplió el límite de la Resolución 2254 de 2017 en los días con dato válido.`, incompletas.length ? "no se requiere una medida por este límite; se recomienda completar los días sin dato." : "no se requiere una medida; se recomienda mantener el monitoreo."]
    : p.acumulado
      ? [una || !alta ? "esta cifra describe la lluvia registrada durante el periodo consultado." : `${nombre(alta.estacionId)} registró más lluvia que ${nombre(baja!.estacionId)} en el periodo.`, "se recomienda compararla con la lluvia normal de la época y con los aforos de caudal."]
      : ["estas cifras describen las condiciones del periodo; la norma no fija un límite para esta variable.", "no se requiere una medida; se recomienda usarlas como contexto de los datos de aire y agua."];
  return destacar(
    apartados(
      [p.acumulado ? "Total del periodo" : "Promedio del periodo", [nivel, extremos]],
      ["Frente al límite", [norma, norma && notaVigencia(p.codigo, rango.desde)]],
      ["Frente al año anterior", [comparacion(d)]],
      ["Días con dato", [cobertura]],
    ),
    "Frente al límite",
    excede ? "alerta" : "bien",
    ...lectura,
  );
}

/** «marzo y abril de 2026», o los años si la tabla va por años. */
function nombrarTramos(xs: Tramo[]): string {
  if (xs[0].etiqueta.length === 4) return nombrar(xs.map((t) => t.etiqueta));
  const anios = [...new Set(xs.map((t) => t.desde.slice(0, 4)))];
  return lista.format(anios.map((a) => `${lista.format(xs.filter((t) => t.desde.startsWith(a)).map((t) => MESES[Number(t.desde.slice(5, 7)) - 1]))} de ${a}`));
}

export function comentarioEstado({
  p,
  rango,
  tramos,
  filas,
  nombre,
}: {
  p: Parametro;
  rango: Rango;
  tramos: Tramo[];
  filas: (FilaEstado & Continuidad)[];
  nombre: Nombre;
}): Apartado[] {
  if (filas.length === 0) return [];
  const bajas = filas.filter((f) => f.total < FRACCION_MES).sort((a, b) => a.total - b.total);
  const peor = bajas[0];
  const exigido = `${FRACCION_MES * 100} %`;
  const general =
    bajas.length === 0
      ? `${filas.length === 1 ? `${nombre(filas[0].estacionId)} tiene` : `Las ${filas.length} estaciones tienen`} dato válido de ${enFrase(p)} en el ${exigido} de los días o más.`
      : filas.length === 1
        ? `${nombre(peor.estacionId)} tiene dato válido de ${enFrase(p)} en el ${k(cobertura(peor.total))} de los días, por debajo del ${exigido} exigido.`
        : `${k(`${filas.length - bajas.length} de ${filas.length}`)} estaciones tienen dato válido de ${enFrase(p)} en el ${exigido} de los días o más. ${nombrar(bajas.map((f) => `${nombre(f.estacionId)} (${cobertura(f.total)})`))} ${bajas.length === 1 ? "no lo alcanza" : "no lo alcanzan"}.`;

  const larga = filas.filter((c) => c.interrupcion).sort((a, b) => b.interrupcion!.dias - a.interrupcion!.dias)[0];
  const i = larga?.interrupcion;
  const interrupcion =
    i &&
    i.dias > 1 &&
    (i.hasta === rango.hasta
      ? `La interrupción más larga es la de ${nombre(larga.estacionId)}, sin dato válido desde el ${fechaTexto(i.desde)} (${entero(i.dias)} días hasta el final del periodo).`
      : `La interrupción más larga es la de ${nombre(larga.estacionId)}, con ${k(`${entero(i.dias)} días`)} sin dato válido, del ${lapso(i)}.`);
  const vacios = bajas
    .map((f) => ({ f, sin: tramos.filter((_, k) => f.tramos[k] === 0) }))
    .filter((x) => x.sin.length > 0 && x.sin.length <= 6)
    .slice(0, MAX_NOMBRES)
    .map((x) => `${nombre(x.f.estacionId)}, en ${nombrarTramos(x.sin)}`);
  const parciales = filas.reduce((s, c) => s + c.parciales, 0);
  const masParciales = parciales > 0 ? mayor(filas, (c) => c.parciales) : null;
  const descartados =
    masParciales &&
    `Se ${parciales === 1 ? "descartó" : "descartaron"} ${plural(parciales, "día", "días")} por tener menos de ${HORAS_MINIMAS} horas de medición${filas.length > 1 && masParciales.parciales < parciales ? `, ${entero(masParciales.parciales)} de ellos en ${nombre(masParciales.estacionId)}` : ""}.`;
  return destacar(
    apartados(
      ["Días con dato válido", [general, descartados]],
      ["Interrupciones", [interrupcion, vacios.length > 0 && `Sin ningún dato válido: ${vacios.join("; ")}.`]],
    ),
    "Días con dato válido",
    bajas.length ? "alerta" : "bien",
    bajas.length === 0
      ? `la información es suficiente para ${filas.length === 1 ? "describir el periodo" : "comparar las estaciones en el periodo"}.`
      : `${bajas.length === 1 ? "el promedio de esa estación no representa" : "los promedios de esas estaciones no representan"} el periodo.`,
    bajas.length === 0
      ? "no se requiere una medida; se recomienda mantener la operación continua."
      : "se recomienda revisar el funcionamiento en las fechas sin dato antes de usar los promedios.",
  );
}

type GrupoAire = { clave: string; cuentas: number[]; n: number; promedio: number; completa: boolean; sobre: number; maximo: { valor: number; fecha: string } };

/** No repite las cifras de los indicadores del tablero: dice dónde y cuándo, y qué significan. */
export function comentarioTableroAire({ p, rango, dias, sobre, estaciones, nombre }: { p: Parametro; rango: Rango; dias: number; sobre: number; estaciones: GrupoAire[]; nombre: Nombre }): Apartado[] {
  if (dias === 0) return [];
  const pico = mayor(estaciones, (e) => e.maximo.valor);
  const limite = `${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`;
  const con = estaciones.filter((e) => e.sobre > 0).sort((a, b) => b.sobre - a.sobre);
  const maximo = `La concentración más alta fue ${k(concentracion(p, pico.maximo.valor))}, en ${nombre(pico.clave)}, el ${fechaTexto(pico.maximo.fecha)}${sobre === 0 ? `, por debajo del límite de ${limite}` : ""}.${pedirVerificacion(pico.maximo.valor, p.limite!.valor, "el límite")}`;
  const conteo = sobre > 0 && `Se superó el límite de ${limite} en ${k(entero(sobre))} de ${plural(dias, "día válido", "días válidos")}${estaciones.length > 1 ? ", sumadas las estaciones" : ""}.`;
  const norma = unir([conteo, maximo, sobre > 0 && estaciones.length > 1 && `Días sobre el límite de ${limite}, por estación: ${nombrar(con.map((e) => `${nombre(e.clave)} (${entero(e.sobre)})`))}.`]);
  const completas = estaciones.filter((e) => e.completa);
  const anual = diasEntre(rango.desde, rango.hasta);
  let medias: string | null = null;
  // El límite anual se compara solo con un periodo de un año.
  if (p.limiteAnual !== undefined && completas.length > 0 && anual >= 365 && anual <= 366) {
    const altas = completas.filter((e) => e.promedio > p.limiteAnual!);
    const sobre2030 = p.limiteAnual2030 === undefined ? [] : completas.filter((e) => e.promedio > p.limiteAnual2030!);
    const alta = mayor(completas, (e) => e.promedio);
    medias = unir([
      `El promedio más alto de los doce meses es el de ${nombre(alta.clave)}, con ${k(medida(p, alta.promedio))}.`,
      altas.length === 0 ? `Ninguna de las ${completas.length} estaciones con datos suficientes supera el límite anual de ${p.limiteAnual} ${p.unidad}` : `${nombrar(altas.map((e) => nombre(e.clave)))} ${altas.length === 1 ? "supera" : "superan"} el límite anual de ${p.limiteAnual} ${p.unidad}`,
    ]);
    medias += p.limiteAnual2030 === undefined ? "." : `; ${sobre2030.length === 0 ? "tampoco el" : sobre2030.length === completas.length && completas.length > 1 ? `las ${completas.length} superan el` : `${plural(sobre2030.length, "estación supera", "estaciones superan")} el`} de ${p.limiteAnual2030} ${p.unidad} que será obligatorio a partir de 2030.`;
  }
  const incompletas = estaciones.length - completas.length;
  return destacar(apartados(["Frente al límite", [norma]], ["Promedio por estación", [medias, incompletas > 0 && `No se compara el promedio de ${plural(incompletas, "estación", "estaciones")}, por falta de días válidos.`]]), "Frente al límite", sobre > 0 ? "alerta" : "bien",
    sobre > 0 ? `en esos días ${enFrase(p)} no cumplió la norma diaria de calidad del aire.` : `${enFrase(p)} cumplió la norma diaria de calidad del aire en los días con dato válido.`,
    sobre > 0 ? "se recomienda verificar en la estación los datos de esas fechas y revisar si se configuró algún episodio de contaminación." : "no se requiere una medida; se recomienda mantener el monitoreo.");
}

export function comentarioTableroAgua({ puntos, anios, nombre }: { puntos: { estacionId: string; valor: number; muestras: number }[]; anios: { anio: string; cuentas: number[] }[]; nombre: Nombre }): Apartado[] {
  if (puntos.length === 0) return [];
  const general =
    puntos.length === 1 &&
    `${nombre(puntos[0].estacionId)} tiene una mediana del ICA7 de ${k(textoIca7(puntos[0].valor))}, categoría ${CATEGORIAS_AGUA[categoriaAgua(puntos[0].valor)].nombre}, con ${plural(puntos[0].muestras, "muestra", "muestras")}.`;
  const baja = menor(puntos, (x) => x.valor);
  const alta = mayor(puntos, (x) => x.valor);
  const extremos = puntos.length > 1 && `El punto con el ICA7 más bajo es ${nombre(baja.estacionId)} (${k(textoIca7(baja.valor))}, ${CATEGORIAS_AGUA[categoriaAgua(baja.valor)].nombre}) y el más alto, ${nombre(alta.estacionId)} (${k(textoIca7(alta.valor))}, ${CATEGORIAS_AGUA[categoriaAgua(alta.valor)].nombre}).`;
  const desfavorables = puntos.filter((x) => categoriaAgua(x.valor) < 2).length;
  const cuantos = puntos.length > 1 && `${desfavorables ? k(entero(desfavorables)) : "Ninguno"} de ${puntos.length} puntos ${desfavorables === 1 ? "se clasifica" : "se clasifican"} en Mala o Muy mala según el ICA7.`;
  const total = (a: { cuentas: number[] }) => a.cuentas.reduce((s, n) => s + n, 0);
  const malas = (a: { cuentas: number[] }) => a.cuentas[0] + a.cuentas[1];
  const [previo, ultimo] = anios.slice(-2);
  const evolucion =
    ultimo && puntos.length > 1 && `En ${ultimo.anio}, ${malas(ultimo)} de ${total(ultimo)} puntos se clasificaron en Mala o Muy mala (${k(parte(malas(ultimo) / total(ultimo)))}); en ${previo.anio} fueron ${malas(previo)} de ${total(previo)} (${parte(malas(previo) / total(previo))}).`;
  const una = puntos.filter((x) => x.muestras === 1).length;
  return destacar(apartados(["Estado de los puntos", [cuantos, general, extremos]], ["Evolución anual", [evolucion]], ["Alcance de los datos", [una > 0 && puntos.length > 1 && `En ${plural(una, "punto", "puntos")} hay una sola muestra en el periodo.`]]), "Estado de los puntos", desfavorables ? "alerta" : "bien",
    desfavorables ? `la calidad del agua es desfavorable en ${desfavorables === 1 ? "ese punto" : "esos puntos"}.` : puntos.length > 1 ? "no se presenta una condición desfavorable en los puntos consultados." : "no se presenta una condición desfavorable en el punto consultado.",
    desfavorables ? `se recomienda priorizar ${nombre(baja.estacionId)} y revisar las variables que reducen su índice.` : "no se requiere una medida; se recomienda mantener el muestreo.");
}

/** Con el último mes frente a lo habitual; sin ese dato, el régimen de las estaciones. */
function lecturaLluvia(cambio: number | null): [string, string] {
  if (cambio === null) return ["estas cifras describen el régimen de lluvias de las estaciones consultadas.", "se recomienda programar los muestreos de agua según los meses de mayor y de menor lluvia."];
  if (cambio < -0.2) return ["el último mes con datos presentó un déficit de lluvia frente a lo habitual.", "se recomienda verificar el caudal con los aforos y revisar las captaciones."];
  if (cambio > 0.2) return ["el último mes con datos presentó un exceso de lluvia frente a lo habitual.", "se recomienda medir el caudal y los sólidos suspendidos, y vigilar las márgenes de las corrientes."];
  return ["la lluvia del último mes con datos se mantuvo cercana a la habitual.", "no se requiere una medida; se recomienda mantener el seguimiento."];
}

export function comentarioTableroLluvia({
  meses,
  anios,
  porEstacion,
  totales,
  reciente = null,
  nombre,
}: {
  reciente?: LluviaReciente | null;
  meses: (number | null)[] | null;
  anios: { anio: number; valor: number; estaciones: number }[];
  porEstacion: { estacionId: string; valor: number }[];
  totales: { estacionId: string; valor: number }[];
  nombre: Nombre;
}): Apartado[] {
  const mm = (n: number) => `${entero(Math.round(n))} mm`;
  const con = (meses ?? []).flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  const total = con.reduce((s, m) => s + m.v, 0);
  const alto = con.length > 1 ? mayor(con, (m) => m.v) : null;
  const bajo = con.length > 1 ? menor(con, (m) => m.v) : null;
  const ciclo =
    alto && bajo && `${mayuscula(MESES[alto.i])} es el mes de mayor precipitación media, con ${k(mm(alto.v))}${con.length === 12 && total > 0 ? ` (${parte(alto.v / total)} del total anual)` : ""}, y ${MESES[bajo.i]} el de menor, con ${k(mm(bajo.v))}.`;
  const xs = porEstacion.length ? porEstacion : totales;
  const que = porEstacion.length ? "La precipitación media anual" : "La precipitación del periodo";
  const estaciones =
    xs.length === 1
      ? `${que} en ${nombre(xs[0].estacionId)} es de ${mm(xs[0].valor)}.`
      : xs.length > 1 && `${que} varía entre ${mm(menor(xs, (e) => e.valor).valor)} en ${nombre(menor(xs, (e) => e.valor).estacionId)} y ${mm(mayor(xs, (e) => e.valor).valor)} en ${nombre(mayor(xs, (e) => e.valor).estacionId)}.`;
  // Solo se comparan años medidos por al menos la mitad de las estaciones: con menos, la diferencia es de la red y no de la lluvia.
  const masEstaciones = Math.max(0, ...anios.map((a) => a.estaciones));
  const parejos = anios.filter((a) => a.estaciones >= masEstaciones / 2);
  const humedo = parejos.length > 2 ? mayor(parejos, (a) => a.valor) : null;
  const seco = parejos.length > 2 ? menor(parejos, (a) => a.valor) : null;
  const deEstaciones = (n: number) => plural(n, "estación", "estaciones");
  const extremos =
    humedo && seco && `${parejos.length < anios.length ? `Entre los años medidos por ${deEstaciones(Math.ceil(masEstaciones / 2))} o más, el` : "El año"} más lluvioso fue ${k(humedo.anio)}, con ${mm(humedo.valor)} en promedio de ${deEstaciones(humedo.estaciones)}, y el más seco ${k(seco.anio)}, con ${mm(seco.valor)} en ${deEstaciones(seco.estaciones)}.${humedo.estaciones !== seco.estaciones ? " El número de estaciones que midieron en cada año puede influir en la diferencia." : ""}`;
  const u = reciente?.ultimo;
  const comparado = u && reciente.meses.find((m) => m.anio === u.anio && m.mes === u.mes);
  const encima = reciente?.meses.filter((m) => m.cambio > 0).length ?? 0;
  const actualidad = u && [
    comparado &&
      `La lluvia de ${MESES[u.mes]} de ${u.anio}${comparado.estaciones === u.estaciones ? "" : `, en las ${entero(comparado.estaciones)} estaciones con historia suficiente (${mm(comparado.valor)}),`} es ${Math.round(comparado.cambio * 100) === 0 ? "igual al" : `${k(`${Math.round(Math.abs(comparado.cambio) * 100)} %`)} ${comparado.cambio > 0 ? "mayor" : "menor"} que el`} promedio de ese mes en los años anteriores (${mm(comparado.historico)}).`,
    reciente.meses.length > 2 && `De los últimos ${reciente.meses.length} meses comparados, ${encima === 0 ? "ninguno superó" : encima === 1 ? "uno superó" : `${encima} superaron`} el promedio de los años anteriores.`,
  ];
  return destacar(apartados(["Último mes con datos", actualidad || []], ["Régimen de lluvias", [ciclo]], ["Por estación", [estaciones]], ["Años extremos", extremos ? [extremos] : []]), "Último mes con datos", "dato",
    ...lecturaLluvia(comparado ? comparado.cambio : null));
}

export function comentarioNiveles({ lista: eps, rango, nombre }: { lista: Episodio[]; rango: Rango; nombre: Nombre }): Apartado[] {
  if (eps.length === 0)
    return [{ titulo: "Episodios del periodo", texto: `Del ${lapso(rango)}, ${k("ninguna")} estación alcanzó el nivel de prevención con los contaminantes consultados.`, tono: "bien", significado: "Por lo anterior, no se presentó la condición para declarar un nivel de prevención, alerta o emergencia.", seguimiento: "En consecuencia, no se requiere una medida; se recomienda mantener el monitoreo." }];
  const contaminante = (codigo: string) => enFrase(CONTAMINANTES_NIVEL.find((c) => c.codigo === codigo)!);
  const agrupar = (clave: (e: Episodio) => string) => [...Map.groupBy(eps, clave)].map(([k, xs]) => ({ k, n: xs.length })).sort((a, b) => b.n - a.n);
  const porContaminante = agrupar((e) => e.contaminante);
  const porEstacion = agrupar((e) => e.estacionId);
  const alto = [...eps].sort((a, b) => b.nivel - a.nivel || b.horas - a.horas)[0];
  const largo = mayor(eps, (e) => e.horas);
  const dias = (e: Episodio) => (e.desde === e.hasta ? `el ${fechaTexto(e.desde)}` : `del ${lapso(e)}`);
  const conCondicion = eps.filter((e) => e.declaratoria > 0);
  return destacar(
    apartados(
      ["Nivel más alto", [
        `El nivel más alto fue ${k(NIVELES[alto.nivel - 1].nombre.toLowerCase())}, por ${contaminante(alto.contaminante)} en ${nombre(alto.estacionId)}, ${dias(alto)}, con una concentración máxima de ${numero(alto.pico)} µg/m³.${pedirVerificacion(alto.pico, umbralesNivel(CONTAMINANTES_NIVEL.find((c) => c.codigo === alto.contaminante)!.ica)[0], "el valor de prevención")}`,
        largo !== alto && largo.horas > 1 && `El episodio con más horas fue el de ${contaminante(largo.contaminante)} en ${nombre(largo.estacionId)}, ${dias(largo)}, con ${entero(largo.horas)} horas en prevención o más.`,
      ]],
      ["Episodios del periodo", [
        `El periodo tiene ${k(plural(eps.length, "episodio", "episodios"))}: ${nombrar(porContaminante.map((x) => `${contaminante(x.k)} (${x.n})`))}.`,
        porEstacion.length === 1 ? `Todos corresponden a ${nombre(porEstacion[0].k)}.` : `Por estación: ${nombrar(porEstacion.map((x) => `${nombre(x.k)} (${x.n})`))}.`,
      ]],
    ),
    "Nivel más alto",
    "alerta",
    conCondicion.length === 0
      ? "ningún episodio se mantuvo el tiempo que exige el artículo 11 de la Resolución 2254 de 2017 para declarar el nivel."
      : `en ${k(plural(conCondicion.length, "episodio", "episodios"))} se cumplió el tiempo que exige el artículo 11 de la Resolución 2254 de 2017 para declarar el nivel.`,
    conCondicion.length === 0 ? `se recomienda mantener la vigilancia horaria de ${nombre(porEstacion[0].k)}.` : "se recomienda verificar los datos de esos episodios y evaluar la declaratoria del nivel.",
  );
}

export function comentarioLimites({ comparaciones, anio, parcial, nombre }: { comparaciones: Comparacion[]; anio: number; parcial: string | null; nombre: Nombre }): Apartado[] {
  const de = (r: Comparacion["resultado"]) => comparaciones.filter((c) => c.resultado === r);
  const [cumplen, superan, faltan] = [de("cumple"), de("supera"), de("insuficiente")];
  const evaluadas = cumplen.length + superan.length;
  const limite = ({ limite: l }: Comparacion) => `${l.contaminante === "Ozono" ? "ozono" : l.contaminante} ${l.anual ? "anual" : `en ${l.tiempo}`}`;
  /** «PM2.5 en 24 horas» y «Club Unión (5 días)»: un renglón por límite. */
  const agrupar = (xs: Comparacion[], valor: (c: Comparacion) => string, orden: (c: Comparacion) => number): [string, string][] =>
    [...Map.groupBy(xs, limite)].map(([l, ys]) => [mayuscula(l), nombrar([...ys].sort((a, b) => orden(b) - orden(a)).map((c) => `${nombre(c.dato.estacionId)} (${valor(c)})`))]);
  const media = (c: Comparacion) => `${c.dato.media.toLocaleString("es-CO", { maximumFractionDigits: 2 })} µg/m³`;
  const cortos = superan.filter((c) => !c.limite.anual);
  const anuales = superan.filter((c) => c.limite.anual);
  const medias = comparaciones.filter((c) => c.limite.anual && c.resultado !== "insuficiente");
  const en2030 = comparaciones.filter((c) => c.resultado2030 === "supera");
  const porVerificar = cortos.flatMap((c) => {
    const verificar = pedirVerificacion(c.dato.maximo, c.limite.valor, "el límite");
    return verificar ? [`El máximo de ${limite(c)} en ${nombre(c.dato.estacionId)} fue de ${numero(c.dato.maximo)} µg/m³, el ${fechaTexto(c.dato.fechaMaximo)}.${verificar}`] : [];
  });
  if (evaluadas === 0)
    return [{ titulo: `Resultado de ${anio}`, texto: `Ninguna estación tiene datos suficientes en ${anio} para evaluar los límites.`, significado: `Por lo anterior, no es posible establecer si se cumplen los límites en ${anio}.`, seguimiento: "En consecuencia, se recomienda completar las series de las estaciones." }];
  return destacar(
    apartados(
      [
        `Resultado de ${anio}`,
        [
          `De ${k(entero(comparaciones.length))} evaluaciones, ${k(entero(cumplen.length))} ${cumplen.length === 1 ? "cumple" : "cumplen"} el límite${faltan.length ? "," : " y"} ${superan.length ? k(entero(superan.length)) : "ninguna"} ${superan.length > 1 ? "lo superan" : "lo supera"}${faltan.length ? ` y ${k(entero(faltan.length))} no ${faltan.length === 1 ? "tiene" : "tienen"} datos suficientes para concluir` : ""}. Cada evaluación es una estación frente a un límite.`,
          parcial && `El año no ha terminado: los datos disponibles terminan el ${fechaTexto(parcial)} y el resultado puede cambiar.`,
        ],
      ],
      ["Días sobre el límite", [cortos.length === 0 && "Ningún día superó los límites de 1, 8 y 24 horas.", ...porVerificar], agrupar(cortos, (c) => plural(c.dato.sobre, "día", "días"), (c) => c.dato.sobre)],
      [parcial ? "Promedio parcial del año" : "Promedio anual", [medias.length > 0 && anuales.length === 0 && `${k("Todos")} los promedios ${parcial ? "parciales del año" : "anuales"} evaluados están dentro del límite anual.`, anuales.length > 0 && (parcial ? "Superan el límite anual con el promedio parcial del año:" : "Superan el límite anual:")], agrupar(anuales, media, (c) => c.dato.media)],
      ["Frente a los niveles de 2030", [en2030.length === 0 ? `${k("Ninguna")} estación superaría los límites que serán obligatorios a partir del 1 de enero de 2030.` : `Con lo medido en ${anio}, superarían el límite que será obligatorio a partir de 2030:`], agrupar(en2030, (c) => (c.limite.anual ? media(c) : plural(c.dato.sobre2030, "día", "días")), (c) => (c.limite.anual ? c.dato.media : c.dato.sobre2030))],
    ),
    `Resultado de ${anio}`,
    superan.length ? "alerta" : "bien",
    superan.length
      ? `en ${anio} ${plural(superan.length, "evaluación no cumple", "evaluaciones no cumplen")} los límites de la Resolución 2254 de 2017.`
      : `las evaluaciones con datos suficientes cumplen los límites de la Resolución 2254 de 2017 en ${anio}.`,
    superan.length
      ? "se recomienda priorizar las estaciones que se enumeran en los apartados siguientes y verificar sus datos."
      : faltan.length ? "no se requiere una medida por los límites evaluados; se recomienda completar las series sin datos suficientes." : "no se requiere una medida; se recomienda mantener el monitoreo.",
  );
}

type PuntoRio = { codigo: string; valor: number; muestras: number };
type Celda = { cumplen: number; total: number } | null;

export function comentarioRios({
  p,
  puntos,
  parametros,
  filas,
}: {
  p: Parametro;
  puntos: PuntoRio[];
  parametros: Pick<Parametro, "nombre">[];
  filas: { codigo: string; celdas: Celda[] }[];
}): Apartado[] {
  const categoria = (v: number) => (p.codigo === "ICA7" ? ` (${CATEGORIAS_AGUA[categoriaAgua(v)].nombre})` : "");
  let recorrido: string | null = null;
  let objetivos: string | null = null;
  let lectura: [string, string] = ["esta cifra describe el único punto con muestras y no permite comparar tramos.", "se recomienda muestrear otros puntos de la corriente."];
  // Con varios puntos, el recorrido y el mayor deterioro son las cifras que abren la pantalla.
  if (puntos.length === 1) {
    recorrido = `Solo ${puntos[0].codigo} tiene muestras en el periodo, con una mediana de ${k(medida(p, puntos[0].valor))}${categoria(puntos[0].valor)}.`;
  }
  const porParametro = parametros
    .map((x, i) => ({ nombre: enFrase(x), celdas: filas.flatMap((f) => (f.celdas[i] ? [{ codigo: f.codigo, ...f.celdas[i]! }] : [])) }))
    .filter((x) => x.celdas.length > 0)
    .map((x) => ({ ...x, cumplen: x.celdas.reduce((s, c) => s + c.cumplen, 0), total: x.celdas.reduce((s, c) => s + c.total, 0) }));
  if (porParametro.length > 0) {
    const pleno = porParametro.filter((x) => x.cumplen === x.total);
    const peor = menor(porParametro, (x) => x.cumplen / x.total);
    const nunca = peor.celdas.filter((c) => c.cumplen === 0).map((c) => c.codigo);
    lectura = pleno.length === porParametro.length
      ? ["el agua cumple los objetivos de calidad evaluados, en las fechas de muestreo.", "no se requiere una medida de reducción; se recomienda mantener el muestreo."]
      : [`el parámetro que más limita el cumplimiento de los objetivos de calidad corresponde a ${peor.nombre}.`, `se recomienda verificar en campo la causa en los puntos que no cumplen ese objetivo${nunca.length ? ", empezando por aquellos en los que ninguna muestra lo cumple" : ""}.`];
    objetivos =
      pleno.length === porParametro.length
        ? "Todas las muestras evaluadas cumplen los objetivos de calidad."
        : unir([
            `El objetivo de calidad con menor cumplimiento es el de ${peor.nombre}, con ${entero(peor.cumplen)} de ${plural(peor.total, "muestra", "muestras")} (${k(parte(peor.cumplen / peor.total))})${nunca.length ? `; en ${nombrar(nunca)} ninguna muestra lo cumple` : ""}.`,
            pleno.length > 0 && `Se cumple en todas las muestras el de ${lista.format(pleno.map((x) => x.nombre))}.`,
          ]);
  }
  return destacar(apartados(["De aguas arriba a aguas abajo", [recorrido]], ["Objetivos de calidad", [objetivos]]), "Objetivos de calidad", porParametro.some((x) => x.cumplen < x.total) ? "alerta" : "bien", ...lectura);
}
