import type { MesAgua } from "@/lib/red-monitoreo-analisis";
import { categoriaIca, CATEGORIAS_ICA, CONTAMINANTES_NIVEL, diasEntre, FRACCION_MES, HORAS_MINIMAS, type Parametro, type Rango } from "@/lib/red-monitoreo";
import { CATEGORIAS_AGUA, categoriaAgua, MESES, numero, textoIca7, type LluviaReciente } from "@/lib/red-monitoreo-estadistica";
import type { Detenida, FilaEstado, Tramo } from "@/lib/red-monitoreo-estado";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { codigoPunto } from "@/lib/red-monitoreo-rios";
import type { Comparacion } from "@/lib/red-monitoreo-limites";
import { NIVELES, type Episodio } from "@/lib/red-monitoreo-niveles";
import type { CambioAnual, Continuidad, ResumenSerie } from "@/lib/red-monitoreo-resumen";
import { datoDiario } from "@/lib/red-monitoreo-fichas";

/** Comentario técnico de cada consulta: párrafos cortos armados solo con las cifras del periodo consultado. */

type Nombre = (id: string) => string;

/** En el texto basta el código del punto de agua o el nombre corto de la estación. */
export function nombreCorto(e: { red: string; codigo: string; nombre: string }): string {
  if (e.red === "MDC" && /^[A-Z]{2,}-/.test(codigoPunto(e.codigo))) return codigoPunto(e.codigo);
  return e.nombre.replace(/^ESTACI[OÓ]N /i, "").split(" - ")[0].trim();
}

const parametro = (p: Pick<Parametro, "nombre">) => p.nombre.replace("Material particulado ", "").replace(/^[A-ZÁÉÍÓÚ](?=[a-záéíóú])/, (c) => c.toLowerCase());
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
const parte = (x: number) => (x > 0 && x < 0.01 ? "menos del 1 %" : `${Math.floor(x * 100 + 1e-9)} %`);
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
  const que = p.acumulado ? "el total" : "la media";
  const signo = (x: number) => `${x < 0 ? "−" : "+"}${numero(Math.abs(x) * 100)} %`;
  const detalle = (c: (typeof con)[number]) => `de ${numero(c.antes)} a ${medida(p, c.ahora)} (${signo(c.cambio)})`;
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

function comentarioMuestreo({ p, resumen, nombre }: DatosConsulta): string[] {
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
      ? `${nombre(alta.estacionId)} tiene ${plural(n, ...muestra)} en el periodo, con una mediana de ${medida(p, alta.mediana)}${categoria(alta.mediana)}.`
      : `El periodo reúne ${plural(n, ...muestra)} de ${resumen.length} puntos. La mediana más alta es la de ${nombre(alta.estacionId)}, con ${medida(p, alta.mediana)}${categoria(alta.mediana)}, y la más baja la de ${nombre(baja.estacionId)}, con ${medida(p, baja.mediana)}${categoria(baja.mediana)}.`,
    n > 1 && maxima.maximo > minima.minimo && `Los resultados van de ${medida(p, minima.minimo)}${resumen.length > 1 ? ` en ${nombre(minima.estacionId)}` : ""} (${fechaTexto(minima.fechaMinimo)}) a ${medida(p, maxima.maximo)}${resumen.length > 1 ? ` en ${nombre(maxima.estacionId)}` : ""} (${fechaTexto(maxima.fechaMaximo)}).`,
  ]);
  const pocas = resumen.filter((r) => r.n < 3).length;
  const segundo = unir([
    menorQue > 0 && `Hay ${plural(menorQue, "resultado", "resultados")} por debajo del límite de detección (${parte(menorQue / n)}), que ${menorQue === 1 ? "entra" : "entran"} en el cálculo con el valor de ese límite.`,
    pocas > 0 && (resumen.length === 1 ? "Con menos de tres muestras, la mediana es solo indicativa." : `En ${plural(pocas, "punto", "puntos")} hay menos de tres muestras y la mediana es solo indicativa.`),
  ]);
  return [primero, segundo].filter(Boolean);
}

