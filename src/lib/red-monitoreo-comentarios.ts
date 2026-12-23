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

/** Cómo se presenta el hallazgo principal: supera la norma, la cumple o solo informa. */
export type Tono = "alerta" | "bien" | "dato";

/** Comentario técnico de cada consulta, armado solo con las cifras del periodo consultado. En `texto`, la cifra principal va entre `**`. */
export type Apartado = { titulo: string; texto: string; /** Lo que se enumera: qué y cuánto. */ puntos?: [string, string][]; /** Solo en el hallazgo principal. */ tono?: Tono };

/** Solo los apartados que tienen algo que decir. */
const apartados = (...xs: [string, (string | false | null | undefined)[], [string, string][]?][]): Apartado[] =>
  xs.map(([titulo, frases, puntos]) => ({ titulo, texto: unir(frases), ...(puntos?.length && { puntos }) })).filter((a) => a.texto || a.puntos);
/** Marca el hallazgo principal: el apartado `titulo` o, si no salió, el primero, que solo informa. */
const destacar = (xs: Apartado[], titulo: string, tono: Tono): Apartado[] => {
  const i = xs.findIndex((a) => a.titulo === titulo);
  return xs.map((a, j) => (j === Math.max(i, 0) ? { ...a, tono: i < 0 ? "dato" : tono } : a));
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
  const que = p.acumulado ? "el total" : "la media";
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
      ? `${nombre(alta.estacionId)} tiene ${plural(n, ...muestra)} en el periodo, con una mediana de ${k(medida(p, alta.mediana))}${categoria(alta.mediana)}.`
      : `El periodo reúne ${k(plural(n, ...muestra))} de ${resumen.length} puntos. La mediana más alta es la de ${nombre(alta.estacionId)}, con ${k(medida(p, alta.mediana))}${categoria(alta.mediana)}, y la más baja la de ${nombre(baja.estacionId)}, con ${k(medida(p, baja.mediana))}${categoria(baja.mediana)}.`,
  ]);
  const rango = unir([
    n > 1 && maxima.maximo > minima.minimo && `Los resultados van de ${medida(p, minima.minimo)}${resumen.length > 1 ? ` en ${nombre(minima.estacionId)}` : ""} (${fechaTexto(minima.fechaMinimo)}) a ${medida(p, maxima.maximo)}${resumen.length > 1 ? ` en ${nombre(maxima.estacionId)}` : ""} (${fechaTexto(maxima.fechaMaximo)}).`,
  ]);
  const pocas = resumen.filter((r) => r.n < 3).length;
  const segundo = unir([
    menorQue > 0 && `Hay ${plural(menorQue, "resultado", "resultados")} por debajo del límite de detección (${parte(menorQue / n)}), que ${menorQue === 1 ? "entra" : "entran"} en el cálculo con el valor de ese límite.`,
    pocas > 0 && (resumen.length === 1 ? "Con menos de tres muestras, la mediana es solo indicativa." : `En ${plural(pocas, "punto", "puntos")} hay menos de tres muestras y la mediana es solo indicativa.`),
  ]);
  return destacar(apartados(["Mediana del periodo", [primero]], ["Valores extremos", [rango]], ["Alcance de los datos", [segundo]]), "Mediana del periodo", "dato");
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
  const que = p.acumulado ? "total" : "media";
  const articulo = p.acumulado ? "El" : "La";
  const pico = mayor(resumen, (r) => r.maximo);
  const minimo = menor(resumen, (r) => r.minimo);

  const alta = comparables.length ? mayor(comparables, valor) : null;
  const baja = comparables.length ? menor(comparables, valor) : null;
  const nivel = !alta || !baja
    ? `Ninguna de las ${resumen.length} estaciones tiene dato válido en el ${exigido}, por lo que no se comparan sus ${p.acumulado ? "totales" : "medias"}.`
    : una
    ? `${nombre(alta.estacionId)} registró ${p.acumulado ? "un total" : "una media"} de ${k(medida(p, valor(alta)))} en ${plural(alta.n, "día válido", "días válidos")}.`
    : comparables.length === 1
      ? `Solo ${nombre(alta.estacionId)} tiene dato válido en el ${exigido} o más; su ${que} es de ${k(medida(p, valor(alta)))}.`
      : `${articulo} ${que} más ${p.acumulado ? "alto" : "alta"} se presentó en ${nombre(alta.estacionId)}, con ${k(medida(p, valor(alta)))}, y ${p.acumulado ? "el más bajo" : "la más baja"} en ${nombre(baja.estacionId)}, con ${k(medida(p, valor(baja)))}.`;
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
        ? `${k("Ningún día")} superó el límite de ${limite}; el valor más alto fue ${concentracion(p, pico.maximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, el ${fechaTexto(pico.fechaMaximo)}.`
        : `${dato} superó el límite de ${limite} en ${k(entero(sobre))} de ${plural(dias, "día válido", "días válidos")}${una ? "" : ", sumadas las estaciones"} (${parte(sobre / dias)})${una ? "" : `: ${nombrar(con.map((r) => `${nombre(r.estacionId)} (${entero(r.sobre)})`))}`}. El valor más alto fue ${concentracion(p, pico.maximo)}${una ? "" : `, en ${nombre(pico.estacionId)}`}, el ${fechaTexto(pico.fechaMaximo)}.`;
  }
  const cobertura =
    incompletas.length === 0 || (completas.length === 0 && !una)
      ? null
      : una
        ? `La serie tiene ${plural(incompletas[0].n, "día válido", "días válidos")}, menos del ${exigido}, por lo que ${p.acumulado ? "el total" : "la media"} no representa el periodo.`
        : `${nombrar(incompletas.map((r) => `${nombre(r.estacionId)} (${plural(r.n, "día", "días")})`))} ${incompletas.length === 1 ? "no alcanza" : "no alcanzan"} el ${exigido} y no ${incompletas.length === 1 ? "entra" : "entran"} en la comparación.`;
  return destacar(
    apartados(
      [p.acumulado ? "Total del periodo" : "Media del periodo", [nivel, extremos]],
      ["Frente al límite", [norma]],
      ["Frente al año anterior", [comparacion(d)]],
      ["Días con dato", [cobertura]],
    ),
    "Frente al límite",
    resumen.some((r) => r.sobre > 0) ? "alerta" : "bien",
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
  detenidas,
  nombre,
}: {
  p: Parametro;
  rango: Rango;
  tramos: Tramo[];
  filas: (FilaEstado & Continuidad)[];
  detenidas: Detenida[];
  nombre: Nombre;
}): Apartado[] {
  if (filas.length === 0) return [];
  const bajas = filas.filter((f) => f.total < FRACCION_MES).sort((a, b) => a.total - b.total);
  const peor = bajas[0];
  const exigido = `${FRACCION_MES * 100} %`;
  const general =
    bajas.length === 0
      ? `${filas.length === 1 ? `${nombre(filas[0].estacionId)} tiene` : `Las ${filas.length} estaciones tienen`} dato válido de ${parametro(p)} en el ${exigido} de los días o más, por lo que ${filas.length === 1 ? "su promedio representa" : "sus promedios representan"} el periodo.`
      : filas.length === 1
        ? `${nombre(peor.estacionId)} tiene dato válido de ${parametro(p)} en el ${k(cobertura(peor.total))} de los días. No alcanza el ${exigido}, por lo que su promedio no representa el periodo.`
        : `${k(`${filas.length - bajas.length} de ${filas.length}`)} estaciones tienen dato válido de ${parametro(p)} en el ${exigido} de los días o más. ${nombrar(bajas.map((f) => `${nombre(f.estacionId)} (${cobertura(f.total)})`))} ${bajas.length === 1 ? "no lo alcanza y su promedio no representa" : "no lo alcanzan y sus promedios no representan"} el periodo.`;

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
  const propias = detenidas.filter((d) => d.parametro === p.codigo && filas.some((f) => f.estacionId === d.estacionId));
  const atraso = propias.length > 0 && `${nombrar(propias.map((d) => `${nombre(d.estacionId)} (${fechaTexto(d.ultimo)})`))} ${propias.length === 1 ? "dejó" : "dejaron"} de reportar este parámetro; entre paréntesis, la fecha del último dato.`;
  return destacar(
    apartados(
      ["Días con dato válido", [general, descartados]],
      ["Interrupciones", [interrupcion, vacios.length > 0 && `Sin ningún dato válido: ${vacios.join("; ")}.`]],
      ["Estaciones con reporte interrumpido", [atraso]],
    ),
    "Días con dato válido",
    bajas.length ? "alerta" : "bien",
  );
}