export function comentarioConsulta(d: DatosConsulta): string[] {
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
  const que = p.acumulado ? "total" : "media";
  const articulo = p.acumulado ? "El" : "La";
  const pico = mayor(resumen, (r) => r.maximo);
  const minimo = menor(resumen, (r) => r.minimo);

  const alta = comparables.length ? mayor(comparables, valor) : null;
  const baja = comparables.length ? menor(comparables, valor) : null;
  const nivel = !alta || !baja
    ? `Ninguna de las ${resumen.length} estaciones tiene dato válido en el ${exigido}, por lo que no se comparan sus ${p.acumulado ? "totales" : "medias"}.`
    : una
    ? `${nombre(alta.estacionId)} registró ${p.acumulado ? "un total" : "una media"} de ${medida(p, valor(alta))} en ${plural(alta.n, "día válido", "días válidos")}.`
    : comparables.length === 1
      ? `Solo ${nombre(alta.estacionId)} tiene dato válido en el ${exigido} o más; su ${que} es de ${medida(p, valor(alta))}.`
      : `${articulo} ${que} más ${p.acumulado ? "alto" : "alta"} se presentó en ${nombre(alta.estacionId)}, con ${medida(p, valor(alta))}, y ${p.acumulado ? "el más bajo" : "la más baja"} en ${nombre(baja.estacionId)}, con ${medida(p, valor(baja))}.`;
  const extremos = p.acumulado
    ? `El día de mayor registro fue el ${fechaTexto(pico.fechaMaximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, con ${medida(p, pico.maximo)}.${una && pico.conLluvia > 0 ? ` Hubo ${plural(pico.conLluvia, "día", "días")} con 1 mm o más.` : ""}`
    : p.limite
      ? null
      : `Los valores diarios van de ${medida(p, minimo.minimo)} (${una ? "" : `${nombre(minimo.estacionId)}, `}${fechaTexto(minimo.fechaMinimo)}) a ${medida(p, pico.maximo)} (${una ? "" : `${nombre(pico.estacionId)}, `}${fechaTexto(pico.fechaMaximo)}).`;

  let norma: string | null = null;
  if (p.limite) {
    const sobre = resumen.reduce((s, r) => s + r.sobre, 0);
    const con = resumen.filter((r) => r.sobre > 0).sort((a, b) => b.sobre - a.sobre);
    const limite = `${p.limite.valor.toLocaleString("es-CO")} ${p.unidad}`;
    const dato = `${p.exposicion === "8 horas" ? "La" : "El"} ${datoDiario(p)}`;
    norma =
      sobre === 0
        ? `Ningún día superó el límite de ${limite}; el valor más alto fue ${concentracion(p, pico.maximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, el ${fechaTexto(pico.fechaMaximo)}.`
        : `${dato} superó el límite de ${limite} en ${entero(sobre)} de ${plural(dias, "día válido", "días válidos")}${una ? "" : ", sumadas las estaciones"} (${parte(sobre / dias)})${una ? "" : `: ${nombrar(con.map((r) => `${nombre(r.estacionId)} (${entero(r.sobre)})`))}`}. El valor más alto fue ${concentracion(p, pico.maximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, el ${fechaTexto(pico.fechaMaximo)}.`;
  }
  const cobertura =
    incompletas.length === 0 || (completas.length === 0 && !una)
      ? null
      : una
        ? `La serie tiene ${plural(incompletas[0].n, "día válido", "días válidos")}, menos del ${exigido}, por lo que ${p.acumulado ? "el total" : "la media"} no representa el periodo.`
        : `${nombrar(incompletas.map((r) => `${nombre(r.estacionId)} (${plural(r.n, "día", "días")})`))} ${incompletas.length === 1 ? "no alcanza" : "no alcanzan"} el ${exigido} y no ${incompletas.length === 1 ? "entra" : "entran"} en la comparación.`;
  return [unir([nivel, extremos]), unir([norma]), unir([comparacion(d), cobertura])].filter(Boolean);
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
  detenidas,
  nombre,
}: {
  p: Parametro;
  rango: Rango;
  tramos: Tramo[];
  filas: (FilaEstado & Continuidad)[];
  detenidas: Detenida[];
  nombre: Nombre;
}): string[] {
  if (filas.length === 0) return [];
  const bajas = filas.filter((f) => f.total < FRACCION_MES).sort((a, b) => a.total - b.total);
  const peor = bajas[0];
  const exigido = `${FRACCION_MES * 100} %`;
  const general =
    bajas.length === 0
      ? `${filas.length === 1 ? `${nombre(filas[0].estacionId)} tiene` : `Las ${filas.length} estaciones tienen`} dato válido de ${parametro(p)} en el ${exigido} de los días o más, por lo que ${filas.length === 1 ? "su promedio representa" : "sus promedios representan"} el periodo.`
      : filas.length === 1
        ? `${nombre(peor.estacionId)} tiene dato válido de ${parametro(p)} en el ${parte(peor.total)} de los días. No alcanza el ${exigido}, por lo que su promedio no representa el periodo.`
        : `${filas.length - bajas.length} de ${filas.length} estaciones tienen dato válido de ${parametro(p)} en el ${exigido} de los días o más. ${nombrar(bajas.map((f) => `${nombre(f.estacionId)} (${parte(f.total)})`))} ${bajas.length === 1 ? "no lo alcanza y su promedio no representa" : "no lo alcanzan y sus promedios no representan"} el periodo.`;

  const larga = filas.filter((c) => c.interrupcion).sort((a, b) => b.interrupcion!.dias - a.interrupcion!.dias)[0];
  const i = larga?.interrupcion;
  const interrupcion =
    i &&
    i.dias > 1 &&
    (i.hasta === rango.hasta
      ? `La interrupción más larga es la de ${nombre(larga.estacionId)}, sin dato válido desde el ${fechaTexto(i.desde)} (${entero(i.dias)} días hasta el final del periodo).`
      : `La interrupción más larga es la de ${nombre(larga.estacionId)}, con ${entero(i.dias)} días sin dato válido, del ${lapso(i)}.`);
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
  const propias = detenidas.filter((d) => d.parametro === p.codigo && filas.some((f) => f.estacionId === d.estacionId));
  const atraso = propias.length > 0 && `${nombrar(propias.map((d) => `${nombre(d.estacionId)} (${fechaTexto(d.ultimo)})`))} ${propias.length === 1 ? "dejó" : "dejaron"} de reportar este parámetro; entre paréntesis, la fecha del último dato.`;
  return [general, unir([interrupcion, vacios.length > 0 && `Sin ningún dato válido: ${vacios.join("; ")}.`, descartados]), atraso || ""].filter(Boolean);
}

type GrupoAire = { clave: string; cuentas: number[]; n: number; promedio: number; completa: boolean; sobre: number; maximo: { valor: number; fecha: string } };

export function comentarioTableroAire({ p, rango, dias, sobre, estaciones, ultimo = null, nombre }: { ultimo?: { fecha: string; ica: number; estacionId: string } | null; p: Parametro; rango: Rango; dias: number; sobre: number; estaciones: GrupoAire[]; nombre: Nombre }): string[] {
  if (dias === 0) return [];
  const cuentas = CATEGORIAS_ICA.map((c, i) => ({ nombre: c.nombre, n: estaciones.reduce((s, e) => s + e.cuentas[i], 0) })).filter((c) => c.n > 0);
  const [primera, ...resto] = [...cuentas].sort((a, b) => b.n - a.n);
  const categorias = `El ICA del aire por ${parametro(p)} estuvo en categoría ${primera.nombre} en ${resto.length === 0 ? `todos los días válidos (${entero(dias)})` : `${entero(primera.n)} de ${entero(dias)} días válidos (${parte(primera.n / dias)})`}${resto.length === 0 ? "" : `; en ${resto.map((c) => `${c.nombre}, ${plural(c.n, "día", "días")}`).join("; en ")}`}.`;
  const pico = mayor(estaciones, (e) => e.maximo.valor);
  const limite = `${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`;
  const con = estaciones.filter((e) => e.sobre > 0).sort((a, b) => b.sobre - a.sobre);
  const maximo = `La concentración más alta fue ${concentracion(p, pico.maximo.valor)}, en ${nombre(pico.clave)}, el ${fechaTexto(pico.maximo.fecha)}.`;
  const norma = sobre === 0 ? `Ningún día superó el límite de ${limite}. ${maximo}` : `El límite de ${limite} se superó en ${plural(sobre, "día", "días")}: ${nombrar(con.map((e) => `${nombre(e.clave)} (${entero(e.sobre)})`))}. ${maximo}`;
  const completas = estaciones.filter((e) => e.completa);
  const anual = diasEntre(rango.desde, rango.hasta);
  let medias: string | null = null;
  // El límite anual se compara solo con un periodo de un año.
  if (p.limiteAnual !== undefined && completas.length > 0 && anual >= 365 && anual <= 366) {
    const altas = completas.filter((e) => e.promedio > p.limiteAnual!);
    const sobre2030 = p.limiteAnual2030 === undefined ? [] : completas.filter((e) => e.promedio > p.limiteAnual2030!);
    const alta = mayor(completas, (e) => e.promedio);
    medias = unir([
      `La media más alta de los doce meses es la de ${nombre(alta.clave)}, con ${medida(p, alta.promedio)}.`,
      altas.length === 0 ? `Ninguna de las ${completas.length} estaciones con datos suficientes supera el límite anual de ${p.limiteAnual} ${p.unidad}` : `${nombrar(altas.map((e) => nombre(e.clave)))} ${altas.length === 1 ? "supera" : "superan"} el límite anual de ${p.limiteAnual} ${p.unidad}`,
    ]);
    medias += p.limiteAnual2030 === undefined ? "." : `; ${sobre2030.length === 0 ? "tampoco el" : sobre2030.length === completas.length && completas.length > 1 ? `las ${completas.length} superan el` : `${plural(sobre2030.length, "estación supera", "estaciones superan")} el`} de ${p.limiteAnual2030} ${p.unidad} exigible desde 2030.`;
  }
  const incompletas = estaciones.length - completas.length;
  const reciente = ultimo && `El ${fechaTexto(ultimo.fecha)}, último día con datos, el mayor ICA del aire fue ${ultimo.ica} (${categoriaIca(ultimo.ica).nombre}), en ${nombre(ultimo.estacionId)}.`;
  return [unir([reciente]), unir([categorias]), norma, unir([medias, incompletas > 0 && `No se compara la media de ${plural(incompletas, "estación", "estaciones")}, por falta de días válidos.`])].filter(Boolean);
}