type GrupoAire = { clave: string; cuentas: number[]; n: number; promedio: number; completa: boolean; sobre: number; maximo: { valor: number; fecha: string } };

export function comentarioTableroAire({ p, rango, dias, sobre, estaciones, ultimo = null, nombre }: { ultimo?: { fecha: string; ica: number; estacionId: string } | null; p: Parametro; rango: Rango; dias: number; sobre: number; estaciones: GrupoAire[]; nombre: Nombre }): Apartado[] {
  if (dias === 0) return [];
  const cuentas = CATEGORIAS_ICA.map((c, i) => ({ nombre: c.nombre, n: estaciones.reduce((s, e) => s + e.cuentas[i], 0) })).filter((c) => c.n > 0);
  const [primera, ...resto] = [...cuentas].sort((a, b) => b.n - a.n);
  const categorias = `El ICA del aire por ${parametro(p)} estuvo en categoría ${primera.nombre} en ${resto.length === 0 ? `todos los días válidos (${entero(dias)})` : `${entero(primera.n)} de ${entero(dias)} días válidos (${k(parte(primera.n / dias))})`}${resto.length === 0 ? "" : `; en ${resto.map((c) => `${c.nombre}, ${plural(c.n, "día", "días")}`).join("; en ")}`}.`;
  const pico = mayor(estaciones, (e) => e.maximo.valor);
  const limite = `${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`;
  const con = estaciones.filter((e) => e.sobre > 0).sort((a, b) => b.sobre - a.sobre);
  const maximo = `La concentración más alta fue ${concentracion(p, pico.maximo.valor)}, en ${nombre(pico.clave)}, el ${fechaTexto(pico.maximo.fecha)}.`;
  const norma = sobre === 0 ? `${k("Ningún día")} superó el límite de ${limite}. ${maximo}` : `El límite de ${limite} se superó en ${k(plural(sobre, "día", "días"))}: ${nombrar(con.map((e) => `${nombre(e.clave)} (${entero(e.sobre)})`))}. ${maximo}`;
  const completas = estaciones.filter((e) => e.completa);
  const anual = diasEntre(rango.desde, rango.hasta);
  let medias: string | null = null;
  // El límite anual se compara solo con un periodo de un año.
  if (p.limiteAnual !== undefined && completas.length > 0 && anual >= 365 && anual <= 366) {
    const altas = completas.filter((e) => e.promedio > p.limiteAnual!);
    const sobre2030 = p.limiteAnual2030 === undefined ? [] : completas.filter((e) => e.promedio > p.limiteAnual2030!);
    const alta = mayor(completas, (e) => e.promedio);
    medias = unir([
      `La media más alta de los doce meses es la de ${nombre(alta.clave)}, con ${k(medida(p, alta.promedio))}.`,
      altas.length === 0 ? `Ninguna de las ${completas.length} estaciones con datos suficientes supera el límite anual de ${p.limiteAnual} ${p.unidad}` : `${nombrar(altas.map((e) => nombre(e.clave)))} ${altas.length === 1 ? "supera" : "superan"} el límite anual de ${p.limiteAnual} ${p.unidad}`,
    ]);
    medias += p.limiteAnual2030 === undefined ? "." : `; ${sobre2030.length === 0 ? "tampoco el" : sobre2030.length === completas.length && completas.length > 1 ? `las ${completas.length} superan el` : `${plural(sobre2030.length, "estación supera", "estaciones superan")} el`} de ${p.limiteAnual2030} ${p.unidad} exigible desde 2030.`;
  }
  const incompletas = estaciones.length - completas.length;
  const reciente = ultimo && `El ${fechaTexto(ultimo.fecha)}, último día con datos, el mayor ICA del aire fue ${k(ultimo.ica)} (${categoriaIca(ultimo.ica).nombre}), en ${nombre(ultimo.estacionId)}.`;
  return destacar(apartados(["Último día con datos", [reciente]], ["ICA del aire en el periodo", [categorias]], ["Frente al límite", [norma]], ["Media por estación", [medias, incompletas > 0 && `No se compara la media de ${plural(incompletas, "estación", "estaciones")}, por falta de días válidos.`]]), "Frente al límite", sobre > 0 ? "alerta" : "bien");
}