export function comentarioTableroAgua({ puntos, anios, ultimoMes = null, nombre }: { ultimoMes?: MesAgua | null; puntos: { estacionId: string; valor: number; muestras: number }[]; anios: { anio: string; cuentas: number[] }[]; nombre: Nombre }): string[] {
  if (puntos.length === 0) return [];
  const cuentas = CATEGORIAS_AGUA.map((c, i) => ({ nombre: c.nombre, n: puntos.filter((x) => categoriaAgua(x.valor) === i).length })).filter((c) => c.n > 0);
  const primera = mayor(cuentas, (c) => c.n);
  const resto = cuentas.filter((c) => c !== primera).reverse();
  const general =
    puntos.length === 1
      ? `${nombre(puntos[0].estacionId)} tiene una mediana del ICA7 de ${textoIca7(puntos[0].valor)}, categoría ${primera.nombre}, con ${plural(puntos[0].muestras, "muestra", "muestras")}.`
      : `Según la mediana del ICA7, ${resto.length === 0 ? `los ${puntos.length} puntos están` : `${primera.n} de ${puntos.length} puntos están`} en categoría ${primera.nombre}${resto.length ? `, ${lista.format(resto.map((c) => `${c.n} en ${c.nombre}`))}` : ""}.`;
  const baja = menor(puntos, (x) => x.valor);
  const alta = mayor(puntos, (x) => x.valor);
  const extremos = puntos.length > 1 && `La mediana más baja es la de ${nombre(baja.estacionId)} (${textoIca7(baja.valor)}) y la más alta la de ${nombre(alta.estacionId)} (${textoIca7(alta.valor)}).`;
  const total = (a: { cuentas: number[] }) => a.cuentas.reduce((s, n) => s + n, 0);
  const malas = (a: { cuentas: number[] }) => a.cuentas[0] + a.cuentas[1];
  const [previo, ultimo] = anios.slice(-2);
  const evolucion =
    ultimo && puntos.length > 1 && `En ${ultimo.anio}, ${malas(ultimo)} de ${total(ultimo)} puntos quedaron en Mala o Muy mala (${parte(malas(ultimo) / total(ultimo))}); en ${previo.anio} fueron ${malas(previo)} de ${total(previo)} (${parte(malas(previo) / total(previo))}).`;
  const una = puntos.filter((x) => x.muestras === 1).length;
  const reciente =
    ultimoMes && puntos.length > 1 && `En ${MESES[ultimoMes.mes]} de ${ultimoMes.anio}, último mes con muestreo, la mediana del ICA7 fue de ${textoIca7(ultimoMes.valor)} (${CATEGORIAS_AGUA[categoriaAgua(ultimoMes.valor)].nombre}) en ${plural(ultimoMes.puntos, "punto", "puntos")}.`;
  return [unir([reciente]), unir([general, extremos]), unir([evolucion, una > 0 && puntos.length > 1 && `En ${plural(una, "punto", "puntos")} hay una sola muestra en el periodo.`])].filter(Boolean);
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
}): string[] {
  const mm = (n: number) => `${entero(Math.round(n))} mm`;
  const con = (meses ?? []).flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  const total = con.reduce((s, m) => s + m.v, 0);
  const alto = con.length > 1 ? mayor(con, (m) => m.v) : null;
  const bajo = con.length > 1 ? menor(con, (m) => m.v) : null;
  const ciclo =
    alto && bajo && `${mayuscula(MESES[alto.i])} es el mes de mayor precipitación media, con ${mm(alto.v)}${con.length === 12 && total > 0 ? ` (${parte(alto.v / total)} del total anual)` : ""}, y ${MESES[bajo.i]} el de menor, con ${mm(bajo.v)}.`;
  const xs = porEstacion.length ? porEstacion : totales;
  const que = porEstacion.length ? "La precipitación media anual" : "La precipitación del periodo";
  const estaciones =
    xs.length === 1
      ? `${que} en ${nombre(xs[0].estacionId)} es de ${mm(xs[0].valor)}.`
      : xs.length > 1 && `${que} va de ${mm(menor(xs, (e) => e.valor).valor)} en ${nombre(menor(xs, (e) => e.valor).estacionId)} a ${mm(mayor(xs, (e) => e.valor).valor)} en ${nombre(mayor(xs, (e) => e.valor).estacionId)}.`;
  const humedo = anios.length > 2 ? mayor(anios, (a) => a.valor) : null;
  const seco = anios.length > 2 ? menor(anios, (a) => a.valor) : null;
  const deEstaciones = (n: number) => plural(n, "estación", "estaciones");
  const extremos =
    humedo && seco && `El año más lluvioso fue ${humedo.anio}, con ${mm(humedo.valor)} de media en ${deEstaciones(humedo.estaciones)}, y el más seco ${seco.anio}, con ${mm(seco.valor)} en ${deEstaciones(seco.estaciones)}.${humedo.estaciones !== seco.estaciones ? " Parte de la diferencia puede venir de las estaciones que midieron cada año." : ""}`;
  const u = reciente?.ultimo;
  const comparado = u && reciente.meses.find((m) => m.anio === u.anio && m.mes === u.mes);
  const encima = reciente?.meses.filter((m) => m.cambio > 0).length ?? 0;
  const actualidad = u && [
    `En ${MESES[u.mes]} de ${u.anio}, último mes con datos, la precipitación media fue de ${mm(u.valor)} en ${deEstaciones(u.estaciones)}.`,
    comparado &&
      `${comparado.estaciones === u.estaciones ? "Es" : `En las ${entero(comparado.estaciones)} que tienen historia suficiente fue de ${mm(comparado.valor)},`} ${Math.round(comparado.cambio * 100) === 0 ? "igual al" : `${Math.round(Math.abs(comparado.cambio) * 100)} % ${comparado.cambio > 0 ? "mayor" : "menor"} que el`} promedio histórico del mes (${mm(comparado.historico)}).`,
    reciente.meses.length > 2 && `De los últimos ${reciente.meses.length} meses comparados, ${encima === 0 ? "ninguno superó" : encima === 1 ? "uno superó" : `${encima} superaron`} su promedio histórico.`,
  ];
  return [unir(actualidad ?? []), unir([ciclo, estaciones]), unir([extremos])].filter(Boolean);
}

export function comentarioNiveles({ lista: eps, rango, nombre }: { lista: Episodio[]; rango: Rango; nombre: Nombre }): string[] {
  if (eps.length === 0) return [`Del ${lapso(rango)}, ninguna media móvil llegó al nivel de prevención en las estaciones y contaminantes consultados.`];
  const contaminante = (codigo: string) => parametro(CONTAMINANTES_NIVEL.find((c) => c.codigo === codigo)!);
  const agrupar = (clave: (e: Episodio) => string) => [...Map.groupBy(eps, clave)].map(([k, xs]) => ({ k, n: xs.length })).sort((a, b) => b.n - a.n);
  const porContaminante = agrupar((e) => e.contaminante);
  const porEstacion = agrupar((e) => e.estacionId);
  const alto = [...eps].sort((a, b) => b.nivel - a.nivel || b.horas - a.horas)[0];
  const largo = mayor(eps, (e) => e.horas);
  const dias = (e: Episodio) => (e.desde === e.hasta ? `el ${fechaTexto(e.desde)}` : `del ${lapso(e)}`);
  const conCondicion = eps.filter((e) => e.declaratoria > 0);
  return [
    unir([
      `El periodo tiene ${plural(eps.length, "episodio", "episodios")}: ${nombrar(porContaminante.map((x) => `${contaminante(x.k)} (${x.n})`))}.`,
      porEstacion.length === 1 ? `Todos corresponden a ${nombre(porEstacion[0].k)}.` : `Por estación: ${nombrar(porEstacion.map((x) => `${nombre(x.k)} (${x.n})`))}.`,
    ]),
    unir([
      `El nivel más alto fue ${NIVELES[alto.nivel - 1].nombre.toLowerCase()}, por ${contaminante(alto.contaminante)} en ${nombre(alto.estacionId)}, ${dias(alto)}, con una concentración máxima de ${numero(alto.pico)} µg/m³.`,
      largo !== alto && largo.horas > 1 && `El episodio con más horas fue el de ${contaminante(largo.contaminante)} en ${nombre(largo.estacionId)}, ${dias(largo)}, con ${entero(largo.horas)} horas en prevención o más.`,
      conCondicion.length === 0
        ? "Ninguno se mantuvo el tiempo que exige el artículo 11 de la Resolución 2254 de 2017 para declarar el nivel."
        : `El tiempo que exige el artículo 11 de la Resolución 2254 de 2017 para declarar el nivel se cumplió en ${plural(conCondicion.length, "episodio", "episodios")}.`,
    ]),
  ];
}