export function comentarioTableroAgua({ puntos, anios, ultimoMes = null, nombre }: { ultimoMes?: MesAgua | null; puntos: { estacionId: string; valor: number; muestras: number }[]; anios: { anio: string; cuentas: number[] }[]; nombre: Nombre }): Apartado[] {
  if (puntos.length === 0) return [];
  const cuentas = CATEGORIAS_AGUA.map((c, i) => ({ nombre: c.nombre, n: puntos.filter((x) => categoriaAgua(x.valor) === i).length })).filter((c) => c.n > 0);
  const primera = mayor(cuentas, (c) => c.n);
  const resto = cuentas.filter((c) => c !== primera).reverse();
  const general =
    puntos.length === 1
      ? `${nombre(puntos[0].estacionId)} tiene una mediana del ICA7 de ${k(textoIca7(puntos[0].valor))}, categoría ${primera.nombre}, con ${plural(puntos[0].muestras, "muestra", "muestras")}.`
      : `Según la mediana del ICA7, ${resto.length === 0 ? `los ${puntos.length} puntos están` : `${k(`${primera.n} de ${puntos.length}`)} puntos están`} en categoría ${primera.nombre}${resto.length ? `, ${lista.format(resto.map((c) => `${c.n} en ${c.nombre}`))}` : ""}.`;
  const baja = menor(puntos, (x) => x.valor);
  const alta = mayor(puntos, (x) => x.valor);
  const extremos = puntos.length > 1 && `La mediana más baja es la de ${nombre(baja.estacionId)} (${textoIca7(baja.valor)}) y la más alta la de ${nombre(alta.estacionId)} (${textoIca7(alta.valor)}).`;
  const total = (a: { cuentas: number[] }) => a.cuentas.reduce((s, n) => s + n, 0);
  const malas = (a: { cuentas: number[] }) => a.cuentas[0] + a.cuentas[1];
  const [previo, ultimo] = anios.slice(-2);
  const evolucion =
    ultimo && puntos.length > 1 && `En ${ultimo.anio}, ${malas(ultimo)} de ${total(ultimo)} puntos quedaron en Mala o Muy mala (${k(parte(malas(ultimo) / total(ultimo)))}); en ${previo.anio} fueron ${malas(previo)} de ${total(previo)} (${parte(malas(previo) / total(previo))}).`;
  const una = puntos.filter((x) => x.muestras === 1).length;
  const reciente =
    ultimoMes && puntos.length > 1 && `En ${MESES[ultimoMes.mes]} de ${ultimoMes.anio}, último mes con muestreo, la mediana del ICA7 fue de ${k(textoIca7(ultimoMes.valor))} (${CATEGORIAS_AGUA[categoriaAgua(ultimoMes.valor)].nombre}) en ${plural(ultimoMes.puntos, "punto", "puntos")}.`;
  return destacar(apartados(["Último mes con muestreo", [reciente]], ["Estado de los puntos", [general, extremos]], ["Evolución anual", [evolucion]], ["Alcance de los datos", [una > 0 && puntos.length > 1 && `En ${plural(una, "punto", "puntos")} hay una sola muestra en el periodo.`]]), "Estado de los puntos", puntos.some((x) => categoriaAgua(x.valor) < 2) ? "alerta" : "bien");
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
      : xs.length > 1 && `${que} va de ${mm(menor(xs, (e) => e.valor).valor)} en ${nombre(menor(xs, (e) => e.valor).estacionId)} a ${mm(mayor(xs, (e) => e.valor).valor)} en ${nombre(mayor(xs, (e) => e.valor).estacionId)}.`;
  const humedo = anios.length > 2 ? mayor(anios, (a) => a.valor) : null;
  const seco = anios.length > 2 ? menor(anios, (a) => a.valor) : null;
  const deEstaciones = (n: number) => plural(n, "estación", "estaciones");
  const extremos =
    humedo && seco && `El año más lluvioso fue ${k(humedo.anio)}, con ${mm(humedo.valor)} de media en ${deEstaciones(humedo.estaciones)}, y el más seco ${k(seco.anio)}, con ${mm(seco.valor)} en ${deEstaciones(seco.estaciones)}.${humedo.estaciones !== seco.estaciones ? " Parte de la diferencia puede venir de las estaciones que midieron cada año." : ""}`;
  const u = reciente?.ultimo;
  const comparado = u && reciente.meses.find((m) => m.anio === u.anio && m.mes === u.mes);
  const encima = reciente?.meses.filter((m) => m.cambio > 0).length ?? 0;
  const actualidad = u && [
    `En ${MESES[u.mes]} de ${u.anio}, último mes con datos, la precipitación media fue de ${k(mm(u.valor))} en ${deEstaciones(u.estaciones)}.`,
    comparado &&
      `${comparado.estaciones === u.estaciones ? "Es" : `En las ${entero(comparado.estaciones)} que tienen historia suficiente fue de ${mm(comparado.valor)},`} ${Math.round(comparado.cambio * 100) === 0 ? "igual al" : `${k(`${Math.round(Math.abs(comparado.cambio) * 100)} %`)} ${comparado.cambio > 0 ? "mayor" : "menor"} que el`} promedio histórico del mes (${mm(comparado.historico)}).`,
    reciente.meses.length > 2 && `De los últimos ${reciente.meses.length} meses comparados, ${encima === 0 ? "ninguno superó" : encima === 1 ? "uno superó" : `${encima} superaron`} su promedio histórico.`,
  ];
  return destacar(apartados(["Último mes con datos", actualidad || []], ["Régimen de lluvias", [ciclo]], ["Por estación", [estaciones]], ["Años extremos", [extremos]]), "Último mes con datos", "dato");
}

export function comentarioNiveles({ lista: eps, rango, nombre }: { lista: Episodio[]; rango: Rango; nombre: Nombre }): Apartado[] {
  if (eps.length === 0) return [{ titulo: "Episodios del periodo", texto: `Del ${lapso(rango)}, ${k("ninguna")} media móvil llegó al nivel de prevención en las estaciones y contaminantes consultados.`, tono: "bien" }];
  const contaminante = (codigo: string) => parametro(CONTAMINANTES_NIVEL.find((c) => c.codigo === codigo)!);
  const agrupar = (clave: (e: Episodio) => string) => [...Map.groupBy(eps, clave)].map(([k, xs]) => ({ k, n: xs.length })).sort((a, b) => b.n - a.n);
  const porContaminante = agrupar((e) => e.contaminante);
  const porEstacion = agrupar((e) => e.estacionId);
  const alto = [...eps].sort((a, b) => b.nivel - a.nivel || b.horas - a.horas)[0];
  const largo = mayor(eps, (e) => e.horas);
  const dias = (e: Episodio) => (e.desde === e.hasta ? `el ${fechaTexto(e.desde)}` : `del ${lapso(e)}`);
  const conCondicion = eps.filter((e) => e.declaratoria > 0);
  return destacar(
    apartados(
      ["Episodios del periodo", [
        `El periodo tiene ${k(plural(eps.length, "episodio", "episodios"))}: ${nombrar(porContaminante.map((x) => `${contaminante(x.k)} (${x.n})`))}.`,
        porEstacion.length === 1 ? `Todos corresponden a ${nombre(porEstacion[0].k)}.` : `Por estación: ${nombrar(porEstacion.map((x) => `${nombre(x.k)} (${x.n})`))}.`,
      ]],
      ["Nivel más alto", [
        `El nivel más alto fue ${k(NIVELES[alto.nivel - 1].nombre.toLowerCase())}, por ${contaminante(alto.contaminante)} en ${nombre(alto.estacionId)}, ${dias(alto)}, con una concentración máxima de ${numero(alto.pico)} µg/m³.`,
        largo !== alto && largo.horas > 1 && `El episodio con más horas fue el de ${contaminante(largo.contaminante)} en ${nombre(largo.estacionId)}, ${dias(largo)}, con ${entero(largo.horas)} horas en prevención o más.`,
      ]],
      ["Condición para declarar el nivel", [
        conCondicion.length === 0
          ? "Ninguno se mantuvo el tiempo que exige el artículo 11 de la Resolución 2254 de 2017 para declarar el nivel."
          : `El tiempo que exige el artículo 11 de la Resolución 2254 de 2017 para declarar el nivel se cumplió en ${k(plural(conCondicion.length, "episodio", "episodios"))}.`,
      ]],
    ),
    "Nivel más alto",
    "alerta",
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
  if (evaluadas === 0) return [{ titulo: `Resultado de ${anio}`, texto: `Ninguna estación tiene datos suficientes en ${anio} para evaluar los límites.` }];
  return destacar(
    apartados(
      [
        `Resultado de ${anio}`,
        [
          `${k(`${entero(cumplen.length)} de ${entero(evaluadas)}`)} evaluaciones cumplen el límite y ${k(entero(superan.length))} ${superan.length === 1 ? "lo supera" : "lo superan"}. Cada evaluación es una estación frente a un límite.`,
          parcial && `Los datos llegan hasta el ${fechaTexto(parcial)}.`,
          faltan.length > 0 && `En ${entero(faltan.length)} más no hay datos suficientes para concluir.`,
        ],
      ],
      ["Días sobre el límite", [cortos.length === 0 && "Ningún día superó los límites de 1, 8 y 24 horas."], agrupar(cortos, (c) => plural(c.dato.sobre, "día", "días"), (c) => c.dato.sobre)],
      ["Promedio anual", [medias.length > 0 && anuales.length === 0 && `${k("Todos")} los promedios anuales evaluados están dentro del límite.`, anuales.length > 0 && "Superan el límite anual:"], agrupar(anuales, media, (c) => c.dato.media)],
      ["Frente a los niveles de 2030", [en2030.length === 0 ? `${k("Ninguna")} estación superaría los niveles que rigen desde el 1 de enero de 2030.` : `Con lo medido en ${anio}, superarían el nivel:`], agrupar(en2030, (c) => (c.limite.anual ? media(c) : plural(c.dato.sobre2030, "día", "días")), (c) => (c.limite.anual ? c.dato.media : c.dato.sobre2030))],
    ),
    `Resultado de ${anio}`,
    superan.length ? "alerta" : "bien",
  );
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
}): Apartado[] {
  const categoria = (v: number) => (p.codigo === "ICA7" ? ` (${CATEGORIAS_AGUA[categoriaAgua(v)].nombre})` : "");
  let recorrido: string | null = null;
  let objetivos: string | null = null;
  if (puntos.length > 1) {
    const [a, b] = [puntos[0], puntos[puntos.length - 1]];
    recorrido = unir([
        `De aguas arriba a aguas abajo, la mediana pasa de ${k(medida(p, a.valor))}${categoria(a.valor)} en ${a.codigo} a ${k(medida(p, b.valor))}${categoria(b.valor)} en ${b.codigo}.`,
        cambio && `El mayor deterioro entre puntos consecutivos está entre ${cambio.de.codigo} y ${cambio.a.codigo}, de ${p.codigo === "ICA7" ? textoIca7(cambio.de.valor) : numero(cambio.de.valor)} a ${medida(p, cambio.a.valor)}.`,
      ]);
  } else if (puntos.length === 1) {
    recorrido = `Solo ${puntos[0].codigo} tiene muestras en el periodo, con una mediana de ${k(medida(p, puntos[0].valor))}${categoria(puntos[0].valor)}.`;
  }
  const porParametro = parametros
    .map((x, i) => ({ nombre: parametro(x), celdas: filas.flatMap((f) => (f.celdas[i] ? [{ codigo: f.codigo, ...f.celdas[i]! }] : [])) }))
    .filter((x) => x.celdas.length > 0)
    .map((x) => ({ ...x, cumplen: x.celdas.reduce((s, c) => s + c.cumplen, 0), total: x.celdas.reduce((s, c) => s + c.total, 0) }));
  if (porParametro.length > 0) {
    const pleno = porParametro.filter((x) => x.cumplen === x.total);
    const peor = menor(porParametro, (x) => x.cumplen / x.total);
    const nunca = peor.celdas.filter((c) => c.cumplen === 0).map((c) => c.codigo);
    objetivos =
      pleno.length === porParametro.length
        ? "Todas las muestras evaluadas cumplen los objetivos de calidad."
        : unir([
            `El objetivo de calidad que menos se cumple es el de ${peor.nombre}, con ${entero(peor.cumplen)} de ${plural(peor.total, "muestra", "muestras")} (${k(parte(peor.cumplen / peor.total))})${nunca.length ? `; en ${nombrar(nunca)} no lo cumple ninguna` : ""}.`,
            pleno.length > 0 && `Se cumple en todas las muestras el de ${lista.format(pleno.map((x) => x.nombre))}.`,
          ]);
  }
  return destacar(apartados(["De aguas arriba a aguas abajo", [recorrido]], ["Objetivos de calidad", [objetivos]]), "Objetivos de calidad", porParametro.some((x) => x.cumplen < x.total) ? "alerta" : "bien");
}