export function comentarioLimites({ comparaciones, anio, parcial, nombre }: { comparaciones: Comparacion[]; anio: number; parcial: string | null; nombre: Nombre }): string[] {
  const de = (r: Comparacion["resultado"]) => comparaciones.filter((c) => c.resultado === r);
  const [cumplen, superan, faltan] = [de("cumple"), de("supera"), de("insuficiente")];
  const evaluadas = cumplen.length + superan.length;
  const limite = ({ limite: l }: Comparacion) => `${l.contaminante === "Ozono" ? "ozono" : l.contaminante} ${l.anual ? "anual" : `en ${l.tiempo}`}`;
  /** «PM2.5 en 24 horas: Club Unión (5 días)», un grupo por límite. */
  const agrupar = (xs: Comparacion[], valor: (c: Comparacion) => string, orden: (c: Comparacion) => number) =>
    [...Map.groupBy(xs, limite)].map(([k, ys]) => `${k}, ${nombrar([...ys].sort((a, b) => orden(b) - orden(a)).map((c) => `${nombre(c.dato.estacionId)} (${valor(c)})`))}`).join("; ");
  const media = (c: Comparacion) => `${c.dato.media.toLocaleString("es-CO", { maximumFractionDigits: 2 })} µg/m³`;
  const cortos = superan.filter((c) => !c.limite.anual);
  const anuales = superan.filter((c) => c.limite.anual);
  const medias = comparaciones.filter((c) => c.limite.anual && c.resultado !== "insuficiente");
  const en2030 = comparaciones.filter((c) => c.resultado2030 === "supera");
  return [
    evaluadas === 0
      ? `Ninguna estación tiene datos suficientes en ${anio} para evaluar los límites.`
      : unir([
          `En ${anio}${parcial ? `, con datos hasta el ${fechaTexto(parcial)},` : ""} se evaluaron ${plural(evaluadas, "combinación", "combinaciones")} de estación y límite: ${entero(cumplen.length)} ${cumplen.length === 1 ? "cumple" : "cumplen"} y ${entero(superan.length)} ${superan.length === 1 ? "supera" : "superan"} el límite.`,
          faltan.length > 0 && `En ${entero(faltan.length)} más no hay datos suficientes para concluir.`,
        ]),
    unir([
      cortos.length > 0 && `Días sobre el límite: ${agrupar(cortos, (c) => plural(c.dato.sobre, "día", "días"), (c) => c.dato.sobre)}.`,
      medias.length > 0 && (anuales.length === 0 ? "Todos los promedios anuales evaluados están dentro del límite." : `Promedio anual sobre el límite: ${agrupar(anuales, media, (c) => c.dato.media)}.`),
    ]),
    evaluadas === 0
      ? ""
      : en2030.length === 0
        ? "Con los niveles que rigen desde 2030, ninguna estación superaría el límite."
        : `Con los niveles que rigen desde 2030 superarían el límite: ${agrupar(en2030, (c) => (c.limite.anual ? media(c) : plural(c.dato.sobre2030, "día", "días")), (c) => (c.limite.anual ? c.dato.media : c.dato.sobre2030))}.`,
  ].filter(Boolean);
}

type PuntoRio = { codigo: string; valor: number; muestras: number };
type Celda = { cumplen: number; total: number } | null;

export function comentarioRios({
  p,
  puntos,
  cambio,
  parametros,
  filas,
}: {
  p: Parametro;
  puntos: PuntoRio[];
  cambio: { de: PuntoRio; a: PuntoRio } | null;
  parametros: Pick<Parametro, "nombre">[];
  filas: { codigo: string; celdas: Celda[] }[];
}): string[] {
  const categoria = (v: number) => (p.codigo === "ICA7" ? ` (${CATEGORIAS_AGUA[categoriaAgua(v)].nombre})` : "");
  const salida: string[] = [];
  if (puntos.length > 1) {
    const [a, b] = [puntos[0], puntos[puntos.length - 1]];
    salida.push(
      unir([
        `De aguas arriba a aguas abajo, la mediana pasa de ${medida(p, a.valor)}${categoria(a.valor)} en ${a.codigo} a ${medida(p, b.valor)}${categoria(b.valor)} en ${b.codigo}.`,
        cambio && `El mayor deterioro entre puntos consecutivos está entre ${cambio.de.codigo} y ${cambio.a.codigo}, de ${p.codigo === "ICA7" ? textoIca7(cambio.de.valor) : numero(cambio.de.valor)} a ${medida(p, cambio.a.valor)}.`,
      ]),
    );
  } else if (puntos.length === 1) {
    salida.push(`Solo ${puntos[0].codigo} tiene muestras en el periodo, con una mediana de ${medida(p, puntos[0].valor)}${categoria(puntos[0].valor)}.`);
  }
  const porParametro = parametros
    .map((x, i) => ({ nombre: parametro(x), celdas: filas.flatMap((f) => (f.celdas[i] ? [{ codigo: f.codigo, ...f.celdas[i]! }] : [])) }))
    .filter((x) => x.celdas.length > 0)
    .map((x) => ({ ...x, cumplen: x.celdas.reduce((s, c) => s + c.cumplen, 0), total: x.celdas.reduce((s, c) => s + c.total, 0) }));
  if (porParametro.length > 0) {
    const pleno = porParametro.filter((x) => x.cumplen === x.total);
    const peor = menor(porParametro, (x) => x.cumplen / x.total);
    const nunca = peor.celdas.filter((c) => c.cumplen === 0).map((c) => c.codigo);
    salida.push(
      pleno.length === porParametro.length
        ? "Todas las muestras evaluadas cumplen los objetivos de calidad."
        : unir([
            `El objetivo de calidad que menos se cumple es el de ${peor.nombre}, con ${entero(peor.cumplen)} de ${plural(peor.total, "muestra", "muestras")} (${parte(peor.cumplen / peor.total)})${nunca.length ? `; en ${nombrar(nunca)} no lo cumple ninguna` : ""}.`,
            pleno.length > 0 && `Se cumple en todas las muestras el de ${lista.format(pleno.map((x) => x.nombre))}.`,
          ]),
    );
  }
  return salida;
}
